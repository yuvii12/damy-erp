"use client";
import { useEffect, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { useToast } from "@/lib/toast";
import { useLookups } from "@/lib/useLookups";
import { Modal } from "@/components/Modal";
import { Button, Field, Input, Select } from "@/components/ui";

export interface Product {
  id: string; sku: string; name: string; description: string | null; category_id: string | null; brand_id: string | null;
  unit_id: string; tax_rate_id: string | null; cost_price: string; selling_price: string; min_stock_level: string;
  barcode: string | null; track_inventory: boolean; allow_negative_stock: boolean; status: string;
}

const emptyForm = { sku: "", name: "", description: "", categoryId: "", brandId: "", unitId: "", taxRateId: "", costPrice: 0, sellingPrice: 0, minStockLevel: 0, barcode: "", trackInventory: true, allowNegativeStock: false, status: "active" };

export function ProductFormModal({ open, onClose, product, onSaved }: { open: boolean; onClose: () => void; product: Product | null; onSaved: () => void }) {
  const { push } = useToast();
  const { categories, brands, units, taxRates } = useLookups();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setForm({
        sku: product.sku, name: product.name, description: product.description || "", categoryId: product.category_id || "",
        brandId: product.brand_id || "", unitId: product.unit_id, taxRateId: product.tax_rate_id || "",
        costPrice: Number(product.cost_price), sellingPrice: Number(product.selling_price), minStockLevel: Number(product.min_stock_level),
        barcode: product.barcode || "", trackInventory: product.track_inventory, allowNegativeStock: product.allow_negative_stock, status: product.status,
      });
    } else setForm(emptyForm);
    setError(null);
  }, [product, open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form, categoryId: form.categoryId || null, brandId: form.brandId || null, taxRateId: form.taxRateId || null };
      if (product) await api.put(`/products/${product.id}`, payload);
      else await api.post("/products", payload);
      push(product ? "Product updated" : "Product created");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={product ? "Edit Product" : "New Product"}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU"><Input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></Field>
          <Field label="Barcode"><Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} /></Field>
        </div>
        <Field label="Product Name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Brand">
            <Select value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })}>
              <option value="">None</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Unit of Measure">
            <Select required value={form.unitId} onChange={(e) => setForm({ ...form, unitId: e.target.value })}>
              <option value="">Select unit</option>{units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.short_code})</option>)}
            </Select>
          </Field>
          <Field label="Tax Rate">
            <Select value={form.taxRateId} onChange={(e) => setForm({ ...form, taxRateId: e.target.value })}>
              <option value="">No tax</option>{taxRates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Cost Price"><Input type="number" min={0} step="0.01" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: parseFloat(e.target.value) || 0 })} /></Field>
          <Field label="Selling Price"><Input type="number" min={0} step="0.01" required value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: parseFloat(e.target.value) || 0 })} /></Field>
          <Field label="Min Stock Level"><Input type="number" min={0} value={form.minStockLevel} onChange={(e) => setForm({ ...form, minStockLevel: parseFloat(e.target.value) || 0 })} /></Field>
        </div>
        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.trackInventory} onChange={(e) => setForm({ ...form, trackInventory: e.target.checked })} /> Track inventory</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowNegativeStock} onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.checked })} /> Allow negative stock</label>
        </div>
        <Field label="Status">
          <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="active">Active</option><option value="inactive">Inactive</option>
          </Select>
        </Field>
        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : product ? "Save changes" : "Create product"}</Button>
        </div>
      </form>
    </Modal>
  );
}
