import { Response, NextFunction, Request } from "express";
import crypto from "crypto";
import { withTransaction, pool } from "../lib/db";
import { hashPassword, verifyPassword, signAccessToken, signRefreshToken, verifyRefreshToken, refreshTokenExpiryDate } from "../utils/auth";
import { registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, changePasswordSchema } from "../validators/auth";
import { ok, Errors } from "../utils/response";
import { seedDefaultRolesForOrg } from "../services/roles";
import { ensureDefaultAccounts } from "../services/accounting";
import { writeAudit } from "../services/audit";
import { AuthedRequest } from "../types";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

function clientMeta(req: Request) {
  return { ip: req.ip, userAgent: req.headers["user-agent"] as string | undefined };
}

/** Registers a brand new organization + its first Org Admin user, fully seeded. */
export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const body = registerSchema.parse(req.body);
    const { ip, userAgent } = clientMeta(req);

    const result = await withTransaction(async (client) => {
      const existing = await client.query(`SELECT id FROM organizations WHERE lower(name) = lower($1)`, [body.organizationName]);
      if ((existing.rowCount ?? 0) > 0) {
        // Org names aren't required to be globally unique, but we warn to avoid confusion — proceed anyway.
      }

      const orgRes = await client.query(
        `INSERT INTO organizations (name, email, currency) VALUES ($1,$2,$3) RETURNING id`,
        [body.organizationName, body.email, body.currency || "INR"]
      );
      const organizationId = orgRes.rows[0].id;

      await ensureDefaultAccounts(client, organizationId);
      const roleIdBySlug = await seedDefaultRolesForOrg(client, organizationId);

      // seed baseline units/tax so the org isn't empty
      await client.query(
        `INSERT INTO units (organization_id, name, short_code) VALUES ($1,'Piece','pcs'),($1,'Kilogram','kg'),($1,'Box','box')`,
        [organizationId]
      );

      const passwordHash = await hashPassword(body.password);
      const userRes = await client.query(
        `INSERT INTO users (organization_id, role_id, full_name, email, password_hash, is_super_admin, email_verified_at)
         VALUES ($1,$2,$3,$4,$5,false,now()) RETURNING id, full_name, email`,
        [organizationId, roleIdBySlug["org_admin"], body.fullName, body.email, passwordHash]
      );
      const user = userRes.rows[0];

      await writeAudit({
        organizationId, userId: user.id, action: "organization.register", module: "auth", entity: "organization",
        entityId: organizationId, newValue: { name: body.organizationName }, ipAddress: ip, userAgent,
      }, client);

      return { organizationId, user };
    });

    const accessToken = signAccessToken({ sub: result.user.id, orgId: result.organizationId, roleId: "" });
    return ok(res, {
      user: { id: result.user.id, fullName: result.user.full_name, email: result.user.email },
      organizationId: result.organizationId,
      accessToken,
    }, "Organization and admin account created", 201);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  const { ip, userAgent } = clientMeta(req);
  try {
    const body = loginSchema.parse(req.body);

    const userRes = await pool.query(
      `SELECT u.*, r.slug AS role_slug FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = $1 AND u.deleted_at IS NULL`,
      [body.email]
    );

    if (userRes.rowCount === 0) {
      await pool.query(
        `INSERT INTO login_activity (email_attempted, success, reason, ip_address, user_agent) VALUES ($1,false,'no_such_user',$2,$3)`,
        [body.email, ip, userAgent]
      );
      throw Errors.unauthorized("Invalid email or password");
    }
    const user = userRes.rows[0];

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw Errors.forbidden(`Account locked due to too many failed attempts. Try again after ${new Date(user.locked_until).toLocaleTimeString()}.`);
    }
    if (user.status !== "active") {
      throw Errors.forbidden("This account has been suspended or disabled.");
    }

    const validPassword = await verifyPassword(body.password, user.password_hash);
    if (!validPassword) {
      const failedCount = user.failed_login_count + 1;
      const lockUntil = failedCount >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MINUTES * 60000) : null;
      await pool.query(
        `UPDATE users SET failed_login_count = $1, locked_until = $2 WHERE id = $3`,
        [failedCount, lockUntil, user.id]
      );
      await pool.query(
        `INSERT INTO login_activity (user_id, organization_id, email_attempted, success, reason, ip_address, user_agent) VALUES ($1,$2,$3,false,'bad_password',$4,$5)`,
        [user.id, user.organization_id, body.email, ip, userAgent]
      );
      throw Errors.unauthorized(lockUntil ? "Too many failed attempts. Account temporarily locked." : "Invalid email or password");
    }

    await pool.query(
      `UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now(), last_login_ip = $1 WHERE id = $2`,
      [ip, user.id]
    );
    await pool.query(
      `INSERT INTO login_activity (user_id, organization_id, email_attempted, success, ip_address, user_agent) VALUES ($1,$2,$3,true,$4,$5)`,
      [user.id, user.organization_id, body.email, ip, userAgent]
    );

    const accessToken = signAccessToken({ sub: user.id, orgId: user.organization_id, roleId: user.role_id });
    const jti = crypto.randomUUID();
    const refreshToken = signRefreshToken({ sub: user.id, jti });
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await pool.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, user_agent, ip_address, expires_at) VALUES ($1,$2,$3,$4,$5,$6)`,
      [jti, user.id, tokenHash, userAgent, ip, refreshTokenExpiryDate()]
    );

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/api/auth",
    });

    return ok(res, {
      accessToken,
      user: {
        id: user.id, fullName: user.full_name, email: user.email,
        role: user.role_slug, organizationId: user.organization_id, isSuperAdmin: user.is_super_admin,
      },
    }, "Login successful");
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) throw Errors.unauthorized("No refresh token provided");
    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      throw Errors.unauthorized("Invalid or expired refresh token");
    }
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const tokenRes = await pool.query(
      `SELECT * FROM refresh_tokens WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > now()`,
      [payload.jti, payload.sub]
    );
    if (tokenRes.rowCount === 0 || tokenRes.rows[0].token_hash !== tokenHash) {
      throw Errors.unauthorized("Refresh token is no longer valid");
    }
    const userRes = await pool.query(`SELECT id, organization_id, role_id, status FROM users WHERE id = $1 AND deleted_at IS NULL`, [payload.sub]);
    if (userRes.rowCount === 0 || userRes.rows[0].status !== "active") throw Errors.unauthorized("User not found or inactive");
    const user = userRes.rows[0];
    const accessToken = signAccessToken({ sub: user.id, orgId: user.organization_id, roleId: user.role_id });
    return ok(res, { accessToken }, "Token refreshed");
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.refreshToken;
    if (token) {
      try {
        const payload = verifyRefreshToken(token);
        await pool.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1`, [payload.jti]);
      } catch { /* ignore invalid token on logout */ }
    }
    res.clearCookie("refreshToken", { path: "/api/auth" });
    return ok(res, null, "Logged out");
  } catch (err) {
    next(err);
  }
}

