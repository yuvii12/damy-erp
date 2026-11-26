"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { useLookups } from "@/lib/useLookups";
import { useToast } from "@/lib/toast";
import { Button, Card, Field, Select, Textarea, Input } from "@/components/ui";
import { LineItemBuilder, LineItem } from "@/components/LineItemBuilder";

interface CustomerOption { id: string; name: string; company_name: string | null }

export default function NewInvoicePage() {
  const router = useRouter();
  const { push } = useToast();
  const { taxRates, warehouses } = useLookups();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [items, setItems] = useState<LineItem[]>([]);
  const [shippingAmount, setShippingAmount] = useState(0);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function searchCustomers(q: string) {
    const res = await api.get("/customers", { params: { search: q, pageSize: 10 } });
    setCustomers(res.data.data);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (items.length === 0) { setError("Add at least one product line item"); return; }
    setSaving(true);
    try {
      const res = await api.post("/sales/invoices", {
        customerId, warehouseId, shippingAmount, notes,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice, discountPercent: i.discountPercent, taxRateId: i.taxRateId })),
      });
      push("Invoice created — stock deducted and accounting entries posted");
      router.push(`/sales/invoices/${res.data.data.id}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/sales/invoices" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to invoices</Link>
      <h1 className="text-xl font-semibold">New Invoice</h1>

      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Customer">
              <Input list="customer-options" placeholder="Type to search customers..." onChange={(e) => {
                const match = customers.find((c) => `${c.name} (${c.id.slice(0, 8)})` === e.target.value);
                if (match) setCustomerId(match.id); else searchCustomers(e.target.value);
              }} />
              <datalist id="customer-options">
                {customers.map((c) => <option key={c.id} value={`${c.name} (${c.id.slice(0, 8)})`} />)}
              </datalist>
              {customerId && <p className="mt-1 text-xs text-[var(--color-success)]">Selected: {customers.find((c) => c.id === customerId)?.name}</p>}
            </Field>
            <Field label="Warehouse (for stock deduction)">
              <Select required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                <option value="">Select warehouse</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </Field>
          </div>

          <Field label="Line Items">
            <LineItemBuilder items={items} onChange={setItems} taxRates={taxRates} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Shipping Amount"><Input type="number" min={0} step="0.01" value={shippingAmount} onChange={(e) => setShippingAmount(parseFloat(e.target.value) || 0)} /></Field>
          </div>
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>

          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" disabled={saving || !customerId}>{saving ? "Creating..." : "Create Invoice"}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
