"use client";
import Link from "next/link";
import { Plus } from "lucide-react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button, StatusBadge } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";

interface PurchaseInvoice { id: string; invoice_number: string; vendor_name: string; invoice_date: string; due_date: string; total: string; balance_due: string; status: string }

export default function PurchaseInvoicesPage() {
  const { can } = useAuth();
  const list = usePaginatedList<PurchaseInvoice>("/purchase/invoices");

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Purchase Invoices</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Vendor bills and payable balances.</p>
        </div>
        {can("purchase.invoice.create") && <Link href="/purchase/invoices/new"><Button><Plus size={15} /> New Purchase Invoice</Button></Link>}
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search invoice # or vendor..."
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No purchase invoices yet" page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Invoice #</Th><Th>Vendor</Th><Th>Date</Th><Th>Due</Th><Th>Total</Th><Th>Balance</Th><Th>Status</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((inv) => (
              <tr key={inv.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td><Link href={`/purchase/invoices/${inv.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{inv.invoice_number}</Link></Td>
                <Td>{inv.vendor_name}</Td><Td>{formatDate(inv.invoice_date)}</Td><Td>{formatDate(inv.due_date)}</Td>
                <Td className="font-mono-nums">{formatCurrency(inv.total)}</Td>
                <Td className={`font-mono-nums ${Number(inv.balance_due) > 0 ? "text-[var(--color-warning)]" : ""}`}>{formatCurrency(inv.balance_due)}</Td>
                <Td><StatusBadge status={inv.status} /></Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>
    </div>
  );
}
