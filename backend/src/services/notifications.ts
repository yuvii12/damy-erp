import { pool } from "../lib/db";

interface NotifyParams {
  organizationId: string;
  userId?: string; // if omitted, notifies all org_admin/super_admin users
  type: string;
  title: string;
  message?: string;
  link?: string;
}

export async function createNotification(params: NotifyParams) {
  try {
    let targetUserIds: string[] = [];
    if (params.userId) {
      targetUserIds = [params.userId];
    } else {
      const admins = await pool.query(
        `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
         WHERE u.organization_id = $1 AND r.slug IN ('org_admin','manager') AND u.deleted_at IS NULL`,
        [params.organizationId]
      );
      targetUserIds = admins.rows.map((r: any) => r.id);
    }
    for (const uid of targetUserIds) {
      await pool.query(
        `INSERT INTO notifications (organization_id, user_id, type, title, message, link) VALUES ($1,$2,$3,$4,$5,$6)`,
        [params.organizationId, uid, params.type, params.title, params.message || null, params.link || null]
      );
    }
  } catch (err) {
    // Notifications must never break the primary business transaction.
    console.error("Failed to create notification:", err);
  }
}
