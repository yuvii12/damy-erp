"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, StatusBadge, LoadingBlock, Button, Field, Input, Select } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { Td, Th } from "@/components/DataTable";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface PIDetail {
  id: string; invoice_number: string; vendor_name: string; invoice_date: string; due_date: string;
  subtotal: string; tax_total: string; total: string; amount_paid: string; balance_due: string; status: string;
  items: { id: string; product_name: string; sku: string; quantity: string; unit_price: string; line_total: string }[];
  payments: { id: string; payment_number: string; amount: string; payment_date: string; method: string }[];
}

export default function PurchaseInvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const [data, setData] = useState<PIDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [payOpen, setPayOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get(`/purchase/invoices/${id}`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (loading || !data) return <LoadingBlock />;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/purchase/invoices" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to purchase invoices</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono-nums text-xl font-semibold">{data.invoice_number}</h1>
          <p className="text-sm text-[var(--color-text-muted)]">{data.vendor_name} · {formatDate(data.invoice_date)} · Due {formatDate(data.due_date)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={data.status} />
          {Number(data.balance_due) > 0 && can("purchase.payment.create") && <Button size="sm" onClick={() => setPayOpen(true)}><Plus size={14} /> Pay Vendor</Button>}
        </div>
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Product</Th><Th>Qty</Th><Th>Unit Price</Th><Th>Line Total</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {data.items.map((item) => (
              <tr key={item.id}><Td>{item.product_name}</Td><Td className="font-mono-nums">{item.quantity}</Td><Td className="font-mono-nums">{formatCurrency(item.unit_price)}</Td><Td className="font-mono-nums">{formatCurrency(item.line_total)}</Td></tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto max-w-xs space-y-1 border-t border-[var(--color-border)] px-5 py-4 text-sm">
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Subtotal</span><span className="font-mono-nums">{formatCurrency(data.subtotal)}</span></div>
          <div className="flex justify-between border-t border-[var(--color-border)] pt-1 text-base font-semibold"><span>Total</span><span className="font-mono-nums">{formatCurrency(data.total)}</span></div>
          <div className="flex justify-between text-[var(--color-success)]"><span>Paid</span><span className="font-mono-nums">{formatCurrency(data.amount_paid)}</span></div>
          <div className="flex justify-between font-semibold text-[var(--color-warning)]"><span>Balance Due</span><span className="font-mono-nums">{formatCurrency(data.balance_due)}</span></div>
        </div>
      </Card>

      {data.payments.length > 0 && (
        <Card>
          <div className="border-b border-[var(--color-border)] px-5 py-4"><h3 className="text-sm font-semibold">Payment History</h3></div>
          <table className="w-full">
            <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Payment #</Th><Th>Date</Th><Th>Method</Th><Th>Amount</Th></tr></thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {data.payments.map((p) => <tr key={p.id}><Td className="font-mono-nums">{p.payment_number}</Td><Td>{formatDate(p.payment_date)}</Td><Td className="capitalize">{p.method.replace("_", " ")}</Td><Td className="font-mono-nums text-[var(--color-danger)]">{formatCurrency(p.amount)}</Td></tr>)}
            </tbody>
          </table>
        </Card>
      )}

      <PayVendorModal open={payOpen} onClose={() => setPayOpen(false)} purchaseInvoiceId={data.id} vendorName={data.vendor_name} balanceDue={Number(data.balance_due)} onSaved={() => { setPayOpen(false); load(); }} />
    </div>
  );
}

function PayVendorModal({ open, onClose, purchaseInvoiceId, vendorName, balanceDue, onSaved }: { open: boolean; onClose: () => void; purchaseInvoiceId: string; vendorName: string; balanceDue: number; onSaved: () => void }) {
  const { push } = useToast();
  const [amount, setAmount] = useState(balanceDue);
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setAmount(balanceDue); }, [balanceDue, open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.post("/purchase/payments", { direction: "out", purchaseInvoiceId, amount, method, referenceNumber: reference || undefined });
      push("Vendor payment recorded");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Pay Vendor — ${vendorName}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Amount" hint={`Balance due: ${formatCurrency(balanceDue)}`}>
          <Input type="number" min={0.01} step="0.01" max={balanceDue} required value={amount} onChange={(e) => setAmount(parseFloat(e.target.value) || 0)} />
        </Field>
        <Field label="Payment Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {["cash", "bank_transfer", "card", "upi", "cheque", "other"].map((m) => <option key={m} value={m}>{m.replace("_", " ")}</option>)}
          </Select>
        </Field>
        <Field label="Reference Number (optional)"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Recording..." : "Pay Vendor"}</Button>
        </div>
      </form>
    </Modal>
  );
}
