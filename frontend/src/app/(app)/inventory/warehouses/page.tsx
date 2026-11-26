"use client";
import { useEffect, useState, useCallback } from "react";
import { Plus } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { Button, Card, Field, Input, LoadingBlock } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface Warehouse { id: string; name: string; code: string; address: string | null; total_units_in_stock: string }

export default function WarehousesPage() {
  const { can } = useAuth();
  const { push } = useToast();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ name: "", code: "", address: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get("/warehouses");
    setWarehouses(res.data.data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post("/warehouses", form);
      push("Warehouse created");
      setFormOpen(false);
      setForm({ name: "", code: "", address: "" });
      load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Warehouses</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Manage your storage locations and view stock distribution.</p>
        </div>
        {can("inventory.warehouse.manage") && <Button onClick={() => setFormOpen(true)}><Plus size={15} /> New Warehouse</Button>}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {warehouses.map((w) => (
          <Card key={w.id} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold">{w.name}</h3>
                <p className="font-mono-nums text-xs text-[var(--color-text-faint)]">{w.code}</p>
              </div>
            </div>
            {w.address && <p className="mt-2 text-sm text-[var(--color-text-muted)]">{w.address}</p>}
            <div className="mt-4 border-t border-[var(--color-border)] pt-3">
              <p className="text-xs uppercase text-[var(--color-text-faint)]">Total units in stock</p>
              <p className="font-mono-nums text-lg font-semibold">{formatNumber(w.total_units_in_stock)}</p>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="New Warehouse">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Warehouse Name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Code" hint="A short unique code, e.g. WH-MUM"><Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
          <Field label="Address"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Create warehouse"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
