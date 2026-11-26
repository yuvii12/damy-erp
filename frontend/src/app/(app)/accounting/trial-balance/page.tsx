"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { Card, Badge, LoadingBlock } from "@/components/ui";
import { Td, Th } from "@/components/DataTable";

interface Row { code: string; name: string; account_type: string; total_debit: string; total_credit: string }

export default function TrialBalancePage() {
  const [data, setData] = useState<{ accounts: Row[]; totalDebit: number; totalCredit: number; isBalanced: boolean } | null>(null);

  useEffect(() => { api.get("/accounting/reports/trial-balance").then((res) => setData(res.data.data)); }, []);
  if (!data) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Trial Balance</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Sum of every account's debits and credits — should always balance under double-entry accounting.</p>
        </div>
        <Badge color={data.isBalanced ? "success" : "danger"}>{data.isBalanced ? "Balanced" : "Out of balance"}</Badge>
      </div>

      <Card>
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Code</Th><Th>Account</Th><Th>Type</Th><Th>Debit</Th><Th>Credit</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {data.accounts.filter((a) => Number(a.total_debit) !== 0 || Number(a.total_credit) !== 0).map((a) => (
              <tr key={a.code} className="hover:bg-[var(--color-surface-alt)]">
                <Td className="font-mono-nums">{a.code}</Td><Td>{a.name}</Td><Td className="capitalize text-xs text-[var(--color-text-faint)]">{a.account_type}</Td>
                <Td className="font-mono-nums">{Number(a.total_debit) > 0 ? formatCurrency(a.total_debit) : "-"}</Td>
                <Td className="font-mono-nums">{Number(a.total_credit) > 0 ? formatCurrency(a.total_credit) : "-"}</Td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-end gap-8 border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-5 py-3 text-sm font-semibold">
          <span>Total Debit: <span className="font-mono-nums">{formatCurrency(data.totalDebit)}</span></span>
          <span>Total Credit: <span className="font-mono-nums">{formatCurrency(data.totalCredit)}</span></span>
        </div>
      </Card>
    </div>
  );
}
