"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/format";
import { Card, StatusBadge, LoadingBlock } from "@/components/ui";
import { Td, Th } from "@/components/DataTable";

interface ProductDetail {
  id: string; sku: string; name: string; description: string | null; category_name: string | null; brand_name: string | null;
  unit_code: string; cost_price: string; selling_price: string; min_stock_level: string; status: string;
  stockByWarehouse: { warehouse_id: string; warehouse_name: string; quantity: string }[];
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await api.get(`/products/${id}`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading || !data) return <LoadingBlock />;
  const totalStock = data.stockByWarehouse.reduce((s, w) => s + Number(w.quantity), 0);

  return (
    <div className="space-y-5">
      <Link href="/inventory/products" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to products</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">{data.name}</h1>
          <p className="font-mono-nums text-sm text-[var(--color-text-muted)]">{data.sku} · {data.category_name || "Uncategorized"} · {data.brand_name || "No brand"}</p>
        </div>
        <StatusBadge status={data.status} />
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Selling Price</p><p className="mt-1 font-mono-nums text-lg font-semibold">{formatCurrency(data.selling_price)}</p></Card>
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Cost Price</p><p className="mt-1 font-mono-nums text-lg font-semibold">{formatCurrency(data.cost_price)}</p></Card>
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Total Stock</p><p className={`mt-1 font-mono-nums text-lg font-semibold ${totalStock <= Number(data.min_stock_level) ? "text-[var(--color-danger)]" : ""}`}>{formatNumber(totalStock)} {data.unit_code}</p></Card>
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Min Stock Level</p><p className="mt-1 font-mono-nums text-lg font-semibold">{formatNumber(data.min_stock_level)}</p></Card>
      </div>

      <Card>
        <div className="border-b border-[var(--color-border)] px-5 py-4"><h3 className="text-sm font-semibold">Stock by Warehouse</h3></div>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Warehouse</Th><Th>Quantity</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {data.stockByWarehouse.map((w) => (
              <tr key={w.warehouse_id}><Td>{w.warehouse_name}</Td><Td className="font-mono-nums">{formatNumber(w.quantity)} {data.unit_code}</Td></tr>
            ))}
            {data.stockByWarehouse.length === 0 && <tr><Td className="text-[var(--color-text-faint)]">No stock recorded yet</Td></tr>}
          </tbody>
        </table>
      </Card>

      <Link href={`/inventory/ledger?productId=${id}`} className="text-sm text-[var(--color-accent)] hover:underline">View full stock movement ledger for this product →</Link>
    </div>
  );
}
