"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Bell, Sun, Moon, LogOut, ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";

export function Topbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Record<string, { id: string; [k: string]: unknown }[]> | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<{ id: string; title: string; message: string; is_read: boolean; created_at: string; link?: string }[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const stored = typeof window !== "undefined" ? (localStorage.getItem("damy_theme") as "light" | "dark" | null) : null;
    if (stored) { setTheme(stored); document.documentElement.setAttribute("data-theme", stored); }
  }, []);

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("damy_theme", next);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
        setTimeout(() => searchRef.current?.focus(), 50);
      }
      if (e.key === "Escape") setPaletteOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!query || query.length < 2) { setResults(null); return; }
    const t = setTimeout(async () => {
      const res = await api.get("/search", { params: { q: query } });
      setResults(res.data.data);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  async function loadNotifications() {
    const res = await api.get("/notifications");
    setNotifs(res.data.data.notifications);
    setUnreadCount(res.data.data.unreadCount);
  }

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  const searchGroups = results
    ? Object.entries(results).filter(([, items]) => items.length > 0)
    : [];

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5">
      <button
        onClick={() => setPaletteOpen(true)}
        className="flex w-72 items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-1.5 text-sm text-[var(--color-text-faint)] hover:border-[var(--color-accent)]"
      >
        <Search size={14} />
        <span className="flex-1 text-left">Search anything...</span>
        <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px]">⌘K</kbd>
      </button>

      <div className="flex items-center gap-2">
        <button onClick={toggleTheme} aria-label="Toggle theme" className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]">
          {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
        </button>

        <div className="relative">
          <button onClick={() => { setNotifOpen((o) => !o); setUserMenuOpen(false); }} aria-label="Notifications" className="relative rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)]">
            <Bell size={16} />
            {unreadCount > 0 && <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-danger)] text-[9px] font-bold text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}
          </button>
          {notifOpen && (
            <div className="absolute right-0 z-40 mt-2 w-80 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg">
              <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-2.5">
                <span className="text-sm font-semibold">Notifications</span>
                {unreadCount > 0 && (
                  <button onClick={async () => { await api.post("/notifications/read-all"); loadNotifications(); }} className="text-xs text-[var(--color-accent)] hover:underline">
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifs.length === 0 && <p className="px-4 py-6 text-center text-sm text-[var(--color-text-faint)]">No notifications yet</p>}
                {notifs.map((n) => (
                  <button
                    key={n.id}
                    onClick={async () => { await api.post(`/notifications/${n.id}/read`); loadNotifications(); if (n.link) router.push(n.link); setNotifOpen(false); }}
                    className={`block w-full border-b border-[var(--color-border)] px-4 py-2.5 text-left last:border-0 hover:bg-[var(--color-surface-alt)] ${!n.is_read ? "bg-[var(--color-accent-soft)]/40" : ""}`}
                  >
                    <p className="text-sm font-medium">{n.title}</p>
                    {n.message && <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">{n.message}</p>}
                    <p className="mt-1 text-[10px] text-[var(--color-text-faint)]">{formatDateTime(n.created_at)}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button onClick={() => { setUserMenuOpen((o) => !o); setNotifOpen(false); }} className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 hover:bg-[var(--color-surface-alt)]">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-xs font-semibold text-[var(--color-accent)]">
              {user?.fullName?.charAt(0) || "?"}
            </div>
            <span className="text-sm">{user?.fullName}</span>
            <ChevronDown size={14} className="text-[var(--color-text-faint)]" />
          </button>
          {userMenuOpen && (
            <div className="absolute right-0 z-40 mt-2 w-56 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg">
              <div className="border-b border-[var(--color-border)] px-4 py-3">
                <p className="text-sm font-medium">{user?.fullName}</p>
                <p className="text-xs text-[var(--color-text-muted)]">{user?.email}</p>
                <p className="mt-1 text-xs capitalize text-[var(--color-accent)]">{user?.role?.replace(/_/g, " ")}</p>
              </div>
              <button onClick={() => { router.push("/settings/profile"); setUserMenuOpen(false); }} className="block w-full px-4 py-2 text-left text-sm hover:bg-[var(--color-surface-alt)]">
                Profile & password
              </button>
              <button onClick={logout} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]">
                <LogOut size={14} /> Log out
              </button>
            </div>
          )}
        </div>
      </div>

      {paletteOpen && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/40 pt-[12vh]" onClick={() => setPaletteOpen(false)}>
          <div className="w-full max-w-xl rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-[var(--color-border)] px-4 py-3">
              <Search size={16} className="text-[var(--color-text-faint)]" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search customers, vendors, products, invoices, purchase orders..."
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--color-text-faint)]"
              />
              <kbd className="rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-faint)]">ESC</kbd>
            </div>
            <div className="max-h-96 overflow-y-auto p-2">
              {query.length < 2 && <p className="px-3 py-8 text-center text-sm text-[var(--color-text-faint)]">Type at least 2 characters to search</p>}
              {query.length >= 2 && searchGroups.length === 0 && <p className="px-3 py-8 text-center text-sm text-[var(--color-text-faint)]">No results for &ldquo;{query}&rdquo;</p>}
              {searchGroups.map(([group, items]) => (
                <div key={group} className="mb-2">
                  <p className="px-2 py-1 text-xs font-semibold uppercase text-[var(--color-text-faint)]">{group}</p>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => { setPaletteOpen(false); setQuery(""); router.push(routeFor(group, item.id)); }}
                      className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-alt)]"
                    >
                      <span>{String(item.name || item.company_name || item.invoice_number || item.po_number || item.id)}</span>
                      {"customer_code" in item || "vendor_code" in item || "sku" in item ? (
                        <span className="text-xs text-[var(--color-text-faint)]">{String(item.customer_code || item.vendor_code || item.sku)}</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function routeFor(group: string, id: string) {
  switch (group) {
    case "customers": return `/sales/customers/${id}`;
    case "vendors": return `/purchase/vendors/${id}`;
    case "products": return `/inventory/products/${id}`;
    case "invoices": return `/sales/invoices/${id}`;
    case "purchaseOrders": return `/purchase/orders/${id}`;
    default: return "/dashboard";
  }
}
