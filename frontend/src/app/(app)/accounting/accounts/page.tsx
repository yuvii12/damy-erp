"use client";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { Button, Card, Field, Input, Select, Badge, LoadingBlock } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { Td, Th } from "@/components/DataTable";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface Account { id: string; code: string; name: string; account_type: string; is_system: boolean }
const TYPE_COLOR: Record<string, "info" | "danger" | "accent" | "success" | "warning"> = { asset: "info", liability: "danger", equity: "accent", revenue: "success", expense: "warning" };

export default function ChartOfAccountsPage() {
  const { can } = useAuth();
  const { push } = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", accountType: "asset" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get("/accounting/accounts");
    setAccounts(res.data.data);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setSaving(true);
    try {
      await api.post("/accounting/accounts", form);
      push("Account created");
      setFormOpen(false); setForm({ code: "", name: "", accountType: "asset" });
      load();
    } catch (err) { setError(apiErrorMessage(err)); } finally { setSaving(false); }
  }

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Chart of Accounts</h1>
          <p className="text-sm text-[var(--color-text-muted)]">The full ledger structure — system accounts power automated postings; add custom accounts as needed.</p>
        </div>
        {can("accounting.account.manage") && <Button onClick={() => setFormOpen(true)}><Plus size={15} /> New Account</Button>}
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Code</Th><Th>Name</Th><Th>Type</Th><Th>Source</Th><Th></Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {accounts.map((a) => (
              <tr key={a.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td className="font-mono-nums">{a.code}</Td><Td>{a.name}</Td>
                <Td><Badge color={TYPE_COLOR[a.account_type]}>{a.account_type}</Badge></Td>
                <Td>{a.is_system ? <Badge color="gray">System</Badge> : <Badge color="accent">Custom</Badge>}</Td>
                <Td><Link href={`/accounting/ledger?accountId=${a.id}`} className="text-xs text-[var(--color-accent)] hover:underline">View ledger</Link></Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="New Account">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Account Code"><Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g. 5300" /></Field>
          <Field label="Account Name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Account Type">
            <Select value={form.accountType} onChange={(e) => setForm({ ...form, accountType: e.target.value })}>
              {["asset", "liability", "equity", "revenue", "expense"].map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Create Account"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
