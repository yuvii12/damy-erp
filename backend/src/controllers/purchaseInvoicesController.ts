import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { purchaseInvoiceSchema } from "../validators/documents";
import { calculateDocumentTotals } from "../utils/lineItems";
import { resolveLineItems } from "../services/taxResolve";
import { nextDocumentNumber } from "../services/numbering";
import { postJournalEntry } from "../services/accounting";
import { writeAudit } from "../services/audit";

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at", "invoice_date", "total", "balance_due"], defaultSort: "created_at" });
    const conditions = ["pi.organization_id = $1", "pi.deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) { values.push(`%${params.search}%`); conditions.push(`(pi.invoice_number ILIKE $${values.length} OR v.company_name ILIKE $${values.length})`); }
    if (req.query.status) { values.push(req.query.status); conditions.push(`pi.status = $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM purchase_invoices pi JOIN vendors v ON v.id = pi.vendor_id WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT pi.*, v.company_name AS vendor_name FROM purchase_invoices pi JOIN vendors v ON v.id = pi.vendor_id
       WHERE ${where} ORDER BY pi.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const piRes = await pool.query(
      `SELECT pi.*, v.company_name AS vendor_name FROM purchase_invoices pi JOIN vendors v ON v.id=pi.vendor_id
       WHERE pi.id=$1 AND pi.organization_id=$2 AND pi.deleted_at IS NULL`,
      [req.params.id, organizationId]
    );
    if (piRes.rowCount === 0) throw Errors.notFound("Purchase invoice not found");
    const itemsRes = await pool.query(`SELECT pii.*, p.name AS product_name, p.sku FROM purchase_invoice_items pii JOIN products p ON p.id=pii.product_id WHERE pii.purchase_invoice_id=$1`, [req.params.id]);
    const paymentsRes = await pool.query(`SELECT * FROM payments WHERE purchase_invoice_id=$1 ORDER BY payment_date DESC`, [req.params.id]);
    return ok(res, { ...piRes.rows[0], items: itemsRes.rows, payments: paymentsRes.rows });
  } catch (err) { next(err); }
}

/** Creates a vendor bill. Posts accounting: Debit Inventory (goods) + Tax Input Credit, Credit Accounts Payable.
 *  Stock is NOT touched here — receiving stock happens via Goods Receipt; this only records the financial bill. */
export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = purchaseInvoiceSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const resolvedItems = await resolveLineItems(client, organizationId, body.items);
      const totals = calculateDocumentTotals(resolvedItems);
      const number = await nextDocumentNumber(client, organizationId, "purchase_invoice");
      const vendorRes = await client.query(`SELECT payment_terms_days FROM vendors WHERE id = $1`, [body.vendorId]);
      const invoiceDate = body.invoiceDate || new Date().toISOString().slice(0, 10);
      const dueDate = body.dueDate || (() => { const d = new Date(invoiceDate); d.setDate(d.getDate() + (vendorRes.rows[0]?.payment_terms_days || 0)); return d.toISOString().slice(0, 10); })();

      const piRes = await client.query(
        `INSERT INTO purchase_invoices (organization_id, invoice_number, purchase_order_id, vendor_id, invoice_date, due_date, subtotal, discount_total, tax_total, total, balance_due, status, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,'draft',$11,$12) RETURNING *`,
        [organizationId, number, body.purchaseOrderId || null, body.vendorId, invoiceDate, dueDate,
         totals.subtotal, totals.discountTotal, totals.taxTotal, totals.total, body.notes || null, userId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO purchase_invoice_items (purchase_invoice_id, product_id, quantity, unit_price, discount_percent, tax_rate_id, tax_percent, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [piRes.rows[0].id, item.productId, item.quantity, item.unitPrice, item.discountPercent, item.taxRateId, item.taxPercent, item.lineTotal]
        );
      }

      const journalEntryId = await postJournalEntry(client, {
        organizationId, referenceType: "purchase_invoice", referenceId: piRes.rows[0].id, description: `Purchase invoice ${number}`, userId,
        lines: [
          { systemKey: "inventory", debit: totals.subtotal - totals.discountTotal, description: "Goods purchased" },
          ...(totals.taxTotal > 0 ? [{ systemKey: "tax_input_credit", debit: totals.taxTotal, description: "Input tax credit" }] : []),
          { systemKey: "accounts_payable", credit: totals.total, description: "Amount owed to vendor" },
        ],
      });
      await client.query(`UPDATE purchase_invoices SET journal_entry_id = $1, status = 'draft' WHERE id = $2`, [journalEntryId, piRes.rows[0].id]);

      if (body.purchaseOrderId) await client.query(`UPDATE purchase_orders SET status = 'invoiced' WHERE id = $1`, [body.purchaseOrderId]);
      const finalRes = await client.query(`SELECT * FROM purchase_invoices WHERE id = $1`, [piRes.rows[0].id]);
      await writeAudit({ organizationId, userId, action: "purchase_invoice.create", module: "purchase", entity: "purchase_invoice", entityId: piRes.rows[0].id, newValue: finalRes.rows[0] }, client);
      return finalRes.rows[0];
    });
    return ok(res, result, "Purchase invoice recorded", 201);
  } catch (err) { next(err); }
}
