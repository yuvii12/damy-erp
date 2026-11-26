"use client";
import Link from "next/link";
import { Plus } from "lucide-react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button, StatusBadge } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";

interface Quotation { id: string; quotation_number: string; customer_name: string; quotation_date: string; valid_until: string | null; total: string; status: string }

export default function QuotationsPage() {
  const { can } = useAuth();
  const list = usePaginatedList<Quotation>("/sales/quotations");

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Quotations</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Send price quotes to prospects before confirming a sales order.</p>
        </div>
        {can("sales.quotation.create") && <Link href="/sales/quotations/new"><Button><Plus size={15} /> New Quotation</Button></Link>}
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search quotation # or customer..."
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No quotations yet" page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Quotation #</Th><Th>Customer</Th><Th>Date</Th><Th>Valid Until</Th><Th>Total</Th><Th>Status</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((q) => (
              <tr key={q.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td><Link href={`/sales/quotations/${q.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{q.quotation_number}</Link></Td>
                <Td>{q.customer_name}</Td><Td>{formatDate(q.quotation_date)}</Td><Td>{formatDate(q.valid_until)}</Td>
                <Td className="font-mono-nums">{formatCurrency(q.total)}</Td><Td><StatusBadge status={q.status} /></Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>
    </div>
  );
}
