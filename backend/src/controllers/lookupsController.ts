import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { categorySchema, brandSchema, unitSchema, taxRateSchema, warehouseSchema } from "../validators/masterData";
import { writeAudit } from "../services/audit";

// ---------- Categories ----------
export async function listCategories(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(`SELECT * FROM categories WHERE organization_id = $1 ORDER BY name ASC`, [req.user!.organizationId]);
    return ok(res, r.rows);
  } catch (err) { next(err); }
}
export async function createCategory(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = categorySchema.parse(req.body);
    const r = await pool.query(
      `INSERT INTO categories (organization_id, name, parent_id) VALUES ($1,$2,$3) RETURNING *`,
      [req.user!.organizationId, body.name, body.parentId || null]
    );
    return ok(res, r.rows[0], "Category created", 201);
  } catch (err) { next(err); }
}
export async function deleteCategory(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const inUse = await pool.query(`SELECT COUNT(*) FROM products WHERE category_id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (parseInt(inUse.rows[0].count, 10) > 0) throw Errors.businessRule("Cannot delete a category in use by products.");
    await pool.query(`DELETE FROM categories WHERE id = $1 AND organization_id = $2`, [req.params.id, req.user!.organizationId]);
    return ok(res, null, "Category deleted");
  } catch (err) { next(err); }
}

// ---------- Brands ----------
export async function listBrands(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(`SELECT * FROM brands WHERE organization_id = $1 ORDER BY name ASC`, [req.user!.organizationId]);
    return ok(res, r.rows);
  } catch (err) { next(err); }
}
export async function createBrand(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = brandSchema.parse(req.body);
    const r = await pool.query(`INSERT INTO brands (organization_id, name) VALUES ($1,$2) RETURNING *`, [req.user!.organizationId, body.name]);
    return ok(res, r.rows[0], "Brand created", 201);
  } catch (err) { next(err); }
}

// ---------- Units ----------
export async function listUnits(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(`SELECT * FROM units WHERE organization_id = $1 ORDER BY name ASC`, [req.user!.organizationId]);
    return ok(res, r.rows);
  } catch (err) { next(err); }
}
export async function createUnit(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = unitSchema.parse(req.body);
    const r = await pool.query(`INSERT INTO units (organization_id, name, short_code) VALUES ($1,$2,$3) RETURNING *`, [req.user!.organizationId, body.name, body.shortCode]);
    return ok(res, r.rows[0], "Unit created", 201);
  } catch (err) { next(err); }
}

// ---------- Tax Rates ----------
export async function listTaxRates(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(`SELECT * FROM tax_rates WHERE organization_id = $1 AND is_active = true ORDER BY rate_percent ASC`, [req.user!.organizationId]);
    return ok(res, r.rows);
  } catch (err) { next(err); }
}
export async function createTaxRate(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = taxRateSchema.parse(req.body);
    const r = await pool.query(
      `INSERT INTO tax_rates (organization_id, name, rate_percent, components, is_inclusive) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user!.organizationId, body.name, body.ratePercent, body.components ? JSON.stringify(body.components) : null, body.isInclusive]
    );
    return ok(res, r.rows[0], "Tax rate created", 201);
  } catch (err) { next(err); }
}

// ---------- Warehouses ----------
export async function listWarehouses(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(
      `SELECT w.*, COALESCE(SUM(inv.quantity), 0) AS total_units_in_stock
       FROM warehouses w LEFT JOIN inventory inv ON inv.warehouse_id = w.id
       WHERE w.organization_id = $1 AND w.deleted_at IS NULL GROUP BY w.id ORDER BY w.name ASC`,
      [req.user!.organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}
export async function createWarehouse(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = warehouseSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const r = await client.query(
        `INSERT INTO warehouses (organization_id, branch_id, name, code, address, manager_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [organizationId, body.branchId || null, body.name, body.code, body.address || null, body.managerId || null]
      );
      await writeAudit({ organizationId, userId, action: "warehouse.create", module: "inventory", entity: "warehouse", entityId: r.rows[0].id, newValue: r.rows[0] }, client);
      return r.rows[0];
    });
    return ok(res, result, "Warehouse created", 201);
  } catch (err) { next(err); }
}
export async function updateWarehouse(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = warehouseSchema.partial().parse(req.body);
    const existing = await pool.query(`SELECT * FROM warehouses WHERE id = $1 AND organization_id = $2`, [req.params.id, req.user!.organizationId]);
    if (existing.rowCount === 0) throw Errors.notFound("Warehouse not found");
    const merged = { ...existing.rows[0], ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) };
    const r = await pool.query(
      `UPDATE warehouses SET name=$1, code=$2, address=$3, branch_id=$4, manager_id=$5 WHERE id=$6 RETURNING *`,
      [merged.name, merged.code, merged.address, merged.branch_id, merged.manager_id, req.params.id]
    );
    return ok(res, r.rows[0], "Warehouse updated");
  } catch (err) { next(err); }
}
