import { PoolClient } from "pg";
import { PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, ALL_PERMISSION_CODES } from "../config/permissions";

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  org_admin: "Organization Admin",
  manager: "Manager",
  accountant: "Accountant",
  sales_manager: "Sales Manager",
  sales_executive: "Sales Executive",
  purchase_manager: "Purchase Manager",
  inventory_manager: "Inventory Manager",
  employee: "Employee",
};

/** Ensures the global permissions catalogue exists (idempotent, run once at boot / migration time). */
export async function ensurePermissionsCatalogue(client: PoolClient) {
  for (const p of PERMISSIONS) {
    await client.query(
      `INSERT INTO permissions (code, module, description) VALUES ($1,$2,$3)
       ON CONFLICT (code) DO NOTHING`,
      [p.code, p.module, p.description]
    );
  }
}

/** Creates the full default set of roles (with permissions attached) for a brand-new organization. */
export async function seedDefaultRolesForOrg(client: PoolClient, organizationId: string): Promise<Record<string, string>> {
  await ensurePermissionsCatalogue(client);
  const permIdByCode = new Map<string, string>();
  const permRows = await client.query(`SELECT id, code FROM permissions`);
  for (const row of permRows.rows) permIdByCode.set(row.code, row.id);

  const roleIdBySlug: Record<string, string> = {};

  for (const slug of Object.keys(DEFAULT_ROLE_PERMISSIONS)) {
    const roleRes = await client.query(
      `INSERT INTO roles (organization_id, name, slug, description, is_system)
       VALUES ($1,$2,$3,$4,true) RETURNING id`,
      [organizationId, ROLE_LABELS[slug] || slug, slug, `Default ${ROLE_LABELS[slug] || slug} role`]
    );
    const roleId = roleRes.rows[0].id;
    roleIdBySlug[slug] = roleId;

    const codes = DEFAULT_ROLE_PERMISSIONS[slug] === "*" ? ALL_PERMISSION_CODES : (DEFAULT_ROLE_PERMISSIONS[slug] as string[]);
    for (const code of codes) {
      const permId = permIdByCode.get(code);
      if (!permId) continue;
      await client.query(
        `INSERT INTO role_permissions (role_id, permission_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [roleId, permId]
      );
    }
  }
  return roleIdBySlug;
}
