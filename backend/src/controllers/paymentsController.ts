import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { paymentSchema } from "../validators/documents";
import { nextDocumentNumber } from "../services/numbering";
import { postJournalEntry } from "../services/accounting";
import { writeAudit } from "../services/audit";
import { createNotification } from "../services/notifications";

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at", "payment_date", "amount"], defaultSort: "created_at" });
    const conditions = ["p.organization_id = $1"];
    const values: unknown[] = [organizationId];
    if (req.query.direction) { values.push(req.query.direction); conditions.push(`p.payment_direction = $${values.length}`); }
    if (params.search) { values.push(`%${params.search}%`); conditions.push(`p.payment_number ILIKE $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM payments p WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT p.*, c.name AS customer_name, v.company_name AS vendor_name
       FROM payments p LEFT JOIN customers c ON c.id = p.customer_id LEFT JOIN vendors v ON v.id = p.vendor_id
       WHERE ${where} ORDER BY p.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

/** Records a payment (customer receipt or vendor payment), atomically applying it against
 *  the target invoice's balance and posting the corresponding accounting entry.
 *  Business rule enforced: cannot pay more than the invoice's remaining balance. */
export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = paymentSchema.parse(req.body);

    if (body.direction === "in" && !body.customerId) throw Errors.validation("customerId is required for incoming payments");
    if (body.direction === "out" && !body.vendorId) throw Errors.validation("vendorId is required for outgoing payments");

    const result = await withTransaction(async (client) => {
      let invoiceTable: "invoices" | "purchase_invoices" | null = null;
      let invoiceId: string | null = null;
      let invoice: any = null;

      if (body.direction === "in" && body.invoiceId) {
        invoiceTable = "invoices"; invoiceId = body.invoiceId;
        const r = await client.query(`SELECT * FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [invoiceId, organizationId]);
        if (r.rowCount === 0) throw Errors.notFound("Invoice not found");
        invoice = r.rows[0];
        if (invoice.status === "cancelled") throw Errors.businessRule("Cannot pay a cancelled invoice");
        if (body.amount > Number(invoice.balance_due) + 0.005) {
          throw Errors.businessRule(`Payment amount (${body.amount}) exceeds invoice balance due (${invoice.balance_due})`);
        }
      } else if (body.direction === "out" && body.purchaseInvoiceId) {
        invoiceTable = "purchase_invoices"; invoiceId = body.purchaseInvoiceId;
        const r = await client.query(`SELECT * FROM purchase_invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [invoiceId, organizationId]);
        if (r.rowCount === 0) throw Errors.notFound("Purchase invoice not found");
        invoice = r.rows[0];
        if (invoice.status === "cancelled") throw Errors.businessRule("Cannot pay a cancelled purchase invoice");
        if (body.amount > Number(invoice.balance_due) + 0.005) {
          throw Errors.businessRule(`Payment amount (${body.amount}) exceeds purchase invoice balance due (${invoice.balance_due})`);
        }
      }

      const number = await nextDocumentNumber(client, organizationId, "payment");
      const paymentRes = await client.query(
        `INSERT INTO payments (organization_id, payment_number, payment_direction, customer_id, vendor_id, invoice_id, purchase_invoice_id, amount, payment_date, method, reference_number, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9,CURRENT_DATE),$10,$11,$12,$13) RETURNING *`,
        [organizationId, number, body.direction, body.customerId || null, body.vendorId || null,
         body.direction === "in" ? invoiceId : null, body.direction === "out" ? invoiceId : null,
         body.amount, body.paymentDate || null, body.method, body.referenceNumber || null, body.notes || null, userId]
      );

      if (invoiceTable && invoiceId) {
        const newPaid = Number(invoice.amount_paid) + body.amount;
        const newBalance = Math.round((Number(invoice.total) - newPaid + Number.EPSILON) * 100) / 100;
        const newStatus = newBalance <= 0.005 ? "paid" : "partially_paid";
        await client.query(`UPDATE ${invoiceTable} SET amount_paid = $1, balance_due = $2, status = $3 WHERE id = $4`, [newPaid, newBalance, newStatus, invoiceId]);
      }

      const journalEntryId = await postJournalEntry(client, {
        organizationId, referenceType: "payment", referenceId: paymentRes.rows[0].id,
        description: `${body.direction === "in" ? "Payment received" : "Payment made"} — ${number}`, userId,
        lines: body.direction === "in"
          ? [
              { systemKey: body.method === "cash" ? "cash" : "bank", debit: body.amount, description: "Payment received" },
              { systemKey: "accounts_receivable", credit: body.amount, description: "Reduce receivable" },
            ]
          : [
              { systemKey: "accounts_payable", debit: body.amount, description: "Reduce payable" },
              { systemKey: body.method === "cash" ? "cash" : "bank", credit: body.amount, description: "Payment made" },
            ],
      });
      await client.query(`UPDATE payments SET journal_entry_id = $1 WHERE id = $2`, [journalEntryId, paymentRes.rows[0].id]);

      await writeAudit({ organizationId, userId, action: "payment.create", module: body.direction === "in" ? "sales" : "purchase", entity: "payment", entityId: paymentRes.rows[0].id, newValue: paymentRes.rows[0] }, client);
      return paymentRes.rows[0];
    });

    if (body.direction === "in") {
      await createNotification({ organizationId, type: "payment_received", title: "Payment received", message: `Payment of ₹${body.amount} recorded`, link: `/sales/payments` });
    }
    return ok(res, result, "Payment recorded successfully", 201);
  } catch (err) { next(err); }
}
