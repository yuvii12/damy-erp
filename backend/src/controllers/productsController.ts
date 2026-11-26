import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { productSchema } from "../validators/masterData";
import { writeAudit } from "../services/audit";

const SORT_COLUMNS = ["name", "created_at", "sku", "selling_price"];

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: SORT_COLUMNS, defaultSort: "created_at" });
    const status = req.query.status as string | undefined;
    const lowStock = req.query.lowStock === "true";

    const conditions = ["p.organization_id = $1", "p.deleted_at IS NULL"];
    const values: unknown[] = [organizationId];
    if (params.search) {
      values.push(`%${params.search}%`);
      conditions.push(`(p.name ILIKE $${values.length} OR p.sku ILIKE $${values.length} OR p.barcode ILIKE $${values.length})`);
    }
    if (status) { values.push(status); conditions.push(`p.status = $${values.length}`); }
    const where = conditions.join(" AND ");

    const havingClause = lowStock ? `HAVING COALESCE(SUM(inv.quantity), 0) <= p.min_stock_level` : "";

    const totalRes = await pool.query(
      `SELECT COUNT(*) FROM (
         SELECT p.id FROM products p LEFT JOIN inventory inv ON inv.product_id = p.id
         WHERE ${where} GROUP BY p.id, p.min_stock_level ${havingClause}
       ) sub`,
      values
    );
    const total = parseInt(totalRes.rows[0].count, 10);

    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT p.*, c.name AS category_name, b.name AS brand_name, u.short_code AS unit_code, t.name AS tax_name, t.rate_percent AS tax_rate_percent,
              COALESCE(SUM(inv.quantity), 0) AS total_stock
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN units u ON u.id = p.unit_id
       LEFT JOIN tax_rates t ON t.id = p.tax_rate_id
       LEFT JOIN inventory inv ON inv.product_id = p.id
       WHERE ${where}
       GROUP BY p.id, c.name, b.name, u.short_code, t.name, t.rate_percent
       ${havingClause}
       ORDER BY p.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, total));
  } catch (err) { next(err); }
}

export async function getOne(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const r = await pool.query(
      `SELECT p.*, c.name AS category_name, b.name AS brand_name, u.short_code AS unit_code
       FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN units u ON u.id = p.unit_id
       WHERE p.id = $1 AND p.organization_id = $2 AND p.deleted_at IS NULL`,
      [req.params.id, organizationId]
    );
    if (r.rowCount === 0) throw Errors.notFound("Product not found");
    const stockRes = await pool.query(
      `SELECT inv.warehouse_id, w.name AS warehouse_name, inv.quantity FROM inventory inv
       JOIN warehouses w ON w.id = inv.warehouse_id WHERE inv.product_id = $1`,
      [req.params.id]
    );
    return ok(res, { ...r.rows[0], stockByWarehouse: stockRes.rows });
  } catch (err) { next(err); }
}

export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = productSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const r = await client.query(
        `INSERT INTO products (organization_id, sku, name, description, category_id, brand_id, unit_id, tax_rate_id, cost_price, selling_price, min_stock_level, barcode, image_url, track_inventory, allow_negative_stock, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
        [organizationId, body.sku, body.name, body.description || null, body.categoryId || null, body.brandId || null, body.unitId,
         body.taxRateId || null, body.costPrice, body.sellingPrice, body.minStockLevel, body.barcode || null, body.imageUrl || null,
         body.trackInventory, body.allowNegativeStock, body.status, userId]
      );
      await writeAudit({ organizationId, userId, action: "product.create", module: "inventory", entity: "product", entityId: r.rows[0].id, newValue: r.rows[0] }, client);
      return r.rows[0];
    });
    return ok(res, result, "Product created", 201);
  } catch (err) { next(err); }
}

export async function update(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = productSchema.partial().parse(req.body);
    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM products WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (existingRes.rowCount === 0) throw Errors.notFound("Product not found");
      const existing = existingRes.rows[0];
      const camelToSnake: Record<string, string> = {
        sku: "sku", name: "name", description: "description", categoryId: "category_id", brandId: "brand_id", unitId: "unit_id",
        taxRateId: "tax_rate_id", costPrice: "cost_price", sellingPrice: "selling_price", minStockLevel: "min_stock_level",
        barcode: "barcode", imageUrl: "image_url", trackInventory: "track_inventory", allowNegativeStock: "allow_negative_stock", status: "status",
      };
      const merged: Record<string, unknown> = { ...existing };
      for (const [k, v] of Object.entries(body)) {
        if (v !== undefined) merged[camelToSnake[k]] = v;
      }
      const r = await client.query(
        `UPDATE products SET sku=$1, name=$2, description=$3, category_id=$4, brand_id=$5, unit_id=$6, tax_rate_id=$7,
           cost_price=$8, selling_price=$9, min_stock_level=$10, barcode=$11, image_url=$12, track_inventory=$13, allow_negative_stock=$14, status=$15
         WHERE id = $16 RETURNING *`,
        [merged.sku, merged.name, merged.description, merged.category_id, merged.brand_id, merged.unit_id, merged.tax_rate_id,
         merged.cost_price, merged.selling_price, merged.min_stock_level, merged.barcode, merged.image_url, merged.track_inventory,
         merged.allow_negative_stock, merged.status, req.params.id]
      );
      await writeAudit({ organizationId, userId, action: "product.update", module: "inventory", entity: "product", entityId: String(req.params.id), oldValue: existing, newValue: r.rows[0] }, client);
      return r.rows[0];
    });
    return ok(res, result, "Product updated");
  } catch (err) { next(err); }
}

export async function remove(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM products WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (existingRes.rowCount === 0) throw Errors.notFound("Product not found");
      const txnRes = await client.query(`SELECT COUNT(*) FROM stock_movements WHERE product_id = $1`, [req.params.id]);
      if (parseInt(txnRes.rows[0].count, 10) > 0) {
        throw Errors.businessRule("Cannot delete a product with transaction history. Mark it inactive instead.");
      }
      await client.query(`UPDATE products SET deleted_at = now() WHERE id = $1`, [req.params.id]);
      await writeAudit({ organizationId, userId, action: "product.delete", module: "inventory", entity: "product", entityId: String(req.params.id), oldValue: existingRes.rows[0] }, client);
    });
    return ok(res, null, "Product deleted");
  } catch (err) { next(err); }
}
