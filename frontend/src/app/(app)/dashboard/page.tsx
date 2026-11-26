"use client";
import { useEffect, useState, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar } from "recharts";
import { TrendingUp, TrendingDown, Wallet, Package, AlertTriangle, Clock, ShoppingCart, Briefcase } from "lucide-react";
import { api } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, Select, StatusBadge, LoadingBlock } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import Link from "next/link";

const RANGE_OPTIONS = [
  { value: "today", label: "Today" }, { value: "yesterday", label: "Yesterday" },
  { value: "last7days", label: "Last 7 Days" }, { value: "last30days", label: "Last 30 Days" },
  { value: "thisMonth", label: "This Month" }, { value: "lastMonth", label: "Last Month" },
  { value: "thisQuarter", label: "This Quarter" }, { value: "thisYear", label: "This Year" },
];

const PIE_COLORS = ["#3454d1", "#5b7cf0", "#8aa3f5", "#a3620b", "#157f4a", "#c22a3e", "#2f6fa8"];

interface Cards {
  totalSales: number; salesCount: number; totalPurchases: number; purchaseCount: number;
  revenue: number; expenses: number; netProfit: number; outstandingReceivables: number;
  outstandingPayables: number; totalInventoryValue: number; lowStockItems: number; pendingApprovals: number;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [range, setRange] = useState("last30days");
  const [cards, setCards] = useState<Cards | null>(null);
  const [trend, setTrend] = useState<{ date: string; sales: string; purchases: string }[]>([]);
  const [categoryData, setCategoryData] = useState<{ category: string; total: string }[]>([]);
  const [topProducts, setTopProducts] = useState<{ name: string; quantity_sold: string; revenue: string }[]>([]);
  const [activity, setActivity] = useState<{
    recentSales: { id: string; invoice_number: string; total: string; status: string; customer_name: string; invoice_date: string }[];
    recentPurchases: { id: string; po_number: string; total: string; status: string; vendor_name: string; order_date: string }[];
    recentPayments: { id: string; payment_number: string; amount: string; payment_direction: string; party: string; payment_date: string }[];
    lowStockAlerts: { id: string; name: string; sku: string; current_stock: string; min_stock_level: string }[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [summaryRes, trendRes, catRes, topRes, activityRes] = await Promise.all([
      api.get("/dashboard/summary", { params: { range } }),
      api.get("/dashboard/sales-trend", { params: { days: 30 } }),
      api.get("/dashboard/sales-by-category"),
      api.get("/dashboard/top-products"),
      api.get("/dashboard/recent-activity"),
    ]);
    setCards(summaryRes.data.data.cards);
    setTrend(trendRes.data.data);
    setCategoryData(catRes.data.data);
    setTopProducts(topRes.data.data);
    setActivity(activityRes.data.data);
    setLoading(false);
  }, [range]);

  useEffect(() => { load(); }, [load]);

  if (loading || !cards) return <LoadingBlock />;

