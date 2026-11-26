"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { Card, Badge, LoadingBlock } from "@/components/ui";
import { Td } from "@/components/DataTable";

interface BSData {
  asOf: string; assets: { name: string; balance: string }[]; liabilities: { name: string; balance: string }[]; equity: { name: string; balance: string }[];
  totalAssets: number; totalLiabilities: number; totalEquity: number; isBalanced: boolean;
}

export default function BalanceSheetPage() {
  const [data, setData] = useState<BSData | null>(null);
  useEffect(() => { api.get("/accounting/reports/balance-sheet").then((res) => setData(res.data.data)); }, []);
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Balance Sheet</h1>
          <p className="text-sm text-[var(--color-text-muted)]">As of {new Date(data.asOf).toLocaleDateString()} — Assets = Liabilities + Equity</p>
        </div>
        <Badge color={data.isBalanced ? "success" : "danger"}>{data.isBalanced ? "Balanced" : "Out of balance"}</Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="border-b border-[var(--color-border)] px-5 py-3"><h3 className="text-sm font-semibold text-[var(--color-info)]">Assets</h3></div>
          <table className="w-full"><tbody className="divide-y divide-[var(--color-border)]">
            {data.assets.map((a) => <tr key={a.name}><Td>{a.name}</Td><Td className="text-right font-mono-nums">{formatCurrency(a.balance)}</Td></tr>)}
          </tbody></table>
          <div className="flex justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-5 py-3 text-sm font-semibold"><span>Total Assets</span><span className="font-mono-nums">{formatCurrency(data.totalAssets)}</span></div>
        </Card>
        <div className="space-y-4">
          <Card>
            <div className="border-b border-[var(--color-border)] px-5 py-3"><h3 className="text-sm font-semibold text-[var(--color-danger)]">Liabilities</h3></div>
            <table className="w-full"><tbody className="divide-y divide-[var(--color-border)]">
              {data.liabilities.map((a) => <tr key={a.name}><Td>{a.name}</Td><Td className="text-right font-mono-nums">{formatCurrency(a.balance)}</Td></tr>)}
              {data.liabilities.length === 0 && <tr><Td className="text-[var(--color-text-faint)]">No liabilities</Td></tr>}
            </tbody></table>
            <div className="flex justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-5 py-3 text-sm font-semibold"><span>Total Liabilities</span><span className="font-mono-nums">{formatCurrency(data.totalLiabilities)}</span></div>
          </Card>
          <Card>
            <div className="border-b border-[var(--color-border)] px-5 py-3"><h3 className="text-sm font-semibold text-[var(--color-accent)]">Equity</h3></div>
            <table className="w-full"><tbody className="divide-y divide-[var(--color-border)]">
              {data.equity.map((a) => <tr key={a.name}><Td>{a.name}</Td><Td className="text-right font-mono-nums">{formatCurrency(a.balance)}</Td></tr>)}
            </tbody></table>
            <div className="flex justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-5 py-3 text-sm font-semibold"><span>Total Equity</span><span className="font-mono-nums">{formatCurrency(data.totalEquity)}</span></div>
          </Card>
        </div>
      </div>
    </div>
  );
}
