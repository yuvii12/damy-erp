"use client";
import { useState } from "react";
import { usePaginatedList } from "@/lib/usePaginatedList";
import { formatDateTime, titleCase } from "@/lib/format";
import { Badge, Select } from "@/components/ui";
import { DataTableShell, Th, Td } from "@/components/DataTable";

interface AuditLog { id: string; user_name: string | null; action: string; module: string; entity: string; entity_id: string | null; ip_address: string | null; created_at: string }

const MODULE_COLOR: Record<string, "info" | "success" | "warning" | "danger" | "accent"> = {
  auth: "info", sales: "success", purchase: "warning", inventory: "accent", accounting: "danger", settings: "info",
};

export default function AuditLogsPage() {
  const [moduleFilter, setModuleFilter] = useState("");
  const list = usePaginatedList<AuditLog>("/audit-logs", { module: moduleFilter || undefined });

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Audit Logs</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Immutable record of every sensitive action across the system.</p>
      </div>

      <DataTableShell
        search={list.search} onSearchChange={list.setSearch} searchPlaceholder="Search actions..."
        toolbar={
          <Select value={moduleFilter} onChange={(e) => { setModuleFilter(e.target.value); list.setPage(1); }} className="w-40">
            <option value="">All modules</option>
            {["auth", "sales", "purchase", "inventory", "accounting", "settings"].map((m) => <option key={m} value={m}>{titleCase(m)}</option>)}
          </Select>
        }
        loading={list.loading} error={list.error} isEmpty={list.data.length === 0}
        emptyTitle="No audit log entries" page={list.page} totalPages={list.meta.totalPages} total={list.meta.total} onPageChange={list.setPage}
      >
        <table className="w-full">
          <thead className="bg-[var(--color-surface-alt)]"><tr><Th>Timestamp</Th><Th>User</Th><Th>Module</Th><Th>Action</Th><Th>Entity</Th><Th>IP Address</Th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {list.data.map((log) => (
              <tr key={log.id} className="hover:bg-[var(--color-surface-alt)]">
                <Td className="text-xs">{formatDateTime(log.created_at)}</Td>
                <Td>{log.user_name || "System"}</Td>
                <Td><Badge color={MODULE_COLOR[log.module] || "gray"}>{titleCase(log.module)}</Badge></Td>
                <Td className="font-mono-nums text-xs">{log.action}</Td>
                <Td className="text-xs">{titleCase(log.entity)}{log.entity_id && <span className="text-[var(--color-text-faint)]"> #{log.entity_id.slice(0, 8)}</span>}</Td>
                <Td className="text-xs text-[var(--color-text-faint)]">{log.ip_address || "-"}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableShell>
    </div>
  );
}
