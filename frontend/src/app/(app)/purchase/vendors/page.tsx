"use client";
import { useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { Button, StatusBadge } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";
import { ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { VendorFormModal, Vendor as BaseVendor } from "./VendorFormModal";

interface Vendor extends BaseVendor { vendor_code: string; outstanding_balance: string }

export default function VendorsPage() {
  const { can } = useAuth();
  const { push } = useToast();
  const list = usePaginatedList<Vendor>("/vendors");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Vendor | null>(null);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api.delete(`/vendors/${deleteTarget.id}`);
      push("Vendor deleted");
      list.refresh();
    } catch (err) {
      push(apiErrorMessage(err), "error");
    }
  }

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Vendors</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Manage suppliers, payment terms, and outstanding payables.</p>
        </div>
        {can("purchase.vendor.create") && <Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} /> New Vendor</Button>}
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search vendors..."
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No vendors yet" emptyDescription="Add your first vendor to start creating purchase orders."
        page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]">
            <tr><Th>Code</Th><Th>Vendor</Th><Th>Contact</Th><Th>Payment Terms</Th><Th>Outstanding</Th><Th>Status</Th><Th></Th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((v) => (
              <tr key={v.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td><Link href={`/purchase/vendors/${v.id}`} className="font-mono-nums text-[var(--color-accent)] hover:underline">{v.vendor_code}</Link></Td>
                <Td><Link href={`/purchase/vendors/${v.id}`} className="font-medium hover:underline">{v.company_name}</Link><div className="text-xs text-[var(--color-text-faint)]">{v.contact_person}</div></Td>
                <Td><div>{v.email || "-"}</div><div className="text-xs text-[var(--color-text-faint)]">{v.phone || ""}</div></Td>
                <Td>{v.payment_terms_days} days</Td>
                <Td className={`font-mono-nums ${Number(v.outstanding_balance) > 0 ? "text-[var(--color-warning)]" : ""}`}>{formatCurrency(v.outstanding_balance)}</Td>
                <Td><StatusBadge status={v.status} /></Td>
                <Td>
                  <div className="flex items-center gap-1">
                    {can("purchase.vendor.update") && <button onClick={() => { setEditing(v); setFormOpen(true); }} className="rounded px-2 py-1 text-xs text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]">Edit</button>}
                    {can("purchase.vendor.delete") && <button onClick={() => setDeleteTarget(v)} className="rounded p-1.5 text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"><Trash2 size={14} /></button>}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>

      <VendorFormModal open={formOpen} onClose={() => setFormOpen(false)} vendor={editing} onSaved={() => { setFormOpen(false); list.refresh(); }} />
      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} title="Delete vendor" description={`Delete ${deleteTarget?.company_name}? This cannot be undone if the vendor has no purchase history.`} confirmLabel="Delete" danger />
    </div>
  );
}
