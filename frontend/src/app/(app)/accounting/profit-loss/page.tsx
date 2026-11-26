"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { Card, Field, Input, LoadingBlock } from "@/components/ui";
import { Td, Th } from "@/components/DataTable";

interface PLData {
  period: { from: string; to: string }; revenue: { name: string; amount: string }[]; expenses: { name: string; amount: string }[];
  totalRevenue: number; totalExpense: number; netProfit: number;
}

export default function ProfitLossPage() {
  const [from, setFrom] = useState(new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<PLData | null>(null);

  const load = useCallback(async () => {
    const res = await api.get("/accounting/reports/profit-and-loss", { params: { from, to } });
    setData(res.data.data);
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Profit & Loss</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Revenue and expenses over the selected period, computed from posted journal entries.</p>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 max-w-md">
        <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>

      {!data ? <LoadingBlock /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <div className="border-b border-[var(--color-border)] px-5 py-3"><h3 className="text-sm font-semibold text-[var(--color-success)]">Revenue</h3></div>
            <table className="w-full"><tbody className="divide-y divide-[var(--color-border)]">
              {data.revenue.map((r) => <tr key={r.name}><Td>{r.name}</Td><Td className="text-right font-mono-nums">{formatCurrency(r.amount)}</Td></tr>)}
              {data.revenue.length === 0 && <tr><Td className="text-[var(--color-text-faint)]">No revenue recorded in this period</Td></tr>}
            </tbody></table>
            <div className="flex justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-5 py-3 text-sm font-semibold"><span>Total Revenue</span><span className="font-mono-nums">{formatCurrency(data.totalRevenue)}</span></div>
          </Card>
          <Card>
            <div className="border-b border-[var(--color-border)] px-5 py-3"><h3 className="text-sm font-semibold text-[var(--color-danger)]">Expenses</h3></div>
            <table className="w-full"><tbody className="divide-y divide-[var(--color-border)]">
              {data.expenses.map((r) => <tr key={r.name}><Td>{r.name}</Td><Td className="text-right font-mono-nums">{formatCurrency(r.amount)}</Td></tr>)}
              {data.expenses.length === 0 && <tr><Td className="text-[var(--color-text-faint)]">No expenses recorded in this period</Td></tr>}
            </tbody></table>
            <div className="flex justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-5 py-3 text-sm font-semibold"><span>Total Expenses</span><span className="font-mono-nums">{formatCurrency(data.totalExpense)}</span></div>
          </Card>
          <Card className="lg:col-span-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold">Net Profit</span>
              <span className={`font-mono-nums text-2xl font-bold ${data.netProfit >= 0 ? "text-[var(--color-success)]" : "text-[var(--color-danger)]"}`}>{formatCurrency(data.netProfit)}</span>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
