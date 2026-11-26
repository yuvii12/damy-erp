"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, XCircle, Plus } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, StatusBadge, LoadingBlock, Button, Field, Input, Select } from "@/components/ui";
import { Modal, ConfirmDialog } from "@/components/Modal";
import { Td, Th } from "@/components/DataTable";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface InvoiceDetail {
  id: string; invoice_number: string; customer_name: string; customer_email: string; customer_address: string;
  invoice_date: string; due_date: string; subtotal: string; discount_total: string; tax_total: string; shipping_amount: string;
  total: string; amount_paid: string; balance_due: string; status: string; notes: string | null;
  items: { id: string; product_name: string; sku: string; quantity: string; unit_price: string; discount_percent: string; tax_percent: string; line_total: string }[];
  payments: { id: string; payment_number: string; amount: string; payment_date: string; method: string }[];
}

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get(`/sales/invoices/${id}`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function handleCancel() {
    try {
      await api.post(`/sales/invoices/${id}/cancel`);
      push("Invoice cancelled — stock restored and accounting entry reversed");
      load();
    } catch (err) {
      push(apiErrorMessage(err), "error");
    }
  }

  if (loading || !data) return <LoadingBlock />;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/sales/invoices" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to invoices</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono-nums text-xl font-semibold">{data.invoice_number}</h1>
          <p className="text-sm text-[var(--color-text-muted)]">{data.customer_name} · Issued {formatDate(data.invoice_date)} · Due {formatDate(data.due_date)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={data.status} />
          {Number(data.balance_due) > 0 && data.status !== "cancelled" && can("sales.payment.create") && (
            <Button size="sm" onClick={() => setPayOpen(true)}><Plus size={14} /> Record Payment</Button>
          )}
          {data.status !== "cancelled" && Number(data.amount_paid) === 0 && can("sales.invoice.delete") && (
            <Button size="sm" variant="danger" onClick={() => setCancelOpen(true)}><XCircle size={14} /> Cancel Invoice</Button>
          )}
        </div>
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Product</Th><Th>Qty</Th><Th>Unit Price</Th><Th>Disc %</Th><Th>Tax %</Th><Th>Line Total</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {data.items.map((item) => (
              <tr key={item.id}>
                <Td><div className="font-medium">{item.product_name}</div><div className="font-mono-nums text-xs text-[var(--color-text-faint)]">{item.sku}</div></Td>
                <Td className="font-mono-nums">{item.quantity}</Td><Td className="font-mono-nums">{formatCurrency(item.unit_price)}</Td>
                <Td className="font-mono-nums">{item.discount_percent}%</Td><Td className="font-mono-nums">{item.tax_percent}%</Td>
                <Td className="font-mono-nums">{formatCurrency(item.line_total)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto max-w-xs space-y-1 border-t border-[var(--color-border)] px-5 py-4 text-sm">
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Subtotal</span><span className="font-mono-nums">{formatCurrency(data.subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Discount</span><span className="font-mono-nums">- {formatCurrency(data.discount_total)}</span></div>
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Tax</span><span className="font-mono-nums">{formatCurrency(data.tax_total)}</span></div>
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Shipping</span><span className="font-mono-nums">{formatCurrency(data.shipping_amount)}</span></div>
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
              {data.payments.map((p) => (
                <tr key={p.id}><Td className="font-mono-nums">{p.payment_number}</Td><Td>{formatDate(p.payment_date)}</Td><Td className="capitalize">{p.method.replace("_", " ")}</Td><Td className="font-mono-nums text-[var(--color-success)]">{formatCurrency(p.amount)}</Td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <RecordPaymentModal open={payOpen} onClose={() => setPayOpen(false)} invoiceId={data.id} customerName={data.customer_name} balanceDue={Number(data.balance_due)} onSaved={() => { setPayOpen(false); load(); }} />
      <ConfirmDialog open={cancelOpen} onClose={() => setCancelOpen(false)} onConfirm={handleCancel} title="Cancel invoice" description="This reverses the accounting entry and restores the stock. This cannot be undone." confirmLabel="Cancel Invoice" danger />
    </div>
  );
}

function RecordPaymentModal({ open, onClose, invoiceId, customerName, balanceDue, onSaved }: { open: boolean; onClose: () => void; invoiceId: string; customerName: string; balanceDue: number; onSaved: () => void }) {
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
      await api.post("/sales/payments", { direction: "in", invoiceId, amount, method, referenceNumber: reference || undefined });
      push("Payment recorded");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Record Payment — ${customerName}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Amount" hint={`Balance due: ${formatCurrency(balanceDue)}`}>
          <Input type="number" min={0.01} step="0.01" max={balanceDue} required value={amount} onChange={(e) => setAmount(parseFloat(e.target.value) || 0)} />
        </Field>
        <Field label="Payment Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {["cash", "bank_transfer", "card", "upi", "cheque", "other"].map((m) => <option key={m} value={m}>{m.replace("_", " ")}</option>)}
          </Select>
        </Field>
        <Field label="Reference Number (optional)"><Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Transaction ID, cheque no., etc." /></Field>
        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Recording..." : "Record Payment"}</Button>
        </div>
      </form>
    </Modal>
  );
}
