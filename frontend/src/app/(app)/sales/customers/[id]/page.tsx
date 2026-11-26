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
  customer: { id: string; name: string; company_name: string; email: string; phone: string; address: string; tax_id: string; credit_limit: string; payment_terms_days: number; status: string };
  invoices: { id: string; invoice_number: string; invoice_date: string; due_date: string; total: string; amount_paid: string; balance_due: string; status: string }[];
  payments: { id: string; payment_number: string; amount: string; payment_date: string; method: string; reference_number: string | null }[];
  summary: { totalSales: number; outstandingBalance: number; invoiceCount: number };
}

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<StatementData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await api.get(`/customers/${id}/statement`);
    setData(res.data.data);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading || !data) return <LoadingBlock />;
  const { customer, invoices, payments, summary } = data;

  return (
    <div className="space-y-5">
      <Link href="/sales/customers" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"><ArrowLeft size={14} /> Back to customers</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">{customer.name}</h1>
          {customer.company_name && customer.company_name !== customer.name && <p className="text-sm text-[var(--color-text-muted)]">{customer.company_name}</p>}
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-[var(--color-text-muted)]">
            {customer.email && <span>{customer.email}</span>}
            {customer.phone && <span>{customer.phone}</span>}
            {customer.tax_id && <span>Tax ID: {customer.tax_id}</span>}
          </div>
        </div>
        <StatusBadge status={customer.status} />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Total Sales</p><p className="mt-1 font-mono-nums text-lg font-semibold">{formatCurrency(summary.totalSales)}</p></Card>
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Outstanding Balance</p><p className={`mt-1 font-mono-nums text-lg font-semibold ${summary.outstandingBalance > 0 ? "text-[var(--color-warning)]" : ""}`}>{formatCurrency(summary.outstandingBalance)}</p></Card>
        <Card className="p-4"><p className="text-xs font-medium uppercase text-[var(--color-text-faint)]">Credit Limit</p><p className="mt-1 font-mono-nums text-lg font-semibold">{formatCurrency(customer.credit_limit)}</p></Card>
      </div>

      <Card>
        <div className="border-b border-[var(--color-border)] px-5 py-4"><h3 className="text-sm font-semibold">Invoices ({invoices.length})</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Invoice #</Th><Th>Date</Th><Th>Due Date</Th><Th>Total</Th><Th>Paid</Th><Th>Balance</Th><Th>Status</Th></tr></thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-[var(--color-surface-alt)]">
                  <Td><Link href={`/sales/invoices/${inv.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{inv.invoice_number}</Link></Td>
                  <Td>{formatDate(inv.invoice_date)}</Td><Td>{formatDate(inv.due_date)}</Td>
                  <Td className="font-mono-nums">{formatCurrency(inv.total)}</Td>
                  <Td className="font-mono-nums">{formatCurrency(inv.amount_paid)}</Td>
                  <Td className="font-mono-nums">{formatCurrency(inv.balance_due)}</Td>
                  <Td><StatusBadge status={inv.status} /></Td>
                </tr>
              ))}
              {invoices.length === 0 && <tr><Td className="py-6 text-center text-[var(--color-text-faint)]" ><span></span></Td></tr>}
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
                  <Td className="font-mono-nums text-[var(--color-success)]">{formatCurrency(p.amount)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
