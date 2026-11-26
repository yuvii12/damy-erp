"use client";
import Link from "next/link";
import { Plus } from "lucide-react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button, StatusBadge } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";
import { useAuth } from "@/lib/auth";

interface SalesOrder { id: string; order_number: string; customer_name: string; warehouse_name: string; order_date: string; total: string; status: string }

export default function SalesOrdersPage() {
  const { can } = useAuth();
  const list = usePaginatedList<SalesOrder>("/sales/orders");

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Sales Orders</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Confirmed orders awaiting delivery and invoicing.</p>
        </div>
        {can("sales.order.create") && <Link href="/sales/orders/new"><Button><Plus size={15} /> New Sales Order</Button></Link>}
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search order # or customer..."
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No sales orders yet" page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Order #</Th><Th>Customer</Th><Th>Warehouse</Th><Th>Date</Th><Th>Total</Th><Th>Status</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((o) => (
              <tr key={o.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td><Link href={`/sales/orders/${o.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{o.order_number}</Link></Td>
                <Td>{o.customer_name}</Td><Td>{o.warehouse_name}</Td><Td>{formatDate(o.order_date)}</Td>
                <Td className="font-mono-nums">{formatCurrency(o.total)}</Td><Td><StatusBadge status={o.status} /></Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>
    </div>
  );
}
