"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, StatusBadge, LoadingBlock } from "@/components/ui";
import { Td, Th } from "@/components/DataTable";

interface StatementData {
  vendor: { id: string; company_name: string; contact_person: string; email: string; phone: string; tax_id: string; status: string; payment_terms_days: number };
  invoices: { id: string; invoice_number: string; invoice_date: string; due_date: string; total: string; amount_paid: string; balance_due: string; status: string }[];
  payments: { id: string; payment_number: string; amount: string; payment_date: string; method: string; reference_number: string | null }[];
  summary: { totalPurchases: number; outstandingBalance: number; invoiceCount: number };
}

export default function VendorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<StatementData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await api.get(`/vendors/${id}/statement`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading || !data) return <LoadingBlock />;
  const { vendor, invoices, payments, summary } = data;

  return (
    <div className="space-y-5">
      <Link href="/purchase/vendors" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to vendors</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">{vendor.company_name}</h1>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-[var(--color-text-muted)]">
            {vendor.contact_person && <span>{vendor.contact_person}</span>}
            {vendor.email && <span>{vendor.email}</span>}
            {vendor.phone && <span>{vendor.phone}</span>}
            <span>Terms: {vendor.payment_terms_days} days</span>
          </div>
        </div>
        <StatusBadge status={vendor.status} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Total Purchases</p><p className="mt-1 font-mono-nums text-lg font-semibold">{formatCurrency(summary.totalPurchases)}</p></Card>
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Outstanding Balance</p><p className={`mt-1 font-mono-nums text-lg font-semibold ${summary.outstandingBalance > 0 ? "text-[var(--color-warning)]" : ""}`}>{formatCurrency(summary.outstandingBalance)}</p></Card>
      </div>

      <Card>
        <div className="border-b border-[var(--color-border)] px-5 py-4"><h3 className="text-sm font-semibold">Purchase Invoices ({invoices.length})</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Invoice #</Th><Th>Date</Th><Th>Due Date</Th><Th>Total</Th><Th>Paid</Th><Th>Balance</Th><Th>Status</Th></tr></thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-[var(--color-surface-alt)]">
                  <Td className="font-mono-nums">{inv.invoice_number}</Td><Td>{formatDate(inv.invoice_date)}</Td><Td>{formatDate(inv.due_date)}</Td>
                  <Td className="font-mono-nums">{formatCurrency(inv.total)}</Td><Td className="font-mono-nums">{formatCurrency(inv.amount_paid)}</Td>
                  <Td className="font-mono-nums">{formatCurrency(inv.balance_due)}</Td><Td><StatusBadge status={inv.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="border-b border-[var(--color-border)] px-5 py-4"><h3 className="text-sm font-semibold">Payment History ({payments.length})</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Payment #</Th><Th>Date</Th><Th>Method</Th><Th>Reference</Th><Th>Amount</Th></tr></thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-[var(--color-surface-alt)]">
                  <Td className="font-mono-nums">{p.payment_number}</Td><Td>{formatDate(p.payment_date)}</Td>
                  <Td className="capitalize">{p.method.replace("_", " ")}</Td><Td>{p.reference_number || "-"}</Td>
                  <Td className="font-mono-nums text-[var(--color-danger)]">{formatCurrency(p.amount)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
