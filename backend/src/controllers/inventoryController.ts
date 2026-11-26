import { Response, NextFunction } from "express";
import { z } from "zod";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { recordStockMovement } from "../services/stock";
import { nextDocumentNumber } from "../services/numbering";
import { writeAudit } from "../services/audit";

/** Stock ledger: the immutable movement history, filterable by product/warehouse/type/date. */
export async function ledger(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at"], defaultSort: "created_at" });
    const conditions = ["sm.organization_id = $1"];
    const values: unknown[] = [organizationId];
    if (req.query.productId) { values.push(req.query.productId); conditions.push(`sm.product_id = $${values.length}`); }
    if (req.query.warehouseId) { values.push(req.query.warehouseId); conditions.push(`sm.warehouse_id = $${values.length}`); }
    if (req.query.movementType) { values.push(req.query.movementType); conditions.push(`sm.movement_type = $${values.length}`); }
    const where = conditions.join(" AND ");

    const totalRes = await pool.query(`SELECT COUNT(*) FROM stock_movements sm WHERE ${where}`, values);
    const total = parseInt(totalRes.rows[0].count, 10);

    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT sm.*, p.name AS product_name, p.sku, w.name AS warehouse_name, u.full_name AS created_by_name
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       JOIN warehouses w ON w.id = sm.warehouse_id
       LEFT JOIN users u ON u.id = sm.created_by
       WHERE ${where} ORDER BY sm.created_at ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, total));
  } catch (err) { next(err); }
}

const adjustmentSchema = z.object({
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  quantity: z.number().positive(),
  direction: z.enum(["in", "out"]),
  reason: z.string().min(1),
});

/** Manual stock adjustment (damage, correction, opening stock, etc). */
export async function adjustStock(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = adjustmentSchema.parse(req.body);
    await withTransaction(async (client) => {
      const newQty = await recordStockMovement(client, {
        organizationId, productId: body.productId, warehouseId: body.warehouseId, quantity: body.quantity,
        movementType: body.direction === "in" ? "adjustment_in" : "adjustment_out",
        referenceType: "adjustment", notes: body.reason, userId,
      });
      await writeAudit({
        organizationId, userId, action: "stock.adjust", module: "inventory", entity: "product", entityId: body.productId,
        newValue: { direction: body.direction, quantity: body.quantity, reason: body.reason, resultingQuantity: newQty },
      }, client);
    });
    return ok(res, null, "Stock adjusted successfully");
  } catch (err) { next(err); }
}

// ---------- Stock Transfers ----------
export async function listTransfers(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(
      `SELECT st.*, fw.name AS from_warehouse_name, tw.name AS to_warehouse_name,
              (SELECT json_agg(json_build_object('productId', sti.product_id, 'productName', p.name, 'quantity', sti.quantity))
               FROM stock_transfer_items sti JOIN products p ON p.id = sti.product_id WHERE sti.stock_transfer_id = st.id) AS items
       FROM stock_transfers st
       JOIN warehouses fw ON fw.id = st.from_warehouse_id
       JOIN warehouses tw ON tw.id = st.to_warehouse_id
       WHERE st.organization_id = $1 ORDER BY st.created_at DESC`,
      [req.user!.organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

const transferSchema = z.object({
  fromWarehouseId: z.string().uuid(),
  toWarehouseId: z.string().uuid(),
  notes: z.string().optional(),
  items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().positive() })).min(1),
});

export async function requestTransfer(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = transferSchema.parse(req.body);
    if (body.fromWarehouseId === body.toWarehouseId) throw Errors.validation("Source and destination warehouse must differ");

    const result = await withTransaction(async (client) => {
      const transferNumber = await nextDocumentNumber(client, organizationId, "stock_transfer");
      const stRes = await client.query(
        `INSERT INTO stock_transfers (organization_id, transfer_number, from_warehouse_id, to_warehouse_id, notes, requested_by)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [organizationId, transferNumber, body.fromWarehouseId, body.toWarehouseId, body.notes || null, userId]
      );
      for (const item of body.items) {
        await client.query(
          `INSERT INTO stock_transfer_items (stock_transfer_id, product_id, quantity) VALUES ($1,$2,$3)`,
          [stRes.rows[0].id, item.productId, item.quantity]
        );
      }
      await writeAudit({ organizationId, userId, action: "stock_transfer.request", module: "inventory", entity: "stock_transfer", entityId: stRes.rows[0].id, newValue: body }, client);
      return stRes.rows[0];
    });
    return ok(res, result, "Transfer request created", 201);
  } catch (err) { next(err); }
}

/** Approves a pending transfer and atomically moves stock: transfer_out of source, transfer_in to destination. */
export async function approveTransfer(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const result = await withTransaction(async (client) => {
      const stRes = await client.query(`SELECT * FROM stock_transfers WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [req.params.id, organizationId]);
      if (stRes.rowCount === 0) throw Errors.notFound("Transfer not found");
      const transfer = stRes.rows[0];
      if (transfer.status !== "pending") throw Errors.businessRule(`Cannot approve a transfer with status '${transfer.status}'`);

      const itemsRes = await client.query(`SELECT * FROM stock_transfer_items WHERE stock_transfer_id = $1`, [req.params.id]);
      for (const item of itemsRes.rows) {
        await recordStockMovement(client, {
          organizationId, productId: item.product_id, warehouseId: transfer.from_warehouse_id, quantity: Number(item.quantity),
          movementType: "transfer_out", referenceType: "stock_transfer", referenceId: transfer.id, userId,
        });
        await recordStockMovement(client, {
          organizationId, productId: item.product_id, warehouseId: transfer.to_warehouse_id, quantity: Number(item.quantity),
          movementType: "transfer_in", referenceType: "stock_transfer", referenceId: transfer.id, userId,
        });
      }
      const updated = await client.query(
        `UPDATE stock_transfers SET status = 'completed', approved_by = $1, approved_at = now() WHERE id = $2 RETURNING *`,
        [userId, transfer.id]
      );
      await writeAudit({ organizationId, userId, action: "stock_transfer.approve", module: "inventory", entity: "stock_transfer", entityId: transfer.id, oldValue: transfer, newValue: updated.rows[0] }, client);
      return updated.rows[0];
    });
    return ok(res, result, "Transfer approved and stock moved");
  } catch (err) { next(err); }
}

export async function rejectTransfer(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const r = await pool.query(
      `UPDATE stock_transfers SET status = 'rejected' WHERE id = $1 AND organization_id = $2 AND status = 'pending' RETURNING *`,
      [req.params.id, organizationId]
    );
    if (r.rowCount === 0) throw Errors.businessRule("Only pending transfers can be rejected");
    await writeAudit({ organizationId, userId, action: "stock_transfer.reject", module: "inventory", entity: "stock_transfer", entityId: String(req.params.id) });
    return ok(res, r.rows[0], "Transfer rejected");
  } catch (err) { next(err); }
}
