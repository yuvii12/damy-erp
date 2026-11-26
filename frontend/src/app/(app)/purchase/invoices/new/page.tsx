"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { useLookups } from "@/lib/useLookups";
import { useToast } from "@/lib/toast";
import { Button, Card, Field, Textarea, Input } from "@/components/ui";
import { LineItemBuilder, LineItem } from "@/components/LineItemBuilder";
import { VendorPicker } from "@/components/CustomerPicker";

export default function NewPurchaseInvoicePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const purchaseOrderId = searchParams.get("purchaseOrderId") || undefined;
  const { push } = useToast();
  const { taxRates } = useLookups();
  const [vendorId, setVendorId] = useState("");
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
      const res = await api.post("/purchase/invoices", {
        vendorId, purchaseOrderId, notes,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice, discountPercent: i.discountPercent, taxRateId: i.taxRateId })),
      });
      push("Purchase invoice recorded — accounting entry posted");
      router.push(`/purchase/invoices/${res.data.data.id}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/purchase/invoices" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to purchase invoices</Link>
      <h1 className="text-xl font-semibold">New Purchase Invoice</h1>
      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <VendorPicker value={vendorId} onChange={setVendorId} />
          <Field label="Line Items"><LineItemBuilder items={items} onChange={setItems} taxRates={taxRates} preferCost /></Field>
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" disabled={saving || !vendorId}>{saving ? "Recording..." : "Record Purchase Invoice"}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
