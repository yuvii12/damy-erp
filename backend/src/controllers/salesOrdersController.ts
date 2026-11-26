import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { salesOrderSchema } from "../validators/documents";
import { calculateDocumentTotals } from "../utils/lineItems";
import { resolveLineItems } from "../services/taxResolve";
import { nextDocumentNumber } from "../services/numbering";
import { writeAudit } from "../services/audit";

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at", "order_date", "total"], defaultSort: "created_at" });
    const conditions = ["so.organization_id = $1", "so.deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) { values.push(`%${params.search}%`); conditions.push(`(so.order_number ILIKE $${values.length} OR c.name ILIKE $${values.length})`); }
    if (req.query.status) { values.push(req.query.status); conditions.push(`so.status = $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM sales_orders so JOIN customers c ON c.id = so.customer_id WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT so.*, c.name AS customer_name, w.name AS warehouse_name FROM sales_orders so
       JOIN customers c ON c.id = so.customer_id JOIN warehouses w ON w.id = so.warehouse_id
       WHERE ${where} ORDER BY so.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const soRes = await pool.query(
      `SELECT so.*, c.name AS customer_name, w.name AS warehouse_name FROM sales_orders so
       JOIN customers c ON c.id=so.customer_id JOIN warehouses w ON w.id=so.warehouse_id
       WHERE so.id=$1 AND so.organization_id=$2 AND so.deleted_at IS NULL`,
      [req.params.id, organizationId]
    );
    if (soRes.rowCount === 0) throw Errors.notFound("Sales order not found");
    const itemsRes = await pool.query(`SELECT soi.*, p.name AS product_name, p.sku FROM sales_order_items soi JOIN products p ON p.id=soi.product_id WHERE soi.sales_order_id=$1`, [req.params.id]);
    return ok(res, { ...soRes.rows[0], items: itemsRes.rows });
  } catch (err) { next(err); }
}

export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = salesOrderSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const resolvedItems = await resolveLineItems(client, organizationId, body.items);
      const totals = calculateDocumentTotals(resolvedItems, body.shippingAmount);
      const number = await nextDocumentNumber(client, organizationId, "sales_order");
      const soRes = await client.query(
        `INSERT INTO sales_orders (organization_id, order_number, quotation_id, customer_id, warehouse_id, order_date, delivery_date, payment_terms_days, subtotal, discount_total, tax_total, shipping_amount, total, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,COALESCE($6,CURRENT_DATE),$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        [organizationId, number, body.quotationId || null, body.customerId, body.warehouseId, body.orderDate || null, body.deliveryDate || null,
         body.paymentTermsDays, totals.subtotal, totals.discountTotal, totals.taxTotal, totals.shippingAmount, totals.total, body.notes || null, userId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO sales_order_items (sales_order_id, product_id, description, quantity, unit_price, discount_percent, tax_rate_id, tax_percent, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [soRes.rows[0].id, item.productId, item.description, item.quantity, item.unitPrice, item.discountPercent, item.taxRateId, item.taxPercent, item.lineTotal]
        );
      }
      if (body.quotationId) {
        await client.query(`UPDATE quotations SET status = 'accepted' WHERE id = $1 AND status = 'sent'`, [body.quotationId]);
      }
      await writeAudit({ organizationId, userId, action: "sales_order.create", module: "sales", entity: "sales_order", entityId: soRes.rows[0].id, newValue: soRes.rows[0] }, client);
      return soRes.rows[0];
    });
    return ok(res, result, "Sales order created", 201);
  } catch (err) { next(err); }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  draft: ["confirmed", "cancelled"],
  confirmed: ["delivered", "cancelled"],
  delivered: ["invoiced"],
  invoiced: [], cancelled: [],
};

export async function updateStatus(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const { status } = req.body as { status: string };
    const result = await withTransaction(async (client) => {
      const existing = await client.query(`SELECT * FROM sales_orders WHERE id=$1 AND organization_id=$2 FOR UPDATE`, [req.params.id, organizationId]);
      if (existing.rowCount === 0) throw Errors.notFound("Sales order not found");
      const current = existing.rows[0].status;
      if (!VALID_TRANSITIONS[current]?.includes(status)) {
        throw Errors.businessRule(`Cannot transition sales order from '${current}' to '${status}'. Cancelled/invoiced orders cannot be reopened.`);
      }
      const r = await client.query(`UPDATE sales_orders SET status=$1 WHERE id=$2 RETURNING *`, [status, req.params.id]);
      await writeAudit({ organizationId, userId, action: "sales_order.status_change", module: "sales", entity: "sales_order", entityId: String(req.params.id), oldValue: { status: current }, newValue: { status } }, client);
      return r.rows[0];
    });
    return ok(res, result, "Sales order status updated");
  } catch (err) { next(err); }
}
