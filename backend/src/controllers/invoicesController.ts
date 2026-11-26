import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { directInvoiceSchema } from "../validators/documents";
import { calculateDocumentTotals, RawLineItem } from "../utils/lineItems";
import { resolveLineItems } from "../services/taxResolve";
import { nextDocumentNumber } from "../services/numbering";
import { recordStockMovement } from "../services/stock";
import { postJournalEntry } from "../services/accounting";
import { writeAudit } from "../services/audit";
import { createNotification } from "../services/notifications";

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at", "invoice_date", "due_date", "total", "balance_due"], defaultSort: "created_at" });
    const conditions = ["i.organization_id = $1", "i.deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) { values.push(`%${params.search}%`); conditions.push(`(i.invoice_number ILIKE $${values.length} OR c.name ILIKE $${values.length})`); }
    if (req.query.status) { values.push(req.query.status); conditions.push(`i.status = $${values.length}`); }
    if (req.query.customerId) { values.push(req.query.customerId); conditions.push(`i.customer_id = $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM invoices i JOIN customers c ON c.id = i.customer_id WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT i.*, c.name AS customer_name,
              CASE WHEN i.status NOT IN ('paid','cancelled','draft') AND i.due_date < CURRENT_DATE THEN true ELSE false END AS is_overdue
       FROM invoices i JOIN customers c ON c.id = i.customer_id
       WHERE ${where} ORDER BY i.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const iRes = await pool.query(
      `SELECT i.*, c.name AS customer_name, c.email AS customer_email, c.address AS customer_address, c.tax_id AS customer_tax_id
       FROM invoices i JOIN customers c ON c.id=i.customer_id WHERE i.id=$1 AND i.organization_id=$2 AND i.deleted_at IS NULL`,
      [req.params.id, organizationId]
    );
    if (iRes.rowCount === 0) throw Errors.notFound("Invoice not found");
    const itemsRes = await pool.query(`SELECT ii.*, p.name AS product_name, p.sku FROM invoice_items ii JOIN products p ON p.id=ii.product_id WHERE ii.invoice_id=$1`, [req.params.id]);
    const paymentsRes = await pool.query(`SELECT * FROM payments WHERE invoice_id=$1 ORDER BY payment_date DESC`, [req.params.id]);
    return ok(res, { ...iRes.rows[0], items: itemsRes.rows, payments: paymentsRes.rows });
  } catch (err) { next(err); }
}

async function postInvoiceAccountingAndStock(
  client: any, organizationId: string, invoiceId: string, warehouseId: string,
  items: (RawLineItem & { lineTotal: number })[], subtotal: number, discountTotal: number, taxTotal: number,
  total: number, invoiceNumber: string, userId: string | undefined
) {
  // Deduct stock for each line item (business rule: cannot sell more than available unless allowed).
  let totalCogs = 0;
  for (const item of items) {
    await recordStockMovement(client, {
      organizationId, productId: item.productId, warehouseId, quantity: item.quantity,
      movementType: "sale", referenceType: "invoice", referenceId: invoiceId, userId,
    });
    const costRes = await client.query(`SELECT cost_price FROM products WHERE id = $1`, [item.productId]);
    totalCogs += Number(costRes.rows[0].cost_price) * item.quantity;
  }
  totalCogs = Math.round((totalCogs + Number.EPSILON) * 100) / 100;

  const journalEntryId = await postJournalEntry(client, {
    organizationId, referenceType: "invoice", referenceId: invoiceId,
    description: `Invoice ${invoiceNumber}`, userId,
    lines: [
      { systemKey: "accounts_receivable", debit: total, description: "Amount billed to customer" },
      { systemKey: "sales_revenue", credit: subtotal - discountTotal, description: "Sales revenue" },
      { systemKey: "tax_payable", credit: taxTotal, description: "Output tax payable" },
      ...(totalCogs > 0 ? [
        { systemKey: "cogs", debit: totalCogs, description: "Cost of goods sold" },
        { systemKey: "inventory", credit: totalCogs, description: "Inventory reduction" },
      ] : []),
    ],
  });

  await client.query(`UPDATE invoices SET journal_entry_id = $1, stock_deducted = true WHERE id = $2`, [journalEntryId, invoiceId]);
  return journalEntryId;
}

/** Direct invoice: customer picks products straight away without a prior sales order. */
export async function createDirect(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = directInvoiceSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const resolvedItems = await resolveLineItems(client, organizationId, body.items);
      const totals = calculateDocumentTotals(resolvedItems, body.shippingAmount);
      const number = await nextDocumentNumber(client, organizationId, "invoice");

      const custRes = await client.query(`SELECT payment_terms_days FROM customers WHERE id = $1`, [body.customerId]);
      const invoiceDate = body.invoiceDate || new Date().toISOString().slice(0, 10);
      const dueDate = body.dueDate || (() => {
        const d = new Date(invoiceDate);
        d.setDate(d.getDate() + (custRes.rows[0]?.payment_terms_days || 0));
        return d.toISOString().slice(0, 10);
      })();

      const iRes = await client.query(
        `INSERT INTO invoices (organization_id, invoice_number, sales_order_id, customer_id, warehouse_id, invoice_date, due_date, subtotal, discount_total, tax_total, shipping_amount, total, balance_due, status, notes, terms, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,'sent',$13,$14,$15) RETURNING *`,
        [organizationId, number, body.salesOrderId || null, body.customerId, body.warehouseId, invoiceDate, dueDate,
         totals.subtotal, totals.discountTotal, totals.taxTotal, totals.shippingAmount, totals.total, body.notes || null, body.terms || null, userId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, discount_percent, tax_rate_id, tax_percent, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [iRes.rows[0].id, item.productId, item.description, item.quantity, item.unitPrice, item.discountPercent, item.taxRateId, item.taxPercent, item.lineTotal]
        );
      }

      await postInvoiceAccountingAndStock(client, organizationId, iRes.rows[0].id, body.warehouseId, totals.items, totals.subtotal, totals.discountTotal, totals.taxTotal, totals.total, number, userId);

      if (body.salesOrderId) {
        await client.query(`UPDATE sales_orders SET status = 'invoiced' WHERE id = $1`, [body.salesOrderId]);
      }
      const finalRes = await client.query(`SELECT * FROM invoices WHERE id = $1`, [iRes.rows[0].id]);
      await writeAudit({ organizationId, userId, action: "invoice.create", module: "sales", entity: "invoice", entityId: iRes.rows[0].id, newValue: finalRes.rows[0] }, client);
      return finalRes.rows[0];
    });

    await createNotification({ organizationId, userId, type: "invoice_created", title: "Invoice created", message: `Invoice ${result.invoice_number} for ₹${result.total} created`, link: `/sales/invoices/${result.id}` });
    return ok(res, result, "Invoice created", 201);
  } catch (err) { next(err); }
}

/** Converts a confirmed/delivered sales order into an invoice, carrying over its items 1:1. */
export async function createFromSalesOrder(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const salesOrderId = req.params.id;
    const result = await withTransaction(async (client) => {
      const soRes = await client.query(`SELECT * FROM sales_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [salesOrderId, organizationId]);
      if (soRes.rowCount === 0) throw Errors.notFound("Sales order not found");
      const so = soRes.rows[0];
      if (!["confirmed", "delivered"].includes(so.status)) {
        throw Errors.businessRule(`Sales order must be confirmed or delivered before invoicing (current status: '${so.status}')`);
      }
      const itemsRes = await client.query(`SELECT * FROM sales_order_items WHERE sales_order_id = $1`, [salesOrderId]);
      const rawItems = itemsRes.rows.map((r: any) => ({
        productId: r.product_id, description: r.description, quantity: Number(r.quantity), unitPrice: Number(r.unit_price),
        discountPercent: Number(r.discount_percent), taxRateId: r.tax_rate_id, taxPercent: Number(r.tax_percent),
      }));
      const totals = calculateDocumentTotals(rawItems, Number(so.shipping_amount));
      const number = await nextDocumentNumber(client, organizationId, "invoice");
      const invoiceDate = new Date().toISOString().slice(0, 10);
      const dueDate = (() => { const d = new Date(invoiceDate); d.setDate(d.getDate() + so.payment_terms_days); return d.toISOString().slice(0, 10); })();

      const iRes = await client.query(
        `INSERT INTO invoices (organization_id, invoice_number, sales_order_id, customer_id, warehouse_id, invoice_date, due_date, subtotal, discount_total, tax_total, shipping_amount, total, balance_due, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,'sent',$13) RETURNING *`,
        [organizationId, number, salesOrderId, so.customer_id, so.warehouse_id, invoiceDate, dueDate,
         totals.subtotal, totals.discountTotal, totals.taxTotal, totals.shippingAmount, totals.total, userId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, discount_percent, tax_rate_id, tax_percent, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [iRes.rows[0].id, item.productId, item.description, item.quantity, item.unitPrice, item.discountPercent, item.taxRateId, item.taxPercent, item.lineTotal]
        );
      }
      await postInvoiceAccountingAndStock(client, organizationId, iRes.rows[0].id, so.warehouse_id, totals.items, totals.subtotal, totals.discountTotal, totals.taxTotal, totals.total, number, userId);
      await client.query(`UPDATE sales_orders SET status = 'invoiced' WHERE id = $1`, [salesOrderId]);
      const finalRes = await client.query(`SELECT * FROM invoices WHERE id = $1`, [iRes.rows[0].id]);
      await writeAudit({ organizationId, userId, action: "invoice.create_from_so", module: "sales", entity: "invoice", entityId: iRes.rows[0].id, newValue: finalRes.rows[0] }, client);
      return finalRes.rows[0];
    });
    return ok(res, result, "Invoice created from sales order", 201);
  } catch (err) { next(err); }
}

