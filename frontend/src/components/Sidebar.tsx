"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  LayoutDashboard, Users, ShoppingCart, Package, Warehouse, Wallet, Briefcase,
  FileBarChart, Bell, Settings, ShieldCheck, ChevronDown,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/lib/auth";

interface NavItem { label: string; href?: string; icon?: React.ReactNode; permission?: string[]; children?: { label: string; href: string; permission?: string[] }[] }

const NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: <LayoutDashboard size={17} />, permission: ["dashboard.read"] },
  {
    label: "Sales", icon: <ShoppingCart size={17} />,
    children: [
      { label: "Customers", href: "/sales/customers", permission: ["sales.customer.read"] },
      { label: "Quotations", href: "/sales/quotations", permission: ["sales.quotation.read"] },
      { label: "Sales Orders", href: "/sales/orders", permission: ["sales.order.read"] },
      { label: "Invoices", href: "/sales/invoices", permission: ["sales.invoice.read"] },
      { label: "Payments Received", href: "/sales/payments", permission: ["sales.payment.read"] },
    ],
  },
  {
    label: "Purchase", icon: <Briefcase size={17} />,
    children: [
      { label: "Vendors", href: "/purchase/vendors", permission: ["purchase.vendor.read"] },
      { label: "Purchase Orders", href: "/purchase/orders", permission: ["purchase.order.read"] },
      { label: "Purchase Invoices", href: "/purchase/invoices", permission: ["purchase.invoice.read"] },
      { label: "Expenses", href: "/purchase/expenses", permission: ["purchase.expense.read"] },
    ],
  },
  {
    label: "Inventory", icon: <Package size={17} />,
    children: [
      { label: "Products", href: "/inventory/products", permission: ["inventory.product.read"] },
      { label: "Warehouses", href: "/inventory/warehouses", permission: ["inventory.stock.read"] },
      { label: "Stock Ledger", href: "/inventory/ledger", permission: ["inventory.stock.read"] },
      { label: "Stock Transfers", href: "/inventory/transfers", permission: ["inventory.stock.read"] },
    ],
  },
  {
    label: "Accounting", icon: <Wallet size={17} />,
    children: [
      { label: "Chart of Accounts", href: "/accounting/accounts", permission: ["accounting.journal.read"] },
      { label: "General Ledger", href: "/accounting/ledger", permission: ["accounting.journal.read"] },
      { label: "Trial Balance", href: "/accounting/trial-balance", permission: ["accounting.reports.read"] },
      { label: "Profit & Loss", href: "/accounting/profit-loss", permission: ["accounting.reports.read"] },
      { label: "Balance Sheet", href: "/accounting/balance-sheet", permission: ["accounting.reports.read"] },
      { label: "Receivables Aging", href: "/accounting/receivables-aging", permission: ["accounting.reports.read"] },
      { label: "Payables Aging", href: "/accounting/payables-aging", permission: ["accounting.reports.read"] },
    ],
  },
  { label: "Warehouses", href: "/inventory/warehouses", icon: <Warehouse size={17} />, permission: ["__hidden__"] },
  { label: "Audit Logs", href: "/audit-logs", icon: <ShieldCheck size={17} />, permission: ["audit.read"] },
  { label: "Reports", href: "/reports", icon: <FileBarChart size={17} />, permission: ["reports.read"] },
  {
    label: "Settings", icon: <Settings size={17} />,
    children: [
      { label: "Organization", href: "/settings/organization", permission: ["org.settings.read"] },
      { label: "Users", href: "/settings/users", permission: ["org.users.read"] },
      { label: "Roles & Permissions", href: "/settings/roles", permission: ["org.roles.manage"] },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { can } = useAuth();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  function visible(permission?: string[]) {
    if (!permission) return true;
    if (permission.includes("__hidden__")) return false;
    return can(...permission);
  }

  return (
    <aside className="flex h-screen w-60 shrink-0 flex-col bg-[var(--color-sidebar)] text-[var(--color-sidebar-text)]">
      <div className="flex items-center gap-2 px-5 py-5">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--color-accent)] text-sm font-bold text-white">D</div>
        <span className="text-sm font-semibold text-white">Damy ERP</span>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((item) => {
          if (!visible(item.permission) && !item.children) return null;
          if (item.children) {
            const visibleChildren = item.children.filter((c) => visible(c.permission));
            if (visibleChildren.length === 0) return null;
            const isOpen = !collapsedGroups[item.label];
            const groupActive = visibleChildren.some((c) => pathname.startsWith(c.href));
            return (
              <div key={item.label} className="mb-0.5">
                <button
                  onClick={() => setCollapsedGroups((s) => ({ ...s, [item.label]: !s[item.label] }))}
                  className={clsx(
                    "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-[var(--color-sidebar-hover)]",
                    groupActive && "text-white"
                  )}
                >
                  <span className="flex items-center gap-2.5">{item.icon}{item.label}</span>
                  <ChevronDown size={14} className={clsx("transition-transform", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <div className="ml-3.5 mt-0.5 flex flex-col gap-0.5 border-l border-[var(--color-sidebar-hover)] pl-3.5">
                    {visibleChildren.map((child) => {
                      const active = pathname.startsWith(child.href);
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          className={clsx(
                            "rounded-md px-2.5 py-1.5 text-[13px] transition-colors hover:bg-[var(--color-sidebar-hover)]",
                            active ? "bg-[var(--color-sidebar-hover)] font-medium text-[var(--color-sidebar-text-active)]" : "text-[var(--color-sidebar-text)]"
                          )}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }
          const active = item.href ? pathname.startsWith(item.href) : false;
          return (
            <Link
              key={item.label}
              href={item.href!}
              className={clsx(
                "mb-0.5 flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-[var(--color-sidebar-hover)]",
                active ? "bg-[var(--color-sidebar-hover)] font-medium text-[var(--color-sidebar-text-active)]" : ""
              )}
            >
              {item.icon}{item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
