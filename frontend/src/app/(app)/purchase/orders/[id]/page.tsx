"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, PackageCheck } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { Card, StatusBadge, LoadingBlock, Button, Input, Field } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { Td, Th } from "@/components/DataTable";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface POItem { id: string; product_id: string; product_name: string; sku: string; quantity: string; unit_price: string; line_total: string; received_qty: string }
interface PODetail {
  id: string; po_number: string; vendor_name: string; warehouse_name: string; order_date: string; expected_date: string | null;
  subtotal: string; tax_total: string; total: string; status: string; notes: string | null; items: POItem[];
}

const NEXT_STATUS: Record<string, string[]> = { draft: ["sent", "cancelled"], sent: ["cancelled"] };

export default function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<PODetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [grnOpen, setGrnOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get(`/purchase/orders/${id}`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function changeStatus(status: string) {
    try {
      await api.post(`/purchase/orders/${id}/status`, { status });
      push(`Purchase order marked as ${status}`);
      load();
    } catch (err) { push(apiErrorMessage(err), "error"); }
  }

  if (loading || !data) return <LoadingBlock />;
  const canReceive = ["sent", "partially_received"].includes(data.status);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/purchase/orders" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to purchase orders</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono-nums text-xl font-semibold">{data.po_number}</h1>
          <p className="text-sm text-[var(--color-text-muted)]">{data.vendor_name} · {data.warehouse_name} · {formatDate(data.order_date)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={data.status} />
          {(NEXT_STATUS[data.status] || []).map((s) => <Button key={s} size="sm" variant={s === "cancelled" ? "danger" : "secondary"} onClick={() => changeStatus(s)}>Mark {s}</Button>)}
          {canReceive && can("purchase.receipt.create") && <Button size="sm" onClick={() => setGrnOpen(true)}><PackageCheck size={14} /> Record Goods Receipt</Button>}
          {data.status === "received" && can("purchase.invoice.create") && <Link href={`/purchase/invoices/new?purchaseOrderId=${id}`}><Button size="sm">Create Purchase Invoice</Button></Link>}
        </div>
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Product</Th><Th>Ordered</Th><Th>Received</Th><Th>Unit Price</Th><Th>Line Total</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {data.items.map((item) => (
              <tr key={item.id}>
                <Td>{item.product_name}</Td>
                <Td className="font-mono-nums">{formatNumber(item.quantity)}</Td>
                <Td className="font-mono-nums">
                  <span className={Number(item.received_qty) < Number(item.quantity) ? "text-[var(--color-warning)]" : "text-[var(--color-success)]"}>{formatNumber(item.received_qty)}</span>
                </Td>
                <Td className="font-mono-nums">{formatCurrency(item.unit_price)}</Td>
                <Td className="font-mono-nums">{formatCurrency(item.line_total)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto max-w-xs space-y-1 border-t border-[var(--color-border)] px-5 py-4 text-sm">
          <div className="flex justify-between border-t border-[var(--color-border)] pt-1 text-base font-semibold"><span>Total</span><span className="font-mono-nums">{formatCurrency(data.total)}</span></div>
        </div>
      </Card>

      <GoodsReceiptModal open={grnOpen} onClose={() => setGrnOpen(false)} purchaseOrderId={data.id} items={data.items} onSaved={() => { setGrnOpen(false); load(); }} />
    </div>
  );
}

function GoodsReceiptModal({ open, onClose, purchaseOrderId, items, onSaved }: { open: boolean; onClose: () => void; purchaseOrderId: string; items: POItem[]; onSaved: () => void }) {
  const { push } = useToast();
  const pending = items.filter((i) => Number(i.received_qty) < Number(i.quantity));
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const init: Record<string, number> = {};
    pending.forEach((i) => { init[i.id] = Number(i.quantity) - Number(i.received_qty); });
    setQuantities(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const submitItems = pending.filter((i) => quantities[i.id] > 0).map((i) => ({ purchaseOrderItemId: i.id, productId: i.product_id, quantity: quantities[i.id] }));
    if (submitItems.length === 0) { setError("Enter a quantity for at least one item"); return; }
    setSaving(true);
    try {
      await api.post("/purchase/goods-receipts", { purchaseOrderId, items: submitItems });
      push("Goods receipt recorded — stock updated");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Record Goods Receipt">
      <form onSubmit={handleSubmit} className="space-y-4">
        {pending.map((item) => (
          <Field key={item.id} label={`${item.product_name} (ordered ${formatNumber(item.quantity)}, received ${formatNumber(item.received_qty)})`}>
            <Input
              type="number" min={0} max={Number(item.quantity) - Number(item.received_qty)} step="0.001"
              value={quantities[item.id] ?? 0}
              onChange={(e) => setQuantities({ ...quantities, [item.id]: parseFloat(e.target.value) || 0 })}
            />
          </Field>
        ))}
        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Recording..." : "Record Receipt"}</Button>
        </div>
      </form>
    </Modal>
  );
}
