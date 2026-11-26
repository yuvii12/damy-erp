"use client";
import { useEffect, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { useToast } from "@/lib/toast";
import { Modal } from "@/components/Modal";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

export interface Vendor {
  id: string; company_name: string; contact_person: string | null; email: string | null; phone: string | null;
  address: string | null; tax_id: string | null; payment_terms_days: number; bank_name: string | null;
  bank_account_no: string | null; bank_ifsc: string | null; status: string; notes: string | null;
}

const emptyForm = { companyName: "", contactPerson: "", email: "", phone: "", address: "", taxId: "", paymentTermsDays: 30, bankName: "", bankAccountNo: "", bankIfsc: "", status: "active", notes: "" };

export function VendorFormModal({ open, onClose, vendor, onSaved }: { open: boolean; onClose: () => void; vendor: Vendor | null; onSaved: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (vendor) {
      setForm({
        companyName: vendor.company_name, contactPerson: vendor.contact_person || "", email: vendor.email || "",
        phone: vendor.phone || "", address: vendor.address || "", taxId: vendor.tax_id || "", paymentTermsDays: vendor.payment_terms_days,
        bankName: vendor.bank_name || "", bankAccountNo: vendor.bank_account_no || "", bankIfsc: vendor.bank_ifsc || "",
        status: vendor.status, notes: vendor.notes || "",
      });
    } else setForm(emptyForm);
    setError(null);
  }, [vendor, open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (vendor) await api.put(`/vendors/${vendor.id}`, form);
      else await api.post("/vendors", form);
      push(vendor ? "Vendor updated" : "Vendor created");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={vendor ? "Edit Vendor" : "New Vendor"}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Company Name"><Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
          <Field label="Contact Person"><Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        </div>
        <Field label="Address"><Textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tax ID"><Input value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} /></Field>
          <Field label="Payment Terms (days)"><Input type="number" min={0} value={form.paymentTermsDays} onChange={(e) => setForm({ ...form, paymentTermsDays: parseInt(e.target.value) || 0 })} /></Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Bank Name"><Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></Field>
          <Field label="Account No."><Input value={form.bankAccountNo} onChange={(e) => setForm({ ...form, bankAccountNo: e.target.value })} /></Field>
          <Field label="IFSC"><Input value={form.bankIfsc} onChange={(e) => setForm({ ...form, bankIfsc: e.target.value })} /></Field>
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
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : vendor ? "Save changes" : "Create vendor"}</Button>
        </div>
      </form>
    </Modal>
  );
}
