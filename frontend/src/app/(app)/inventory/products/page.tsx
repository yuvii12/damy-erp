"use client";
import { useState } from "react";
import Link from "next/link";
import { Plus, Trash2, AlertTriangle } from "lucide-react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/format";
import { Button, StatusBadge, Select } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";
import { ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { ProductFormModal, Product as BaseProduct } from "./ProductFormModal";

interface Product extends BaseProduct { category_name: string | null; brand_name: string | null; unit_code: string; total_stock: string }

export default function ProductsPage() {
  const { can } = useAuth();
  const { push } = useToast();
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const list = usePaginatedList<Product>("/products", { lowStock: lowStockOnly ? "true" : undefined });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.delete(`/products/${deleteTarget.id}`);
      push("Product deleted");
      list.refresh();
    } catch (err) {
      push(apiErrorMessage(err), "error");
    }
  }

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Products</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Manage your product catalog, pricing, and stock levels.</p>
        </div>
        {can("inventory.product.create") && <Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} /> New Product</Button>}
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search by name, SKU, or barcode..."
        toolbar={
          <label className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
            <input type="checkbox" checked={lowStockOnly} onChange={(e) => { setLowStockOnly(e.target.checked); list.setPage(1); }} /> Low stock only
          </label>
        }
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No products found" emptyDescription="Add your first product to start building quotations and orders."
        page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]">
            <tr><Th onClick={() => list.setSort("sku")} active={list.sortBy === "sku"} dir={list.sortDir}>SKU</Th><Th onClick={() => list.setSort("name")} active={list.sortBy === "name"} dir={list.sortDir}>Product</Th><Th>Category</Th><Th onClick={() => list.setSort("selling_price")} active={list.sortBy === "selling_price"} dir={list.sortDir}>Price</Th><Th>Stock</Th><Th>Status</Th><Th></Th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((p) => {
              const isLow = Number(p.total_stock) <= Number(p.min_stock_level);
              return (
                <tr key={p.id} className="hover:bg-[var(--color-surface-alt)]">
                  <Td><Link href={`/inventory/products/${p.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{p.sku}</Link></Td>
                  <Td><Link href={`/inventory/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link><div className="text-xs text-[var(--color-text-faint)]">{p.brand_name}</div></Td>
                  <Td>{p.category_name || "-"}</Td>
                  <Td className="font-mono-nums">{formatCurrency(p.selling_price)}</Td>
                  <Td>
                    <span className={`font-mono-nums ${isLow ? "text-[var(--color-danger)]" : ""}`}>{formatNumber(p.total_stock)} {p.unit_code}</span>
                    {isLow && <AlertTriangle size={12} className="ml-1 inline text-[var(--color-danger)]" />}
                  </Td>
                  <Td><StatusBadge status={p.status} /></Td>
                  <Td>
                    <div className="flex items-center gap-1">
                      {can("inventory.product.update") && <button onClick={() => { setEditing(p); setFormOpen(true); }} className="rounded px-2 py-1 text-xs text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]">Edit</button>}
                      {can("inventory.product.delete") && <button onClick={() => setDeleteTarget(p)} className="rounded p-1.5 text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"><Trash2 size={14} /></button>}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </DataTableShell>

      <ProductFormModal open={formOpen} onClose={() => setFormOpen(false)} product={editing} onSaved={() => { setFormOpen(false); list.refresh(); }} />
      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} title="Delete product" description={`Delete ${deleteTarget?.name}? This cannot be undone if the product has no transaction history.`} confirmLabel="Delete" danger />
    </div>
  );
}
