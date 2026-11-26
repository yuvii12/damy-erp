"use client";
import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, Select, Input, Field, LoadingBlock } from "@/components/ui";
import { Td, Th } from "@/components/DataTable";

interface LedgerLine { entry_date: string; entry_number: string; description: string; account_code: string; account_name: string; debit: string; credit: string }
interface Account { id: string; code: string; name: string }

export default function GeneralLedgerPage() {
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState(searchParams.get("accountId") || "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [lines, setLines] = useState<LedgerLine[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/accounting/accounts").then((res) => setAccounts(res.data.data));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api.get("/accounting/general-ledger", { params: { accountId: accountId || undefined, from: from || undefined, to: to || undefined } });
    setLines(res.data.data);
    setLoading(false);
  }, [accountId, from, to]);
  useEffect(() => { load(); }, [load]);

  const totalDebit = lines.reduce((s, l) => s + Number(l.debit), 0);
  const totalCredit = lines.reduce((s, l) => s + Number(l.credit), 0);

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">General Ledger</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Every journal line posted, filterable by account and date range.</p>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-3">
        <Field label="Account">
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
          </Select>
        </Field>
        <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>

      <Card>
        {loading ? <LoadingBlock /> : (
          <>
            <table className="w-full">
              <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Date</Th><Th>Entry #</Th><Th>Account</Th><Th>Description</Th><Th>Debit</Th><Th>Credit</Th></tr></thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {lines.map((l, i) => (
                  <tr key={i} className="hover:bg-[var(--color-surface-alt)]">
                    <Td>{formatDate(l.entry_date)}</Td><Td className="font-mono-nums">{l.entry_number}</Td>
                    <Td>{l.account_code} — {l.account_name}</Td><Td className="text-xs text-[var(--color-text-muted)]">{l.description}</Td>
                    <Td className="font-mono-nums">{Number(l.debit) > 0 ? formatCurrency(l.debit) : "-"}</Td>
                    <Td className="font-mono-nums">{Number(l.credit) > 0 ? formatCurrency(l.credit) : "-"}</Td>
                  </tr>
                ))}
                {lines.length === 0 && <tr><Td className="py-8 text-center text-[var(--color-text-faint)]">No journal entries found for this filter</Td></tr>}
              </tbody>
            </table>
            {lines.length > 0 && (
              <div className="flex justify-end gap-8 border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] px-5 py-3 text-sm font-semibold">
                <span>Total Debit: <span className="font-mono-nums">{formatCurrency(totalDebit)}</span></span>
                <span>Total Credit: <span className="font-mono-nums">{formatCurrency(totalCredit)}</span></span>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
