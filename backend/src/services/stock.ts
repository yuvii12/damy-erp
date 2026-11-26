import { PoolClient } from "pg";
import { Errors } from "../utils/response";

export type MovementType =
  | "purchase_receipt" | "sale" | "sales_return" | "purchase_return"
  | "adjustment_in" | "adjustment_out" | "transfer_in" | "transfer_out"
  | "production_in" | "production_out" | "opening_stock";

const INBOUND: MovementType[] = ["purchase_receipt", "sales_return", "adjustment_in", "transfer_in", "production_in", "opening_stock"];

/**
 * Records a stock movement and updates the denormalized inventory cache, all inside the
 * caller's transaction. Enforces the "no negative stock unless explicitly allowed" business rule.
 * This is the ONLY function in the codebase allowed to touch `inventory.quantity` or insert
 * into `stock_movements`, keeping the ledger the single source of truth.
 */
export async function recordStockMovement(
  client: PoolClient,
  params: {
    organizationId: string;
    productId: string;
    warehouseId: string;
    quantity: number; // always positive
    movementType: MovementType;
    referenceType?: string;
    referenceId?: string;
    unitCost?: number;
    notes?: string;
    userId?: string | null;
  }
) {
  if (params.quantity <= 0) {
    throw Errors.validation("Stock movement quantity must be greater than zero");
  }
  const direction = INBOUND.includes(params.movementType) ? 1 : -1;

  // Lock the product row to serialize concurrent stock changes for this product/warehouse.
  const productRes = await client.query(
    `SELECT allow_negative_stock, track_inventory FROM products WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
    [params.productId, params.organizationId]
  );
  if (productRes.rowCount === 0) throw Errors.notFound("Product not found");
  const { allow_negative_stock, track_inventory } = productRes.rows[0];

  if (!track_inventory) {
    // Non-stock item (e.g. a service) — skip ledger entirely.
    return;
  }

  await client.query(
    `INSERT INTO inventory (organization_id, product_id, warehouse_id, quantity)
     VALUES ($1,$2,$3,0)
     ON CONFLICT (product_id, warehouse_id) DO NOTHING`,
    [params.organizationId, params.productId, params.warehouseId]
  );

  const invRes = await client.query(
    `SELECT quantity FROM inventory WHERE product_id = $1 AND warehouse_id = $2 FOR UPDATE`,
    [params.productId, params.warehouseId]
  );
  const currentQty = Number(invRes.rows[0].quantity);
  const delta = direction * params.quantity;
  const newQty = currentQty + delta;

  if (newQty < 0 && !allow_negative_stock) {
    throw Errors.businessRule(
      `Insufficient stock: only ${currentQty} available for this product in the selected warehouse.`
    );
  }

  await client.query(
    `UPDATE inventory SET quantity = $1, updated_at = now() WHERE product_id = $2 AND warehouse_id = $3`,
    [newQty, params.productId, params.warehouseId]
  );

  await client.query(
    `INSERT INTO stock_movements
      (organization_id, product_id, warehouse_id, movement_type, quantity, direction, reference_type, reference_id, unit_cost, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      params.organizationId, params.productId, params.warehouseId, params.movementType,
      params.quantity, direction, params.referenceType ?? null, params.referenceId ?? null,
      params.unitCost ?? null, params.notes ?? null, params.userId ?? null,
    ]
  );

  return newQty;
}

export async function getStockLevel(client: PoolClient, productId: string, warehouseId: string): Promise<number> {
  const res = await client.query(
    `SELECT quantity FROM inventory WHERE product_id = $1 AND warehouse_id = $2`,
    [productId, warehouseId]
  );
  return res.rowCount ? Number(res.rows[0].quantity) : 0;
}
