"use client";
import { useEffect, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { useToast } from "@/lib/toast";
import { Modal } from "@/components/Modal";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

export interface Customer {
  id: string; name: string; company_name: string | null; contact_person: string | null; email: string | null;
  phone: string | null; address: string | null; tax_id: string | null; credit_limit: string; payment_terms_days: number;
  status: string; notes: string | null;
}

const emptyForm = { name: "", companyName: "", contactPerson: "", email: "", phone: "", address: "", taxId: "", creditLimit: 0, paymentTermsDays: 30, status: "active", notes: "" };

export function CustomerFormModal({ open, onClose, customer, onSaved }: { open: boolean; onClose: () => void; customer: Customer | null; onSaved: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (customer) {
      setForm({
        name: customer.name, companyName: customer.company_name || "", contactPerson: customer.contact_person || "",
        email: customer.email || "", phone: customer.phone || "", address: customer.address || "", taxId: customer.tax_id || "",
        creditLimit: Number(customer.credit_limit), paymentTermsDays: customer.payment_terms_days, status: customer.status, notes: customer.notes || "",
      });
    } else {
      setForm(emptyForm);
    }
    setError(null);
  }, [customer, open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (customer) await api.put(`/customers/${customer.id}`, form);
      else await api.post("/customers", form);
      push(customer ? "Customer updated" : "Customer created");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={customer ? "Edit Customer" : "New Customer"}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Customer / Company Name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Contact Person"><Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        </div>
        <Field label="Address"><Textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Tax ID"><Input value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} /></Field>
          <Field label="Credit Limit"><Input type="number" min={0} step="0.01" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: parseFloat(e.target.value) || 0 })} /></Field>
          <Field label="Payment Terms (days)"><Input type="number" min={0} value={form.paymentTermsDays} onChange={(e) => setForm({ ...form, paymentTermsDays: parseInt(e.target.value) || 0 })} /></Field>
        </div>
        <Field label="Status">
          <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="active">Active</option><option value="inactive">Inactive</option>
          </Select>
        </Field>
        <Field label="Notes"><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : customer ? "Save changes" : "Create customer"}</Button>
        </div>
      </form>
    </Modal>
  );
}
