"use client";
import { useEffect, useState, useCallback } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { LoadingBlock } from "@/components/ui";

interface OrgSettings {
  name: string; address: string | null; phone: string | null; email: string | null; website: string | null; tax_number: string | null;
  currency: string; timezone: string; invoice_prefix: string; purchase_prefix: string; sales_order_prefix: string; quotation_prefix: string; payment_prefix: string; expense_prefix: string;
}

export default function OrganizationSettingsPage() {
  const { push } = useToast();
  const [form, setForm] = useState<OrgSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api.get("/organization");
    setForm(res.data.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true); setError(null);
    try {
      await api.put("/organization", form);
      push("Organization settings updated");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (!form) return <LoadingBlock />;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Organization Settings</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Company profile, tax details, and document numbering prefixes.</p>
      </div>

      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Company Name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Tax Number (GST/VAT)"><Input value={form.tax_number || ""} onChange={(e) => setForm({ ...form, tax_number: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Email"><Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Phone"><Input value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          </div>
          <Field label="Address"><Input value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <Field label="Website"><Input value={form.website || ""} onChange={(e) => setForm({ ...form, website: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Currency">
              <Select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                {["INR", "USD", "EUR", "GBP", "AED"].map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Timezone"><Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} /></Field>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-faint)]">Document Numbering Prefixes</p>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Invoice"><Input value={form.invoice_prefix} onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })} /></Field>
              <Field label="Sales Order"><Input value={form.sales_order_prefix} onChange={(e) => setForm({ ...form, sales_order_prefix: e.target.value })} /></Field>
              <Field label="Quotation"><Input value={form.quotation_prefix} onChange={(e) => setForm({ ...form, quotation_prefix: e.target.value })} /></Field>
              <Field label="Purchase Order"><Input value={form.purchase_prefix} onChange={(e) => setForm({ ...form, purchase_prefix: e.target.value })} /></Field>
              <Field label="Payment"><Input value={form.payment_prefix} onChange={(e) => setForm({ ...form, payment_prefix: e.target.value })} /></Field>
              <Field label="Expense"><Input value={form.expense_prefix} onChange={(e) => setForm({ ...form, expense_prefix: e.target.value })} /></Field>
            </div>
          </div>

          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Settings"}</Button></div>
        </form>
      </Card>
    </div>
  );
}
