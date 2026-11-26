import { PoolClient } from "pg";
import { pool } from "../lib/db";

interface AuditParams {
  organizationId: string;
  userId?: string | null;
  action: string;   // e.g. "invoice.create"
  module: string;   // e.g. "sales"
  entity: string;   // e.g. "invoice"
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Writes an immutable audit log row. Accepts an optional transactional client so the
 *  log is written atomically alongside the business operation it describes. */
export async function writeAudit(params: AuditParams, client?: PoolClient) {
  const runner = client || pool;
  await runner.query(
    `INSERT INTO audit_logs
      (organization_id, user_id, action, module, entity, entity_id, old_value, new_value, ip_address, user_agent)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      params.organizationId,
      params.userId ?? null,
      params.action,
      params.module,
      params.entity,
      params.entityId ?? null,
      params.oldValue ? JSON.stringify(params.oldValue) : null,
      params.newValue ? JSON.stringify(params.newValue) : null,
      params.ipAddress ?? null,
      params.userAgent ?? null,
    ]
  );
}
