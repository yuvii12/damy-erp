"use client";
import { useState, useMemo } from "react";
import { Trash2 } from "lucide-react";
import { useProductSearch, ProductOption } from "@/lib/useLookups";
import { formatCurrency } from "@/lib/format";
import { Input } from "@/components/ui";

export interface LineItem {
  productId: string; productName: string; sku: string; quantity: number; unitPrice: number;
  discountPercent: number; taxRateId: string | null; taxPercent: number;
}

export function computeTotals(items: LineItem[], shippingAmount = 0) {
  let subtotal = 0, discountTotal = 0, taxTotal = 0;
  const rows = items.map((item) => {
    const lineSubtotal = item.quantity * item.unitPrice;
    const lineDiscount = lineSubtotal * (item.discountPercent / 100);
    const lineTaxable = lineSubtotal - lineDiscount;
    const lineTax = lineTaxable * (item.taxPercent / 100);
    const lineTotal = lineTaxable + lineTax;
    subtotal += lineSubtotal; discountTotal += lineDiscount; taxTotal += lineTax;
    return { ...item, lineTotal };
  });
  const total = subtotal - discountTotal + taxTotal + shippingAmount;
  return { rows, subtotal, discountTotal, taxTotal, total };
}

export function LineItemBuilder({ items, onChange, taxRates, preferCost = false }: { items: LineItem[]; onChange: (items: LineItem[]) => void; taxRates: { id: string; name: string; rate_percent: string }[]; preferCost?: boolean }) {
  const { query, setQuery, results } = useProductSearch();

  function addProduct(p: ProductOption) {
    if (items.some((i) => i.productId === p.id)) return;
    const price = preferCost ? Number(p.cost_price || p.selling_price) : Number(p.selling_price || p.cost_price);
    onChange([...items, {
      productId: p.id, productName: p.name, sku: p.sku, quantity: 1, unitPrice: price,
      discountPercent: 0, taxRateId: p.tax_rate_id, taxPercent: p.tax_rate_id ? Number(taxRates.find((t) => t.id === p.tax_rate_id)?.rate_percent || 0) : 0,
    }]);
    setQuery("");
  }

  function updateItem(idx: number, patch: Partial<LineItem>) {
    const next = [...items];
    next[idx] = { ...next[idx], ...patch };
    if (patch.taxRateId !== undefined) {
      const rate = taxRates.find((t) => t.id === patch.taxRateId);
      next[idx].taxPercent = rate ? Number(rate.rate_percent) : 0;
    }
    onChange(next);
  }

  const { rows, subtotal, discountTotal, taxTotal, total } = useMemo(() => computeTotals(items), [items]);

  return (
    <div>
      <div className="relative">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products by name or SKU to add..." />
        {query.length >= 1 && results.length > 0 && (
          <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg">
            {results.map((p) => (
              <button type="button" key={p.id} onClick={() => addProduct(p)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-alt)]">
                <span>{p.name} <span className="font-mono-nums text-xs text-[var(--color-text-faint)]">{p.sku}</span></span>
                <span className="font-mono-nums text-xs">{formatCurrency(p.selling_price)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-md border border-[var(--color-border)]">
          <table className="w-full text-sm">
            <thead className="bg-[var(--color-surface-alt)] text-xs uppercase text-[var(--color-text-faint)]">
              <tr><th className="px-3 py-2 text-left">Product</th><th className="px-3 py-2 w-24">Qty</th><th className="px-3 py-2 w-28">Unit Price</th><th className="px-3 py-2 w-20">Disc %</th><th className="px-3 py-2 w-32">Tax</th><th className="px-3 py-2 w-28 text-right">Line Total</th><th className="w-8"></th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {rows.map((row, idx) => (
                <tr key={row.productId}>
                  <td className="px-3 py-2"><div className="font-medium">{row.productName}</div><div className="font-mono-nums text-xs text-[var(--color-text-faint)]">{row.sku}</div></td>
                  <td className="px-3 py-2"><Input type="number" min={0.001} step="0.001" value={row.quantity} onChange={(e) => updateItem(idx, { quantity: parseFloat(e.target.value) || 0 })} /></td>
                  <td className="px-3 py-2"><Input type="number" min={0} step="0.01" value={row.unitPrice} onChange={(e) => updateItem(idx, { unitPrice: parseFloat(e.target.value) || 0 })} /></td>
                  <td className="px-3 py-2"><Input type="number" min={0} max={100} value={row.discountPercent} onChange={(e) => updateItem(idx, { discountPercent: parseFloat(e.target.value) || 0 })} /></td>
                  <td className="px-3 py-2">
                    <select className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs" value={row.taxRateId || ""} onChange={(e) => updateItem(idx, { taxRateId: e.target.value || null })}>
                      <option value="">No tax</option>
                      {taxRates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-right font-mono-nums">{formatCurrency(row.lineTotal)}</td>
                  <td className="px-3 py-2"><button type="button" onClick={() => onChange(items.filter((_, i) => i !== idx))} className="text-[var(--color-danger)]"><Trash2 size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-1 border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-4 py-3 text-sm">
            <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Subtotal</span><span className="font-mono-nums">{formatCurrency(subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Discount</span><span className="font-mono-nums">- {formatCurrency(discountTotal)}</span></div>
            <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Tax</span><span className="font-mono-nums">{formatCurrency(taxTotal)}</span></div>
            <div className="flex justify-between border-t border-[var(--color-border)] pt-1 text-base font-semibold"><span>Total</span><span className="font-mono-nums">{formatCurrency(total)}</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
