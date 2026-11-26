import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { purchaseOrderSchema, goodsReceiptSchema } from "../validators/documents";
import { calculateDocumentTotals } from "../utils/lineItems";
import { resolveLineItems } from "../services/taxResolve";
import { nextDocumentNumber } from "../services/numbering";
import { recordStockMovement } from "../services/stock";
import { writeAudit } from "../services/audit";

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at", "order_date", "total"], defaultSort: "created_at" });
    const conditions = ["po.organization_id = $1", "po.deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) { values.push(`%${params.search}%`); conditions.push(`(po.po_number ILIKE $${values.length} OR v.company_name ILIKE $${values.length})`); }
    if (req.query.status) { values.push(req.query.status); conditions.push(`po.status = $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM purchase_orders po JOIN vendors v ON v.id = po.vendor_id WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT po.*, v.company_name AS vendor_name, w.name AS warehouse_name FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id JOIN warehouses w ON w.id = po.warehouse_id
       WHERE ${where} ORDER BY po.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const poRes = await pool.query(
      `SELECT po.*, v.company_name AS vendor_name, w.name AS warehouse_name FROM purchase_orders po
       JOIN vendors v ON v.id=po.vendor_id JOIN warehouses w ON w.id=po.warehouse_id
       WHERE po.id=$1 AND po.organization_id=$2 AND po.deleted_at IS NULL`,
      [req.params.id, organizationId]
    );
    if (poRes.rowCount === 0) throw Errors.notFound("Purchase order not found");
    const itemsRes = await pool.query(`SELECT poi.*, p.name AS product_name, p.sku FROM purchase_order_items poi JOIN products p ON p.id=poi.product_id WHERE poi.purchase_order_id=$1`, [req.params.id]);
    return ok(res, { ...poRes.rows[0], items: itemsRes.rows });
  } catch (err) { next(err); }
}

export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = purchaseOrderSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const resolvedItems = await resolveLineItems(client, organizationId, body.items);
      const totals = calculateDocumentTotals(resolvedItems);
      const number = await nextDocumentNumber(client, organizationId, "purchase_order");
      const poRes = await client.query(
        `INSERT INTO purchase_orders (organization_id, po_number, vendor_id, warehouse_id, order_date, expected_date, payment_terms_days, subtotal, discount_total, tax_total, total, notes, created_by)
         VALUES ($1,$2,$3,$4,COALESCE($5,CURRENT_DATE),$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [organizationId, number, body.vendorId, body.warehouseId, body.orderDate || null, body.expectedDate || null,
         body.paymentTermsDays, totals.subtotal, totals.discountTotal, totals.taxTotal, totals.total, body.notes || null, userId]
      );
      for (const item of totals.items) {
        await client.query(
          `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_price, discount_percent, tax_rate_id, tax_percent, line_total)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [poRes.rows[0].id, item.productId, item.quantity, item.unitPrice, item.discountPercent, item.taxRateId, item.taxPercent, item.lineTotal]
        );
      }
      await writeAudit({ organizationId, userId, action: "purchase_order.create", module: "purchase", entity: "purchase_order", entityId: poRes.rows[0].id, newValue: poRes.rows[0] }, client);
      return poRes.rows[0];
    });
    return ok(res, result, "Purchase order created", 201);
  } catch (err) { next(err); }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  draft: ["sent", "cancelled"], sent: ["partially_received", "received", "cancelled"],
  partially_received: ["received", "cancelled"], received: ["invoiced"], invoiced: [], cancelled: [],
};

export async function updateStatus(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const { status } = req.body as { status: string };
    const result = await withTransaction(async (client) => {
      const existing = await client.query(`SELECT * FROM purchase_orders WHERE id=$1 AND organization_id=$2 FOR UPDATE`, [req.params.id, organizationId]);
      if (existing.rowCount === 0) throw Errors.notFound("Purchase order not found");
      const current = existing.rows[0].status;
      if (!VALID_TRANSITIONS[current]?.includes(status)) {
        throw Errors.businessRule(`Cannot transition purchase order from '${current}' to '${status}'`);
      }
      const r = await client.query(`UPDATE purchase_orders SET status=$1 WHERE id=$2 RETURNING *`, [status, req.params.id]);
      await writeAudit({ organizationId, userId, action: "purchase_order.status_change", module: "purchase", entity: "purchase_order", entityId: String(req.params.id), oldValue: { status: current }, newValue: { status } }, client);
      return r.rows[0];
    });
    return ok(res, result, "Purchase order status updated");
  } catch (err) { next(err); }
}

/** Records a goods receipt: increases stock (purchase_receipt movement) and tracks received_qty
 *  per PO line so the system knows when a PO is fully received. */
export async function createGoodsReceipt(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = goodsReceiptSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const poRes = await client.query(`SELECT * FROM purchase_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [body.purchaseOrderId, organizationId]);
      if (poRes.rowCount === 0) throw Errors.notFound("Purchase order not found");
      const po = poRes.rows[0];
      if (!["sent", "partially_received"].includes(po.status)) {
        throw Errors.businessRule(`Cannot receive goods for a PO with status '${po.status}'`);
      }

      const number = await nextDocumentNumber(client, organizationId, "goods_receipt");
      const grnRes = await client.query(
        `INSERT INTO goods_receipts (organization_id, grn_number, purchase_order_id, warehouse_id, receipt_date, notes, created_by)
         VALUES ($1,$2,$3,$4,COALESCE($5,CURRENT_DATE),$6,$7) RETURNING *`,
        [organizationId, number, po.id, po.warehouse_id, body.receiptDate || null, body.notes || null, userId]
      );

      for (const item of body.items) {
        const lineRes = await client.query(`SELECT * FROM purchase_order_items WHERE id = $1 AND purchase_order_id = $2 FOR UPDATE`, [item.purchaseOrderItemId, po.id]);
        if (lineRes.rowCount === 0) throw Errors.validation("Purchase order line item not found");
        const line = lineRes.rows[0];
        const newReceived = Number(line.received_qty) + item.quantity;
        if (newReceived > Number(line.quantity) + 0.001) {
          throw Errors.businessRule(`Cannot receive more than ordered quantity for this line (ordered ${line.quantity}, already received ${line.received_qty})`);
        }
        await client.query(`UPDATE purchase_order_items SET received_qty = $1 WHERE id = $2`, [newReceived, line.id]);
        await client.query(
          `INSERT INTO goods_receipt_items (goods_receipt_id, purchase_order_item_id, product_id, quantity) VALUES ($1,$2,$3,$4)`,
          [grnRes.rows[0].id, line.id, item.productId, item.quantity]
        );
        await recordStockMovement(client, {
          organizationId, productId: item.productId, warehouseId: po.warehouse_id, quantity: item.quantity,
          movementType: "purchase_receipt", referenceType: "purchase_order", referenceId: po.id, unitCost: Number(line.unit_price), userId,
        });
      }

      const allLinesRes = await client.query(`SELECT quantity, received_qty FROM purchase_order_items WHERE purchase_order_id = $1`, [po.id]);
      const fullyReceived = allLinesRes.rows.every((r: any) => Number(r.received_qty) >= Number(r.quantity) - 0.001);
      const newStatus = fullyReceived ? "received" : "partially_received";
      await client.query(`UPDATE purchase_orders SET status = $1 WHERE id = $2`, [newStatus, po.id]);

      await writeAudit({ organizationId, userId, action: "goods_receipt.create", module: "purchase", entity: "goods_receipt", entityId: grnRes.rows[0].id, newValue: grnRes.rows[0] }, client);
      return grnRes.rows[0];
    });
    return ok(res, result, "Goods receipt recorded and stock updated", 201);
  } catch (err) { next(err); }
}