/** Cancels an unpaid invoice: reverses the journal entry and restocks the goods. Paid invoices
 *  can never be cancelled directly (business rule) — a credit note / refund workflow would apply instead. */
export async function cancel(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const result = await withTransaction(async (client) => {
      const invRes = await client.query(`SELECT * FROM invoices WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (invRes.rowCount === 0) throw Errors.notFound("Invoice not found");
      const invoice = invRes.rows[0];
      if (invoice.status === "cancelled") throw Errors.businessRule("Invoice is already cancelled");
      if (Number(invoice.amount_paid) > 0) throw Errors.businessRule("Cannot cancel an invoice that has payments recorded. Refund the payments first.");

      if (invoice.stock_deducted) {
        const itemsRes = await client.query(`SELECT * FROM invoice_items WHERE invoice_id = $1`, [req.params.id]);
        for (const item of itemsRes.rows) {
          await recordStockMovement(client, {
            organizationId, productId: item.product_id, warehouseId: invoice.warehouse_id, quantity: Number(item.quantity),
            movementType: "sales_return", referenceType: "invoice_cancellation", referenceId: invoice.id, userId,
            notes: "Stock restored due to invoice cancellation",
          });
        }
      }

      if (invoice.journal_entry_id) {
        const linesRes = await client.query(`SELECT account_id, debit, credit FROM journal_entry_items WHERE journal_entry_id = $1`, [invoice.journal_entry_id]);
        const reversalNumber = await nextDocumentNumber(client, organizationId, "journal_entry");
        const reversalRes = await client.query(
          `INSERT INTO journal_entries (organization_id, entry_number, reference_type, reference_id, description, created_by)
           VALUES ($1,$2,'reversal',$3,$4,$5) RETURNING id`,
          [organizationId, reversalNumber, invoice.id, `Reversal of invoice ${invoice.invoice_number} cancellation`, userId]
        );
        for (const line of linesRes.rows) {
          // swap debit/credit to reverse
          await client.query(
            `INSERT INTO journal_entry_items (journal_entry_id, account_id, debit, credit) VALUES ($1,$2,$3,$4)`,
            [reversalRes.rows[0].id, line.account_id, line.credit, line.debit]
          );
        }
        await client.query(`UPDATE journal_entries SET status = 'reversed', reversed_by_entry_id = $1 WHERE id = $2`, [reversalRes.rows[0].id, invoice.journal_entry_id]);
      }

      const updated = await client.query(`UPDATE invoices SET status = 'cancelled' WHERE id = $1 RETURNING *`, [invoice.id]);
      await writeAudit({ organizationId, userId, action: "invoice.cancel", module: "sales", entity: "invoice", entityId: invoice.id, oldValue: invoice, newValue: updated.rows[0] }, client);
      return updated.rows[0];
    });
    return ok(res, result, "Invoice cancelled and reversed");
  } catch (err) { next(err); }
}
