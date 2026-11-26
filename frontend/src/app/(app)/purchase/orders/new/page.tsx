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
import { VendorPicker } from "@/components/CustomerPicker";

export default function NewPurchaseOrderPage() {
  const router = useRouter();
  const { push } = useToast();
  const { taxRates, warehouses } = useLookups();
  const [vendorId, setVendorId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [paymentTermsDays, setPaymentTermsDays] = useState(45);
  const [items, setItems] = useState<LineItem[]>([]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (items.length === 0) { setError("Add at least one line item"); return; }
    setSaving(true);
    try {
      const res = await api.post("/purchase/orders", {
        vendorId, warehouseId, expectedDate: expectedDate || undefined, paymentTermsDays, notes,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice, discountPercent: i.discountPercent, taxRateId: i.taxRateId })),
      });
      push("Purchase order created");
      router.push(`/purchase/orders/${res.data.data.id}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/purchase/orders" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to purchase orders</Link>
      <h1 className="text-xl font-semibold">New Purchase Order</h1>
      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <VendorPicker value={vendorId} onChange={setVendorId} />
            <Field label="Receiving Warehouse">
              <Select required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                <option value="">Select warehouse</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Expected Delivery Date"><Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} /></Field>
            <Field label="Payment Terms (days)"><Input type="number" min={0} value={paymentTermsDays} onChange={(e) => setPaymentTermsDays(parseInt(e.target.value) || 0)} /></Field>
          </div>
          <Field label="Line Items"><LineItemBuilder items={items} onChange={setItems} taxRates={taxRates} preferCost /></Field>
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" disabled={saving || !vendorId}>{saving ? "Creating..." : "Create Purchase Order"}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
