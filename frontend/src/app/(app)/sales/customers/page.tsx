"use client";
import { useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button, StatusBadge } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";
import { ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { CustomerFormModal, Customer as BaseCustomer } from "./CustomerFormModal";

interface Customer extends BaseCustomer {
  customer_code: string; outstanding_balance: string; created_at: string;
}

export default function CustomersPage() {
  const { can } = useAuth();
  const { push } = useToast();
  const list = usePaginatedList<Customer>("/customers");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.delete(`/customers/${deleteTarget.id}`);
      push("Customer deleted");
      list.refresh();
    } catch (err) {
      push(apiErrorMessage(err), "error");
    }
  }

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Customers</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Manage your customer accounts, credit terms, and outstanding balances.</p>
        </div>
        {can("sales.customer.create") && (
          <Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} /> New Customer</Button>
        )}
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search customers..."
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No customers yet" emptyDescription="Add your first customer to start creating quotations and invoices."
        page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]">
            <tr>
              <Th onClick={() => list.setSort("customer_code")} active={list.sortBy === "customer_code"} dir={list.sortDir}>Code</Th>
              <Th onClick={() => list.setSort("name")} active={list.sortBy === "name"} dir={list.sortDir}>Customer</Th>
              <Th>Contact</Th>
              <Th onClick={() => list.setSort("credit_limit")} active={list.sortBy === "credit_limit"} dir={list.sortDir}>Credit Limit</Th>
              <Th>Outstanding</Th>
              <Th>Status</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((c) => (
              <tr key={c.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td><Link href={`/sales/customers/${c.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{c.customer_code}</Link></Td>
                <Td>
                  <Link href={`/sales/customers/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                  {c.company_name && c.company_name !== c.name && <div className="text-xs text-[var(--color-text-faint)]">{c.company_name}</div>}
                </Td>
                <Td>
                  <div>{c.email || "-"}</div>
                  <div className="text-xs text-[var(--color-text-faint)]">{c.phone || ""}</div>
                </Td>
                <Td className="font-mono-nums">{formatCurrency(c.credit_limit)}</Td>
                <Td className={`font-mono-nums ${Number(c.outstanding_balance) > 0 ? "text-[var(--color-warning)]" : ""}`}>{formatCurrency(c.outstanding_balance)}</Td>
                <Td><StatusBadge status={c.status} /></Td>
                <Td>
                  <div className="flex items-center gap-1">
                    {can("sales.customer.update") && (
                      <button onClick={() => { setEditing(c); setFormOpen(true); }} className="rounded px-2 py-1 text-xs text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]">Edit</button>
                    )}
                    {can("sales.customer.delete") && (
                      <button onClick={() => setDeleteTarget(c)} className="rounded p-1.5 text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"><Trash2 size={14} /></button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>

      <CustomerFormModal open={formOpen} onClose={() => setFormOpen(false)} customer={editing} onSaved={() => { setFormOpen(false); list.refresh(); }} />
      <ConfirmDialog
        open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete}
        title="Delete customer" description={`Are you sure you want to delete ${deleteTarget?.name}? This cannot be undone if the customer has no transaction history.`}
        confirmLabel="Delete" danger
      />
    </div>
  );
}
