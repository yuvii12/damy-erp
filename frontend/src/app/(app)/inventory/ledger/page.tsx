"use client";
import { useSearchParams } from "next/navigation";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { formatDateTime, formatNumber, titleCase } from "@/lib/format";
import { Badge } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";

interface Movement {
  id: string; product_name: string; sku: string; warehouse_name: string; movement_type: string;
  quantity: string; direction: number; reference_type: string | null; notes: string | null; created_by_name: string | null; created_at: string;
}

const INBOUND_TYPES = ["purchase_receipt", "sales_return", "adjustment_in", "transfer_in", "production_in", "opening_stock"];

export default function StockLedgerPage() {
  const params = useSearchParams();
  const productId = params.get("productId") || undefined;
  const list = usePaginatedList<Movement>("/inventory/ledger", { productId });

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Stock Ledger</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Immutable record of every stock movement across your warehouses — the single source of truth for inventory.</p>
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search by product name or SKU..."
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No stock movements yet" page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]">
            <tr><Th>Date/Time</Th><Th>Product</Th><Th>Warehouse</Th><Th>Movement Type</Th><Th>Quantity</Th><Th>Reference</Th><Th>By</Th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((m) => {
              const inbound = INBOUND_TYPES.includes(m.movement_type);
              return (
                <tr key={m.id} className="hover:bg-[var(--color-surface-alt)]">
                  <Td className="text-xs">{formatDateTime(m.created_at)}</Td>
                  <Td><div className="font-medium">{m.product_name}</div><div className="font-mono-nums text-xs text-[var(--color-text-faint)]">{m.sku}</div></Td>
                  <Td>{m.warehouse_name}</Td>
                  <Td><Badge color={inbound ? "success" : "danger"}>{titleCase(m.movement_type)}</Badge></Td>
                  <Td className={`font-mono-nums ${inbound ? "text-[var(--color-success)]" : "text-[var(--color-danger)]"}`}>{inbound ? "+" : "-"}{formatNumber(m.quantity)}</Td>
                  <Td className="text-xs text-[var(--color-text-faint)]">{m.reference_type ? titleCase(m.reference_type) : "-"}{m.notes && <div>{m.notes}</div>}</Td>
                  <Td className="text-xs">{m.created_by_name || "System"}</Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </DataTableShell>
    </div>
  );
}
