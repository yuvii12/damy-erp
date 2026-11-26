import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { quotationSchema } from "../validators/documents";
import { calculateDocumentTotals } from "../utils/lineItems";
import { resolveLineItems } from "../services/taxResolve";
import { nextDocumentNumber } from "../services/numbering";
import { writeAudit } from "../services/audit";

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at", "quotation_date", "total"], defaultSort: "created_at" });
    const conditions = ["q.organization_id = $1", "q.deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) { values.push(`%${params.search}%`); conditions.push(`(q.quotation_number ILIKE $${values.length} OR c.name ILIKE $${values.length})`); }
    if (req.query.status) { values.push(req.query.status); conditions.push(`q.status = $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM quotations q JOIN customers c ON c.id = q.customer_id WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT q.*, c.name AS customer_name FROM quotations q JOIN customers c ON c.id = q.customer_id
       WHERE ${where} ORDER BY q.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const qRes = await pool.query(`SELECT q.*, c.name AS customer_name FROM quotations q JOIN customers c ON c.id=q.customer_id WHERE q.id=$1 AND q.organization_id=$2 AND q.deleted_at IS NULL`, [req.params.id, organizationId]);
    if (qRes.rowCount === 0) throw Errors.notFound("Quotation not found");
    const itemsRes = await pool.query(`SELECT qi.*, p.name AS product_name, p.sku FROM quotation_items qi JOIN products p ON p.id=qi.product_id WHERE qi.quotation_id=$1`, [req.params.id]);
    return ok(res, { ...qRes.rows[0], items: itemsRes.rows });
  } catch (err) { next(err); }
}

export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = quotationSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const resolvedItems = await resolveLineItems(client, organizationId, body.items);
      const totals = calculateDocumentTotals(resolvedItems, body.shippingAmount);
      const number = await nextDocumentNumber(client, organizationId, "quotation");
      const qRes = await client.query(
        `INSERT INTO quotations (organization_id, quotation_number, customer_id, quotation_date, valid_until, subtotal, discount_total, tax_total, shipping_amount, total, notes, terms, created_by)
         VALUES ($1,$2,$3,COALESCE($4,CURRENT_DATE),$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [organizationId, number, body.customerId, body.quotationDate || null, body.validUntil || null,
         totals.subtotal, totals.discountTotal, totals.taxTotal, totals.shippingAmount, totals.total, body.notes || null, body.terms || null, userId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO quotation_items (quotation_id, product_id, description, quantity, unit_price, discount_percent, tax_rate_id, tax_percent, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [qRes.rows[0].id, item.productId, item.description, item.quantity, item.unitPrice, item.discountPercent, item.taxRateId, item.taxPercent, item.lineTotal]
        );
      }
      await writeAudit({ organizationId, userId, action: "quotation.create", module: "sales", entity: "quotation", entityId: qRes.rows[0].id, newValue: qRes.rows[0] }, client);
      return qRes.rows[0];
    });
    return ok(res, result, "Quotation created", 201);
  } catch (err) { next(err); }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  draft: ["sent", "cancelled"],
  sent: ["accepted", "rejected", "expired", "cancelled"],
  accepted: [], rejected: [], expired: [], cancelled: [],
};

export async function updateStatus(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const { status } = req.body as { status: string };
    const result = await withTransaction(async (client) => {
      const existing = await client.query(`SELECT * FROM quotations WHERE id=$1 AND organization_id=$2 FOR UPDATE`, [req.params.id, organizationId]);
      if (existing.rowCount === 0) throw Errors.notFound("Quotation not found");
      const current = existing.rows[0].status;
      if (!VALID_TRANSITIONS[current]?.includes(status)) {
        throw Errors.businessRule(`Cannot transition quotation from '${current}' to '${status}'`);
      }
      const r = await client.query(`UPDATE quotations SET status=$1 WHERE id=$2 RETURNING *`, [status, req.params.id]);
      await writeAudit({ organizationId, userId, action: "quotation.status_change", module: "sales", entity: "quotation", entityId: String(req.params.id), oldValue: { status: current }, newValue: { status } }, client);
      return r.rows[0];
    });
    return ok(res, result, "Quotation status updated");
  } catch (err) { next(err); }
}
