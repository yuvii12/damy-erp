"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, StatusBadge, LoadingBlock, Button } from "@/components/ui";
import { Td, Th } from "@/components/DataTable";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface OrderDetail {
  id: string; order_number: string; customer_name: string; warehouse_name: string; order_date: string; delivery_date: string | null;
  subtotal: string; discount_total: string; tax_total: string; shipping_amount: string; total: string; status: string; notes: string | null;
  items: { id: string; product_name: string; sku: string; quantity: string; unit_price: string; line_total: string }[];
}

const NEXT_STATUS: Record<string, string[]> = { draft: ["confirmed", "cancelled"], confirmed: ["delivered", "cancelled"] };

export default function SalesOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [converting, setConverting] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get(`/sales/orders/${id}`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function changeStatus(status: string) {
    try {
      await api.post(`/sales/orders/${id}/status`, { status });
      push(`Sales order marked as ${status}`);
      load();
    } catch (err) { push(apiErrorMessage(err), "error"); }
  }

  async function convertToInvoice() {
    setConverting(true);
    try {
      const res = await api.post(`/sales/orders/${id}/invoice`);
      push("Invoice created — stock deducted and accounting entries posted");
      router.push(`/sales/invoices/${res.data.data.id}`);
    } catch (err) {
      push(apiErrorMessage(err), "error");
      setConverting(false);
    }
  }

  if (loading || !data) return <LoadingBlock />;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/sales/orders" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to sales orders</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono-nums text-xl font-semibold">{data.order_number}</h1>
          <p className="text-sm text-[var(--color-text-muted)]">{data.customer_name} · {data.warehouse_name} · {formatDate(data.order_date)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={data.status} />
          {(NEXT_STATUS[data.status] || []).map((s) => (
            <Button key={s} size="sm" variant={s === "cancelled" ? "danger" : "secondary"} onClick={() => changeStatus(s)}>Mark {s}</Button>
          ))}
          {(data.status === "confirmed" || data.status === "delivered") && can("sales.invoice.create") && (
            <Button size="sm" onClick={convertToInvoice} disabled={converting}>{converting ? "Converting..." : "Convert to Invoice"}</Button>
          )}
        </div>
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Product</Th><Th>Qty</Th><Th>Unit Price</Th><Th>Line Total</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {data.items.map((item) => (
              <tr key={item.id}><Td>{item.product_name}</Td><Td className="font-mono-nums">{item.quantity}</Td><Td className="font-mono-nums">{formatCurrency(item.unit_price)}</Td><Td className="font-mono-nums">{formatCurrency(item.line_total)}</Td></tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto max-w-xs space-y-1 border-t border-[var(--color-border)] px-5 py-4 text-sm">
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Subtotal</span><span className="font-mono-nums">{formatCurrency(data.subtotal)}</span></div>
          <div className="flex justify-between border-t border-[var(--color-border)] pt-1 text-base font-semibold"><span>Total</span><span className="font-mono-nums">{formatCurrency(data.total)}</span></div>
        </div>
      </Card>
    </div>
  );
}
