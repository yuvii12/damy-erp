"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { titleCase } from "@/lib/format";
import { Card, Badge, LoadingBlock } from "@/components/ui";

interface Role { id: string; name: string; slug: string; description: string; permission_count: string; user_count: string; is_system: boolean }
interface Permission { code: string; module: string; description: string; granted: boolean }

export default function RolesPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [selected, setSelected] = useState<Role | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/roles").then((res) => { setRoles(res.data.data); setLoading(false); });
  }, []);

  async function selectRole(role: Role) {
    setSelected(role);
    const res = await api.get(`/roles/${role.id}/permissions`);
    setPermissions(res.data.data);
  }

  if (loading) return <LoadingBlock />;

  const grouped = permissions.reduce<Record<string, Permission[]>>((acc, p) => {
    (acc[p.module] ||= []).push(p);
    return acc;
  }, {});

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Roles & Permissions</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Every role's action-based permission set. Select a role to inspect what it can access.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-1">
          {roles.map((r) => (
            <button key={r.id} onClick={() => selectRole(r)} className={`block w-full rounded-lg border p-3 text-left transition-colors ${selected?.id === r.id ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]" : "border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-alt)]"}`}>
              <div className="flex items-center justify-between">
                <span className="font-medium">{r.name}</span>
                {r.is_system && <Badge color="gray">System</Badge>}
              </div>
              <p className="mt-1 text-xs text-[var(--color-text-faint)]">{r.permission_count} permissions · {r.user_count} users</p>
            </button>
          ))}
        </div>

        <Card className="lg:col-span-2">
          {!selected ? (
            <p className="p-8 text-center text-sm text-[var(--color-text-faint)]">Select a role to view its permissions</p>
          ) : (
            <div className="p-5">
              <h3 className="font-semibold">{selected.name}</h3>
              <div className="mt-4 space-y-4">
                {Object.entries(grouped).map(([module, perms]) => (
                  <div key={module}>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-faint)]">{titleCase(module)}</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {perms.map((p) => (
                        <div key={p.code} className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs ${p.granted ? "bg-[var(--color-success-soft)] text-[var(--color-success)]" : "bg-[var(--color-surface-alt)] text-[var(--color-text-faint)]"}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${p.granted ? "bg-[var(--color-success)]" : "bg-[var(--color-text-faint)]"}`} />
                          {p.description}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
