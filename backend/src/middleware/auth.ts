import { Response, NextFunction } from "express";
import { AuthedRequest, AuthUser } from "../types";
import { verifyAccessToken } from "../utils/auth";
import { pool } from "../lib/db";
import { Errors } from "../utils/response";

/**
 * Authenticates the request via Bearer JWT, loads the user's role + effective
 * permission set fresh from the DB (never trusts stale claims), and attaches
 * it to req.user. Also enforces org isolation implicitly, since every
 * subsequent query is scoped by req.user.organizationId.
 */
export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw Errors.unauthorized();
    }
    const token = header.slice("Bearer ".length);
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw Errors.unauthorized("Invalid or expired access token");
    }

    const userRes = await pool.query(
      `SELECT u.id, u.organization_id, u.role_id, u.full_name, u.email, u.is_super_admin, u.status,
              r.slug AS role_slug
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1 AND u.deleted_at IS NULL`,
      [payload.sub]
    );
    if (userRes.rowCount === 0) throw Errors.unauthorized("User no longer exists");
    const row = userRes.rows[0];
    if (row.status !== "active") throw Errors.forbidden("Account is not active");

    let permissions = new Set<string>();
    if (!row.is_super_admin) {
      const permRes = await pool.query(
        `SELECT p.code FROM role_permissions rp
         JOIN permissions p ON p.id = rp.permission_id
         WHERE rp.role_id = $1`,
        [row.role_id]
      );
      permissions = new Set(permRes.rows.map((r: any) => r.code));
    }

    const user: AuthUser = {
      id: row.id,
      organizationId: row.organization_id,
      roleId: row.role_id,
      roleSlug: row.role_slug,
      isSuperAdmin: row.is_super_admin,
      permissions,
      fullName: row.full_name,
      email: row.email,
    };
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Requires the authenticated user to hold ALL listed permission codes (super admins bypass). */
export function requirePermission(...codes: string[]) {
  return (req: AuthedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) return next(Errors.unauthorized());
    if (req.user.isSuperAdmin) return next();
    const missing = codes.filter((c) => !req.user!.permissions.has(c));
    if (missing.length > 0) {
      return next(Errors.forbidden(`Missing permission(s): ${missing.join(", ")}`));
    }
    next();
  };
}
