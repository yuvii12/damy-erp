"use client";
import Link from "next/link";
import { FileBarChart, TrendingUp, ScrollText, Landmark, AlertCircle, PackageSearch } from "lucide-react";
import { Card } from "@/components/ui";

const REPORTS = [
  { title: "Trial Balance", description: "Verify every account's debits equal credits.", href: "/accounting/trial-balance", icon: <FileBarChart size={18} /> },
  { title: "Profit & Loss", description: "Revenue and expenses over any period.", href: "/accounting/profit-loss", icon: <TrendingUp size={18} /> },
  { title: "Balance Sheet", description: "Assets, liabilities, and equity as of today.", href: "/accounting/balance-sheet", icon: <Landmark size={18} /> },
  { title: "General Ledger", description: "Every journal line, filterable by account.", href: "/accounting/ledger", icon: <ScrollText size={18} /> },
  { title: "Receivables Aging", description: "Outstanding customer invoices by age.", href: "/accounting/receivables-aging", icon: <AlertCircle size={18} /> },
  { title: "Payables Aging", description: "Outstanding vendor bills by age.", href: "/accounting/payables-aging", icon: <AlertCircle size={18} /> },
  { title: "Stock Ledger", description: "Full inventory movement history.", href: "/inventory/ledger", icon: <PackageSearch size={18} /> },
];

export default function ReportsHubPage() {
  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold">Reports</h1>
        <p className="text-sm text-[var(--color-text-muted)]">All financial and operational reports, computed live from your transaction data.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => (
          <Link key={r.href} href={r.href}>
            <Card className="p-5 transition-colors hover:border-[var(--color-accent)]">
              <div className="flex items-center gap-2 text-[var(--color-accent)]">{r.icon}<h3 className="font-medium text-[var(--color-text)]">{r.title}</h3></div>
              <p className="mt-2 text-sm text-[var(--color-text-muted)]">{r.description}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