  const currency = user?.organization?.currency || "INR";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Welcome back, {user?.fullName?.split(" ")[0]}</h1>
          <p className="text-sm text-[var(--color-text-muted)]">{user?.organization?.name} — here&apos;s what&apos;s happening.</p>
        </div>
        <Select value={range} onChange={(e) => setRange(e.target.value)} className="w-44">
          {RANGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        <StatCard icon={<ShoppingCart size={16} />} label="Total Sales" value={formatCurrency(cards.totalSales, currency)} sub={`${cards.salesCount} invoices`} />
        <StatCard icon={<Briefcase size={16} />} label="Total Purchases" value={formatCurrency(cards.totalPurchases, currency)} sub={`${cards.purchaseCount} bills`} />
        <StatCard icon={cards.netProfit >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />} label="Net Profit" value={formatCurrency(cards.netProfit, currency)} tone={cards.netProfit >= 0 ? "success" : "danger"} sub={`Revenue ${formatCurrency(cards.revenue, currency)}`} />
        <StatCard icon={<Wallet size={16} />} label="Outstanding Receivables" value={formatCurrency(cards.outstandingReceivables, currency)} tone="warning" />
        <StatCard icon={<Wallet size={16} />} label="Outstanding Payables" value={formatCurrency(cards.outstandingPayables, currency)} tone="warning" />
        <StatCard icon={<Package size={16} />} label="Inventory Value" value={formatCurrency(cards.totalInventoryValue, currency)} />
        <StatCard icon={<AlertTriangle size={16} />} label="Low Stock Items" value={String(cards.lowStockItems)} tone={cards.lowStockItems > 0 ? "danger" : "success"} />
        <StatCard icon={<Clock size={16} />} label="Pending Approvals" value={String(cards.pendingApprovals)} tone={cards.pendingApprovals > 0 ? "warning" : "success"} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="border-b border-[var(--color-border)] px-5 py-4">
            <h3 className="text-sm font-semibold">Sales vs Purchases — Last 30 Days</h3>
          </div>
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="date" tickFormatter={(d) => formatDate(d).replace(/,.*/, "")} fontSize={11} stroke="var(--color-text-faint)" />
                <YAxis fontSize={11} stroke="var(--color-text-faint)" />
                <Tooltip formatter={(v) => formatCurrency(Number(v), currency)} labelFormatter={(d) => formatDate(d as string)} />
                <Line type="monotone" dataKey="sales" stroke="#3454d1" strokeWidth={2} dot={false} name="Sales" />
                <Line type="monotone" dataKey="purchases" stroke="#c22a3e" strokeWidth={2} dot={false} name="Purchases" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="border-b border-[var(--color-border)] px-5 py-4">
            <h3 className="text-sm font-semibold">Sales by Category</h3>
          </div>
          <div className="h-72 p-4">
            {categoryData.length === 0 ? <p className="pt-16 text-center text-sm text-[var(--color-text-faint)]">No sales data yet</p> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} dataKey="total" nameKey="category" innerRadius={50} outerRadius={80} paddingAngle={2}>
                    {categoryData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatCurrency(Number(v), currency)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <div className="border-b border-[var(--color-border)] px-5 py-4"><h3 className="text-sm font-semibold">Top Products by Revenue</h3></div>
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topProducts.slice(0, 6)} layout="vertical" margin={{ left: 10 }}>
                <XAxis type="number" fontSize={10} stroke="var(--color-text-faint)" />
                <YAxis type="category" dataKey="name" width={110} fontSize={10} stroke="var(--color-text-faint)" />
                <Tooltip formatter={(v) => formatCurrency(Number(v), currency)} />
                <Bar dataKey="revenue" fill="#3454d1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
            <h3 className="text-sm font-semibold">Recent Sales</h3>
            <Link href="/sales/invoices" className="text-xs text-[var(--color-accent)] hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-[var(--color-border)]">
            {activity?.recentSales.slice(0, 6).map((s) => (
              <Link key={s.id} href={`/sales/invoices/${s.id}`} className="flex items-center justify-between px-5 py-2.5 text-sm hover:bg-[var(--color-surface-alt)]">
                <div>
                  <p className="font-medium">{s.invoice_number}</p>
                  <p className="text-xs text-[var(--color-text-faint)]">{s.customer_name}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono-nums">{formatCurrency(s.total, currency)}</p>
                  <StatusBadge status={s.status} />
                </div>
              </Link>
            ))}
            {activity?.recentSales.length === 0 && <p className="px-5 py-6 text-center text-sm text-[var(--color-text-faint)]">No sales yet</p>}
          </div>
        </Card>

        <Card>
          <div className="border-b border-[var(--color-border)] px-5 py-4"><h3 className="text-sm font-semibold">Low Stock Alerts</h3></div>
          <div className="divide-y divide-[var(--color-border)]">
            {activity?.lowStockAlerts.length === 0 && <p className="px-5 py-6 text-center text-sm text-[var(--color-text-faint)]">All stock levels healthy</p>}
            {activity?.lowStockAlerts.map((p) => (
              <Link key={p.id} href={`/inventory/products/${p.id}`} className="flex items-center justify-between px-5 py-2.5 text-sm hover:bg-[var(--color-surface-alt)]">
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-xs text-[var(--color-text-faint)]">{p.sku}</p>
                </div>
                <StatusBadge status="warning" />
                <span className="font-mono-nums text-xs">{p.current_stock} / min {p.min_stock_level}</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string; sub?: string; tone?: "success" | "danger" | "warning" }) {
  const toneColor = tone === "success" ? "text-[var(--color-success)]" : tone === "danger" ? "text-[var(--color-danger)]" : tone === "warning" ? "text-[var(--color-warning)]" : "text-[var(--color-text)]";
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-[var(--color-text-faint)]">{icon}<span className="text-xs font-medium uppercase tracking-wide">{label}</span></div>
      <p className={`mt-2 font-mono-nums text-xl font-semibold ${toneColor}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--color-text-faint)]">{sub}</p>}
    </Card>
  );
}
