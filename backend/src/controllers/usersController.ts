import { Response, NextFunction } from "express";
import { z } from "zod";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { hashPassword } from "../utils/auth";
import { writeAudit } from "../services/audit";

export async function listUsers(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.last_login_at, u.created_at, r.name AS role_name, r.slug AS role_slug,
              b.name AS branch_name, d.name AS department_name
       FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN branches b ON b.id = u.branch_id LEFT JOIN departments d ON d.id = u.department_id
       WHERE u.organization_id = $1 AND u.deleted_at IS NULL ORDER BY u.created_at DESC`,
      [req.user!.organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

export async function listRoles(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(
      `SELECT ro.*, (SELECT COUNT(*) FROM role_permissions rp WHERE rp.role_id = ro.id) AS permission_count,
              (SELECT COUNT(*) FROM users u WHERE u.role_id = ro.id AND u.deleted_at IS NULL) AS user_count
       FROM roles ro WHERE ro.organization_id = $1 ORDER BY ro.name ASC`,
      [req.user!.organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

export async function getRolePermissions(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(
      `SELECT p.code, p.module, p.description, EXISTS(SELECT 1 FROM role_permissions rp WHERE rp.role_id=$1 AND rp.permission_id=p.id) AS granted
       FROM permissions p ORDER BY p.module, p.code`,
      [req.params.roleId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

const createUserSchema = z.object({
  fullName: z.string().min(2).max(150),
  email: z.string().email(),
  password: z.string().min(8),
  roleId: z.string().uuid(),
  branchId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  phone: z.string().optional().nullable(),
});

export async function createUser(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: actingUserId } = req.user!;
    const body = createUserSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const roleRes = await client.query(`SELECT id FROM roles WHERE id = $1 AND organization_id = $2`, [body.roleId, organizationId]);
      if (roleRes.rowCount === 0) throw Errors.validation("Role not found in this organization");
      const passwordHash = await hashPassword(body.password);
      const r = await client.query(
        `INSERT INTO users (organization_id, role_id, full_name, email, phone, password_hash, branch_id, department_id, email_verified_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now()) RETURNING id, full_name, email, status`,
        [organizationId, body.roleId, body.fullName, body.email, body.phone || null, passwordHash, body.branchId || null, body.departmentId || null]
      );
      await writeAudit({ organizationId, userId: actingUserId, action: "user.create", module: "settings", entity: "user", entityId: r.rows[0].id, newValue: { email: body.email, role: body.roleId } }, client);
      return r.rows[0];
    });
    return ok(res, result, "User created", 201);
  } catch (err) { next(err); }
}

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(150).optional(),
  roleId: z.string().uuid().optional(),
  status: z.enum(["active", "suspended", "disabled"]).optional(),
  branchId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  phone: z.string().optional().nullable(),
});

export async function updateUser(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: actingUserId } = req.user!;
    const body = updateUserSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const existing = await client.query(`SELECT * FROM users WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR UPDATE`, [req.params.id, organizationId]);
      if (existing.rowCount === 0) throw Errors.notFound("User not found");
      const merged = { ...existing.rows[0], ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined).map(([k, v]) => [k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()), v])) };
      const r = await client.query(
        `UPDATE users SET full_name=$1, role_id=$2, status=$3, branch_id=$4, department_id=$5, phone=$6 WHERE id=$7 RETURNING id, full_name, email, status`,
        [merged.full_name, merged.role_id, merged.status, merged.branch_id, merged.department_id, merged.phone, req.params.id]
      );
      await writeAudit({ organizationId, userId: actingUserId, action: "user.update", module: "settings", entity: "user", entityId: String(req.params.id), oldValue: existing.rows[0], newValue: r.rows[0] }, client);
      return r.rows[0];
    });
    return ok(res, result, "User updated");
  } catch (err) { next(err); }
}

export async function deactivateUser(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: actingUserId } = req.user!;
    if (req.params.id === actingUserId) throw Errors.businessRule("You cannot deactivate your own account");
    await pool.query(`UPDATE users SET status = 'disabled' WHERE id = $1 AND organization_id = $2`, [req.params.id, organizationId]);
    await writeAudit({ organizationId, userId: actingUserId, action: "user.deactivate", module: "settings", entity: "user", entityId: String(req.params.id) });
    return ok(res, null, "User deactivated");
  } catch (err) { next(err); }
}

// ---------- Organization settings ----------
const orgSettingsSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  address: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  website: z.string().optional().nullable(),
  taxNumber: z.string().optional().nullable(),
  currency: z.string().optional(),
  timezone: z.string().optional(),
  invoicePrefix: z.string().optional(),
  purchasePrefix: z.string().optional(),
  salesOrderPrefix: z.string().optional(),
  quotationPrefix: z.string().optional(),
  paymentPrefix: z.string().optional(),
  expensePrefix: z.string().optional(),
});

export async function getOrgSettings(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(`SELECT * FROM organizations WHERE id = $1`, [req.user!.organizationId]);
    return ok(res, r.rows[0]);
  } catch (err) { next(err); }
}

export async function updateOrgSettings(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = orgSettingsSchema.parse(req.body);
    const existing = await pool.query(`SELECT * FROM organizations WHERE id = $1`, [organizationId]);
    const merged = { ...existing.rows[0], ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined).map(([k, v]) => [k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()), v])) };
    const r = await pool.query(
      `UPDATE organizations SET name=$1, address=$2, phone=$3, email=$4, website=$5, tax_number=$6, currency=$7, timezone=$8,
         invoice_prefix=$9, purchase_prefix=$10, sales_order_prefix=$11, quotation_prefix=$12, payment_prefix=$13, expense_prefix=$14
       WHERE id=$15 RETURNING *`,
      [merged.name, merged.address, merged.phone, merged.email, merged.website, merged.tax_number, merged.currency, merged.timezone,
       merged.invoice_prefix, merged.purchase_prefix, merged.sales_order_prefix, merged.quotation_prefix, merged.payment_prefix, merged.expense_prefix, organizationId]
    );
    await writeAudit({ organizationId, userId, action: "organization.update_settings", module: "settings", entity: "organization", entityId: organizationId, newValue: body });
    return ok(res, r.rows[0], "Settings updated");
  } catch (err) { next(err); }
}
