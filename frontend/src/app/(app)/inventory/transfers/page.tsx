"use client";
import { useEffect, useState, useCallback } from "react";
import { Plus, Trash2, Check, X } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { useLookups, useProductSearch } from "@/lib/useLookups";
import { formatDateTime, formatNumber } from "@/lib/format";
import { Button, Card, Field, Select, StatusBadge, LoadingBlock, Input } from "@/components/ui";
import { Modal, ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface TransferItem { productId: string; productName: string; quantity: number }
interface Transfer {
  id: string; transfer_number: string; from_warehouse_name: string; to_warehouse_name: string; status: string;
  notes: string | null; created_at: string; items: { productId: string; productName: string; quantity: string }[];
}

export default function StockTransfersPage() {
  const { can } = useAuth();
  const { push } = useToast();
  const { warehouses } = useLookups();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ id: string; action: "approve" | "reject" } | null>(null);

  const load = useCallback(async () => {
    const res = await api.get("/inventory/transfers");
    setTransfers(res.data.data);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function handleAction() {
    if (!confirmAction) return;
    try {
      await api.post(`/inventory/transfers/${confirmAction.id}/${confirmAction.action}`);
      push(`Transfer ${confirmAction.action === "approve" ? "approved and stock moved" : "rejected"}`);
      load();
    } catch (err) {
      push(apiErrorMessage(err), "error");
    }
  }

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Stock Transfers</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Move inventory between warehouses with an approval step.</p>
        </div>
        {can("inventory.transfer.create") && <Button onClick={() => setFormOpen(true)}><Plus size={15} /> New Transfer</Button>}
      </div>

      <div className="space-y-3">
        {transfers.map((t) => (
          <Card key={t.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-nums font-medium">{t.transfer_number}</span>
                  <StatusBadge status={t.status} />
                </div>
                <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t.from_warehouse_name} → {t.to_warehouse_name}</p>
                <p className="text-xs text-[var(--color-text-faint)]">{formatDateTime(t.created_at)}</p>
              </div>
              {t.status === "pending" && can("inventory.transfer.approve") && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setConfirmAction({ id: t.id, action: "approve" })}><Check size={14} /> Approve</Button>
                  <Button size="sm" variant="danger" onClick={() => setConfirmAction({ id: t.id, action: "reject" })}><X size={14} /> Reject</Button>
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {t.items.map((i) => (
                <span key={i.productId} className="rounded-md bg-[var(--color-surface-alt)] px-2 py-1 text-xs">{i.productName} × {formatNumber(i.quantity)}</span>
              ))}
            </div>
          </Card>
        ))}
        {transfers.length === 0 && <p className="py-16 text-center text-sm text-[var(--color-text-faint)]">No stock transfers yet</p>}
      </div>

      <TransferFormModal open={formOpen} onClose={() => setFormOpen(false)} warehouses={warehouses} onSaved={() => { setFormOpen(false); load(); }} />
      <ConfirmDialog
        open={!!confirmAction} onClose={() => setConfirmAction(null)} onConfirm={handleAction}
        title={confirmAction?.action === "approve" ? "Approve transfer" : "Reject transfer"}
        description={confirmAction?.action === "approve" ? "This will move stock out of the source warehouse and into the destination warehouse immediately." : "This transfer request will be marked as rejected."}
        confirmLabel={confirmAction?.action === "approve" ? "Approve" : "Reject"}
        danger={confirmAction?.action === "reject"}
      />
    </div>
  );
}

function TransferFormModal({ open, onClose, warehouses, onSaved }: { open: boolean; onClose: () => void; warehouses: { id: string; name: string }[]; onSaved: () => void }) {
  const { push } = useToast();
  const { query, setQuery, results } = useProductSearch();
  const [fromWarehouseId, setFromWarehouseId] = useState("");
  const [toWarehouseId, setToWarehouseId] = useState("");
  const [items, setItems] = useState<TransferItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function addItem(productId: string, productName: string) {
    if (items.some((i) => i.productId === productId)) return;
    setItems([...items, { productId, productName, quantity: 1 }]);
    setQuery("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (items.length === 0) { setError("Add at least one product"); return; }
    setSaving(true);
    try {
      await api.post("/inventory/transfers", { fromWarehouseId, toWarehouseId, items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })) });
      push("Transfer request created");
      setItems([]); setFromWarehouseId(""); setToWarehouseId("");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Stock Transfer" width="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="From Warehouse">
            <Select required value={fromWarehouseId} onChange={(e) => setFromWarehouseId(e.target.value)}>
              <option value="">Select</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </Select>
          </Field>
          <Field label="To Warehouse">
            <Select required value={toWarehouseId} onChange={(e) => setToWarehouseId(e.target.value)}>
              <option value="">Select</option>{warehouses.filter((w) => w.id !== fromWarehouseId).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </Select>
          </Field>
        </div>

        <Field label="Add Product">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search product by name or SKU..." />
          {query.length >= 1 && results.length > 0 && (
            <div className="mt-1 max-h-40 overflow-y-auto rounded-md border border-[var(--color-border)]">
              {results.map((p) => (
                <button type="button" key={p.id} onClick={() => addItem(p.id, p.name)} className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-alt)]">
                  {p.name} <span className="font-mono-nums text-xs text-[var(--color-text-faint)]">{p.sku}</span>
                </button>
              ))}
            </div>
          )}
        </Field>

        {items.length > 0 && (
          <div className="space-y-2 rounded-md border border-[var(--color-border)] p-3">
            {items.map((item, idx) => (
              <div key={item.productId} className="flex items-center gap-2">
                <span className="flex-1 text-sm">{item.productName}</span>
                <Input type="number" min={1} className="w-24" value={item.quantity} onChange={(e) => {
                  const next = [...items]; next[idx].quantity = parseFloat(e.target.value) || 1; setItems(next);
                }} />
                <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-[var(--color-danger)]"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        )}

        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Submitting..." : "Request transfer"}</Button>
        </div>
      </form>
    </Modal>
  );
}
