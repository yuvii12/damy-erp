"use client";
import { useEffect, useState, useCallback } from "react";
import { Plus } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { Button, Card, Field, Input, Select, StatusBadge, LoadingBlock } from "@/components/ui";
import { Modal, ConfirmDialog } from "@/components/Modal";
import { Td, Th } from "@/components/DataTable";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface User { id: string; full_name: string; email: string; phone: string | null; status: string; role_name: string; role_slug: string; last_login_at: string | null }
interface Role { id: string; name: string; slug: string }

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const { push } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<User | null>(null);

  const load = useCallback(async () => {
    const [u, r] = await Promise.all([api.get("/users"), api.get("/roles")]);
    setUsers(u.data.data); setRoles(r.data.data);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function handleDeactivate() {
    if (!deactivateTarget) return;
    try {
      await api.delete(`/users/${deactivateTarget.id}`);
      push("User deactivated");
      load();
    } catch (err) { push(apiErrorMessage(err), "error"); }
  }

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Users</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Manage who has access to your organization and what role they hold.</p>
        </div>
        <Button onClick={() => setFormOpen(true)}><Plus size={15} /> Invite User</Button>
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Status</Th><Th>Last Login</Th><Th></Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td className="font-medium">{u.full_name}</Td><Td>{u.email}</Td><Td className="capitalize">{u.role_name}</Td>
                <Td><StatusBadge status={u.status} /></Td><Td className="text-xs">{u.last_login_at ? formatDateTime(u.last_login_at) : "Never"}</Td>
                <Td>{u.id !== currentUser?.id && u.status === "active" && <button onClick={() => setDeactivateTarget(u)} className="text-xs text-[var(--color-danger)] hover:underline">Deactivate</button>}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <NewUserModal open={formOpen} onClose={() => setFormOpen(false)} roles={roles} onSaved={() => { setFormOpen(false); load(); }} />
      <ConfirmDialog open={!!deactivateTarget} onClose={() => setDeactivateTarget(null)} onConfirm={handleDeactivate} title="Deactivate user" description={`Deactivate ${deactivateTarget?.full_name}? They will no longer be able to log in.`} confirmLabel="Deactivate" danger />
    </div>
  );
}

function NewUserModal({ open, onClose, roles, onSaved }: { open: boolean; onClose: () => void; roles: Role[]; onSaved: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState({ fullName: "", email: "", password: "", roleId: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setSaving(true);
    try {
      await api.post("/users", form);
      push("User created");
      setForm({ fullName: "", email: "", password: "", roleId: "" });
      onSaved();
    } catch (err) { setError(apiErrorMessage(err)); } finally { setSaving(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Invite User">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Full Name"><Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Temporary Password" hint="At least 8 characters"><Input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <Field label="Role">
          <Select required value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
            <option value="">Select role</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Creating..." : "Create User"}</Button>
        </div>
      </form>
    </Modal>
  );
}
