"use client";
import Link from "next/link";
import { Plus } from "lucide-react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button, StatusBadge, Select } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";
import { useState } from "react";

interface Invoice {
  id: string; invoice_number: string; customer_name: string; invoice_date: string; due_date: string;
  total: string; balance_due: string; status: string; is_overdue: boolean;
}

export default function InvoicesPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState("");
  const list = usePaginatedList<Invoice>("/sales/invoices", { status: status || undefined });

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Invoices</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Track billing, payment status, and overdue accounts.</p>
        </div>
        {can("sales.invoice.create") && <Link href="/sales/invoices/new"><Button><Plus size={15} /> New Invoice</Button></Link>}
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search invoice # or customer..."
        toolbar={
          <Select value={status} onChange={(e) => { setStatus(e.target.value); list.setPage(1); }} className="w-40">
            <option value="">All statuses</option>
            {["draft", "sent", "partially_paid", "paid", "overdue", "cancelled"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
          </Select>
        }
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No invoices yet" page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]">
            <tr><Th onClick={() => list.setSort("invoice_date")} active={list.sortBy === "invoice_date"} dir={list.sortDir}>Date</Th><Th>Invoice #</Th><Th>Customer</Th><Th>Due Date</Th><Th onClick={() => list.setSort("total")} active={list.sortBy === "total"} dir={list.sortDir}>Total</Th><Th>Balance</Th><Th>Status</Th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((inv) => (
              <tr key={inv.id} className="cursor-pointer hover:bg-[var(--color-surface-alt)]">
                <Td><Link href={`/sales/invoices/${inv.id}`} className="block">{formatDate(inv.invoice_date)}</Link></Td>
                <Td><Link href={`/sales/invoices/${inv.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{inv.invoice_number}</Link></Td>
                <Td>{inv.customer_name}</Td>
                <Td className={inv.is_overdue ? "text-[var(--color-danger)]" : ""}>{formatDate(inv.due_date)}</Td>
                <Td className="font-mono-nums">{formatCurrency(inv.total)}</Td>
                <Td className={`font-mono-nums ${Number(inv.balance_due) > 0 ? "text-[var(--color-warning)]" : ""}`}>{formatCurrency(inv.balance_due)}</Td>
                <Td><StatusBadge status={inv.is_overdue ? "overdue" : inv.status} /></Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>
    </div>
  );
}
