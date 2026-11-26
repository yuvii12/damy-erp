"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, Badge, LoadingBlock } from "@/components/ui";
import { Td, Th } from "@/components/DataTable";

interface Row { invoice_number: string; customer_name: string; due_date: string; balance_due: string; days_overdue: number; bucket: string }
const BUCKET_COLOR: Record<string, "success" | "warning" | "danger"> = { current: "success", "1-30": "warning", "31-60": "warning", "61-90": "danger", "90+": "danger" };

export default function ReceivablesAgingPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get("/accounting/reports/receivables-aging").then((res) => { setRows(res.data.data); setLoading(false); }); }, []);

  const bucketTotals = ["current", "1-30", "31-60", "61-90", "90+"].map((b) => ({ bucket: b, total: rows.filter((r) => r.bucket === b).reduce((s, r) => s + Number(r.balance_due), 0) }));

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Accounts Receivable Aging</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Outstanding customer invoices grouped by how overdue they are.</p>
      </div>

      <div className="mb-4 grid grid-cols-5 gap-3">
        {bucketTotals.map((b) => (
          <Card key={b.bucket} className="p-3 text-center">
            <p className="text-xs uppercase text-[var(--color-text-faint)]">{b.bucket === "current" ? "Current" : `${b.bucket} days`}</p>
            <p className="mt-1 font-mono-nums font-semibold">{formatCurrency(b.total)}</p>
          </Card>
        ))}
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Invoice #</Th><Th>Customer</Th><Th>Due Date</Th><Th>Days Overdue</Th><Th>Bucket</Th><Th>Balance Due</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {rows.map((r) => (
              <tr key={r.invoice_number} className="hover:bg-[var(--color-surface-alt)]">
                <Td className="font-mono-nums">{r.invoice_number}</Td><Td>{r.customer_name}</Td><Td>{formatDate(r.due_date)}</Td>
                <Td className="font-mono-nums">{r.days_overdue}</Td><Td><Badge color={BUCKET_COLOR[r.bucket]}>{r.bucket}</Badge></Td>
                <Td className="font-mono-nums">{formatCurrency(r.balance_due)}</Td>
              </tr>
            ))}
            {rows.length === 0 && <tr><Td className="py-8 text-center text-[var(--color-text-faint)]">No outstanding receivables</Td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
