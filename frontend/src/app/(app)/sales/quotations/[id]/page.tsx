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

interface QuotationDetail {
  id: string; quotation_number: string; customer_name: string; customer_id: string; quotation_date: string; valid_until: string | null;
  subtotal: string; discount_total: string; tax_total: string; shipping_amount: string; total: string; status: string; notes: string | null;
  items: { id: string; product_name: string; sku: string; quantity: string; unit_price: string; line_total: string }[];
}

const NEXT_STATUS: Record<string, string[]> = { draft: ["sent", "cancelled"], sent: ["accepted", "rejected", "expired"] };

export default function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { push } = useToast();
  const [data, setData] = useState<QuotationDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await api.get(`/sales/quotations/${id}`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function changeStatus(status: string) {
    try {
      await api.post(`/sales/quotations/${id}/status`, { status });
      push(`Quotation marked as ${status}`);
      load();
    } catch (err) {
      push(apiErrorMessage(err), "error");
    }
  }

  async function convertToOrder() {
    router.push(`/sales/orders/new?quotationId=${id}`);
  }

  if (loading || !data) return <LoadingBlock />;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/sales/quotations" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to quotations</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono-nums text-xl font-semibold">{data.quotation_number}</h1>
          <p className="text-sm text-[var(--color-text-muted)]">{data.customer_name} · {formatDate(data.quotation_date)} {data.valid_until && `· Valid until ${formatDate(data.valid_until)}`}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={data.status} />
          {(NEXT_STATUS[data.status] || []).map((s) => (
            <Button key={s} size="sm" variant={s === "accepted" ? "primary" : "secondary"} onClick={() => changeStatus(s)}>Mark {s}</Button>
          ))}
          {data.status === "accepted" && <Button size="sm" onClick={convertToOrder}>Convert to Sales Order</Button>}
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
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Discount</span><span className="font-mono-nums">- {formatCurrency(data.discount_total)}</span></div>
          <div className="flex justify-between"><span className="text-[var(--color-text-muted)]">Tax</span><span className="font-mono-nums">{formatCurrency(data.tax_total)}</span></div>
          <div className="flex justify-between border-t border-[var(--color-border)] pt-1 text-base font-semibold"><span>Total</span><span className="font-mono-nums">{formatCurrency(data.total)}</span></div>
        </div>
      </Card>
      {data.notes && <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Notes</p><p className="mt-1 text-sm">{data.notes}</p></Card>}
    </div>
  );
}
