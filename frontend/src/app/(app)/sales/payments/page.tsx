"use client";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { formatCurrency, formatDate } from "@/lib/format";
import { DataTableShell, Th, Td } from "@/components/DataTable";

interface Payment { id: string; payment_number: string; customer_name: string; amount: string; payment_date: string; method: string; reference_number: string | null }

export default function PaymentsPage() {
  const list = usePaginatedList<Payment>("/sales/payments", { direction: "in" });

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Payments Received</h1>
        <p className="text-sm text-[var(--color-text-muted)]">All customer payments recorded against invoices.</p>
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search payment number..."
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No payments recorded yet" page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Payment #</Th><Th>Customer</Th><Th>Date</Th><Th>Method</Th><Th>Reference</Th><Th>Amount</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((p) => (
              <tr key={p.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td className="font-mono-nums">{p.payment_number}</Td><Td>{p.customer_name}</Td><Td>{formatDate(p.payment_date)}</Td>
                <Td className="capitalize">{p.method.replace("_", " ")}</Td><Td>{p.reference_number || "-"}</Td>
                <Td className="font-mono-nums text-[var(--color-success)]">{formatCurrency(p.amount)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>
    </div>
  );
}
