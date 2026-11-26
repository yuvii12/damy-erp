"use client";
import { ReactNode } from "react";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Input, LoadingBlock, EmptyState } from "./ui";

interface Props {
  search: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  loading: boolean;
  error?: string | null;
  isEmpty: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (p: number) => void;
  children: ReactNode;
}

export function DataTableShell({ search, onSearchChange, searchPlaceholder = "Search...", toolbar, loading, error, isEmpty, emptyTitle = "No records found", emptyDescription, page, totalPages, total, onPageChange, children }: Props) {
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)]" />
          <Input value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder={searchPlaceholder} className="pl-8" />
        </div>
        {toolbar}
      </div>

      <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
        {loading ? (
          <LoadingBlock />
        ) : error ? (
          <EmptyState title="Couldn't load data" description={error} />
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          <div className="overflow-x-auto">{children}</div>
        )}
      </div>

      {!loading && !error && total > 0 && (
        <div className="mt-3 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
          <span>{total} total record{total === 1 ? "" : "s"}</span>
          <div className="flex items-center gap-2">
            <button disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="rounded-md border border-[var(--color-border)] p-1.5 disabled:opacity-40">
              <ChevronLeft size={14} />
            </button>
            <span>Page {page} of {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} className="rounded-md border border-[var(--color-border)] p-1.5 disabled:opacity-40">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Th({ children, onClick, active, dir }: { children?: ReactNode; onClick?: () => void; active?: boolean; dir?: "ASC" | "DESC" }) {
  return (
    <th
      onClick={onClick}
      className={`whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-text-faint)] ${onClick ? "cursor-pointer select-none hover:text-[var(--color-text-muted)]" : ""}`}
    >
      {children}{active && (dir === "ASC" ? " \u2191" : " \u2193")}
    </th>
  );
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`whitespace-nowrap px-4 py-3 text-sm text-[var(--color-text)] ${className}`}>{children}</td>;
}
