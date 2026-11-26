import { Response, NextFunction } from "express";
import { pool } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";

export async function listAuditLogs(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at"], defaultSort: "created_at" });
    const conditions = ["a.organization_id = $1"];
    const values: unknown[] = [organizationId];
    if (req.query.module) { values.push(req.query.module); conditions.push(`a.module = $${values.length}`); }
    if (req.query.entity) { values.push(req.query.entity); conditions.push(`a.entity = $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM audit_logs a WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT a.*, u.full_name AS user_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       WHERE ${where} ORDER BY a.created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

export async function listNotifications(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const r = await pool.query(
      `SELECT * FROM notifications WHERE organization_id = $1 AND user_id = $2 ORDER BY created_at DESC LIMIT 50`,
      [organizationId, userId]
    );
    const unreadRes = await pool.query(`SELECT COUNT(*) FROM notifications WHERE organization_id=$1 AND user_id=$2 AND is_read=false`, [organizationId, userId]);
    return ok(res, { notifications: r.rows, unreadCount: parseInt(unreadRes.rows[0].count, 10) });
  } catch (err) { next(err); }
}

export async function markNotificationRead(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    await pool.query(`UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2`, [req.params.id, req.user!.id]);
    return ok(res, null, "Marked as read");
  } catch (err) { next(err); }
}

export async function markAllNotificationsRead(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    await pool.query(`UPDATE notifications SET is_read = true WHERE organization_id = $1 AND user_id = $2`, [req.user!.organizationId, req.user!.id]);
    return ok(res, null, "All notifications marked as read");
  } catch (err) { next(err); }
}

/** Global search across the main entities, grouped by type. Powers the Ctrl+K command palette. */
export async function globalSearch(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const q = ((req.query.q as string) || "").trim();
    if (q.length < 2) return ok(res, { customers: [], vendors: [], products: [], invoices: [], purchaseOrders: [] });
    const like = `%${q}%`;

    const [customers, vendors, products, invoices, purchaseOrders] = await Promise.all([
      pool.query(`SELECT id, name, customer_code FROM customers WHERE organization_id=$1 AND deleted_at IS NULL AND (name ILIKE $2 OR customer_code ILIKE $2) LIMIT 5`, [organizationId, like]),
      pool.query(`SELECT id, company_name, vendor_code FROM vendors WHERE organization_id=$1 AND deleted_at IS NULL AND (company_name ILIKE $2 OR vendor_code ILIKE $2) LIMIT 5`, [organizationId, like]),
      pool.query(`SELECT id, name, sku FROM products WHERE organization_id=$1 AND deleted_at IS NULL AND (name ILIKE $2 OR sku ILIKE $2) LIMIT 5`, [organizationId, like]),
      pool.query(`SELECT id, invoice_number, total FROM invoices WHERE organization_id=$1 AND deleted_at IS NULL AND invoice_number ILIKE $2 LIMIT 5`, [organizationId, like]),
      pool.query(`SELECT id, po_number, total FROM purchase_orders WHERE organization_id=$1 AND deleted_at IS NULL AND po_number ILIKE $2 LIMIT 5`, [organizationId, like]),
    ]);
    return ok(res, {
      customers: customers.rows, vendors: vendors.rows, products: products.rows,
      invoices: invoices.rows, purchaseOrders: purchaseOrders.rows,
    });
  } catch (err) { next(err); }
}