export async function me(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw Errors.unauthorized();
    const orgRes = await pool.query(`SELECT id, name, currency, logo_url, invoice_prefix FROM organizations WHERE id = $1`, [req.user.organizationId]);
    return ok(res, {
      id: req.user.id,
      fullName: req.user.fullName,
      email: req.user.email,
      role: req.user.roleSlug,
      isSuperAdmin: req.user.isSuperAdmin,
      permissions: Array.from(req.user.permissions),
      organization: orgRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw Errors.unauthorized();
    const body = changePasswordSchema.parse(req.body);
    const userRes = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [req.user.id]);
    const valid = await verifyPassword(body.currentPassword, userRes.rows[0].password_hash);
    if (!valid) throw Errors.validation("Current password is incorrect");
    const newHash = await hashPassword(body.newPassword);
    await pool.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [newHash, req.user.id]);
    await writeAudit({ organizationId: req.user.organizationId, userId: req.user.id, action: "user.change_password", module: "auth", entity: "user", entityId: req.user.id });
    return ok(res, null, "Password changed successfully");
  } catch (err) {
    next(err);
  }
}

/** Forgot password: issues a reset token. In production this would be emailed; for this
 *  environment (no SMTP configured) we return it directly so the flow is fully demonstrable. */
export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const body = forgotPasswordSchema.parse(req.body);
    const userRes = await pool.query(`SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL`, [body.email]);
    // Always return success to avoid user enumeration.
    if (userRes.rowCount === 0) {
      return ok(res, null, "If that email exists, a reset link has been generated");
    }
    const token = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    await pool.query(`UPDATE users SET password_reset_token = $1, password_reset_expires = $2 WHERE id = $3`, [token, expires, userRes.rows[0].id]);
    return ok(res, { resetToken: token, note: "SMTP not configured in this environment — token returned directly instead of emailed." }, "Password reset token generated");
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const body = resetPasswordSchema.parse(req.body);
    const userRes = await pool.query(
      `SELECT id FROM users WHERE password_reset_token = $1 AND password_reset_expires > now()`,
      [body.token]
    );
    if (userRes.rowCount === 0) throw Errors.validation("Reset token is invalid or has expired");
    const newHash = await hashPassword(body.password);
    await pool.query(
      `UPDATE users SET password_hash = $1, password_reset_token = NULL, password_reset_expires = NULL, failed_login_count = 0, locked_until = NULL WHERE id = $2`,
      [newHash, userRes.rows[0].id]
    );
    return ok(res, null, "Password reset successfully");
  } catch (err) {
    next(err);
  }
}
