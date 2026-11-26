import { Response, NextFunction } from "express";
import { pool } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok } from "../utils/response";

function resolveDateRange(rangeKey: string, customFrom?: string, customTo?: string) {
  const today = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  let from: Date, to: Date = startOfDay(today);
  switch (rangeKey) {
    case "yesterday": { const y = new Date(today); y.setDate(y.getDate() - 1); from = startOfDay(y); to = startOfDay(y); break; }
    case "last7days": from = new Date(today); from.setDate(from.getDate() - 6); break;
    case "last30days": from = new Date(today); from.setDate(from.getDate() - 29); break;
    case "thisMonth": from = new Date(today.getFullYear(), today.getMonth(), 1); break;
    case "lastMonth": { from = new Date(today.getFullYear(), today.getMonth() - 1, 1); to = new Date(today.getFullYear(), today.getMonth(), 0); break; }
    case "thisQuarter": { const q = Math.floor(today.getMonth() / 3); from = new Date(today.getFullYear(), q * 3, 1); break; }
    case "thisYear": from = new Date(today.getFullYear(), 0, 1); break;
    case "custom": from = customFrom ? new Date(customFrom) : new Date(today.getFullYear(), 0, 1); to = customTo ? new Date(customTo) : to; break;
    case "today": default: from = startOfDay(today); break;
  }
  return { from: fmt(from), to: fmt(to) };
}

export async function summary(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const range = (req.query.range as string) || "last30days";
    const { from, to } = resolveDateRange(range, req.query.from as string, req.query.to as string);

    const [salesRes, purchaseRes, receivablesRes, payablesRes, inventoryValueRes, lowStockRes, employeesPlaceholder, pendingApprovalsRes] = await Promise.all([
      pool.query(`SELECT COALESCE(SUM(total),0) AS total, COUNT(*) AS count FROM invoices WHERE organization_id=$1 AND invoice_date BETWEEN $2 AND $3 AND status != 'cancelled' AND deleted_at IS NULL`, [organizationId, from, to]),
      pool.query(`SELECT COALESCE(SUM(total),0) AS total, COUNT(*) AS count FROM purchase_invoices WHERE organization_id=$1 AND invoice_date BETWEEN $2 AND $3 AND status != 'cancelled' AND deleted_at IS NULL`, [organizationId, from, to]),
      pool.query(`SELECT COALESCE(SUM(balance_due),0) AS total FROM invoices WHERE organization_id=$1 AND status NOT IN ('cancelled','draft') AND deleted_at IS NULL`, [organizationId]),
      pool.query(`SELECT COALESCE(SUM(balance_due),0) AS total FROM purchase_invoices WHERE organization_id=$1 AND status NOT IN ('cancelled','draft') AND deleted_at IS NULL`, [organizationId]),
      pool.query(`SELECT COALESCE(SUM(inv.quantity * p.cost_price),0) AS total FROM inventory inv JOIN products p ON p.id = inv.product_id WHERE p.organization_id = $1`, [organizationId]),
      pool.query(`SELECT COUNT(*) AS count FROM (SELECT p.id FROM products p LEFT JOIN inventory inv ON inv.product_id = p.id WHERE p.organization_id=$1 AND p.deleted_at IS NULL GROUP BY p.id, p.min_stock_level HAVING COALESCE(SUM(inv.quantity),0) <= p.min_stock_level) sub`, [organizationId]),
      Promise.resolve({ rows: [{ count: 0 }] }),
      pool.query(`SELECT COUNT(*) AS count FROM expenses WHERE organization_id=$1 AND status IN ('pending','manager_approved')`, [organizationId]),
    ]);

    const plRes = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN a.account_type = 'revenue' THEN jei.credit - jei.debit ELSE 0 END), 0) AS revenue,
         COALESCE(SUM(CASE WHEN a.account_type = 'expense' THEN jei.debit - jei.credit ELSE 0 END), 0) AS expense
       FROM accounts a JOIN journal_entry_items jei ON jei.account_id = a.id JOIN journal_entries je ON je.id = jei.journal_entry_id
       WHERE a.organization_id = $1 AND je.entry_date BETWEEN $2 AND $3`,
      [organizationId, from, to]
    );
    const revenue = Number(plRes.rows[0].revenue);
    const expense = Number(plRes.rows[0].expense);

    return ok(res, {
      range: { key: range, from, to },
      cards: {
        totalSales: Number(salesRes.rows[0].total), salesCount: Number(salesRes.rows[0].count),
        totalPurchases: Number(purchaseRes.rows[0].total), purchaseCount: Number(purchaseRes.rows[0].count),
        revenue, expenses: expense, netProfit: Math.round((revenue - expense) * 100) / 100,
        outstandingReceivables: Number(receivablesRes.rows[0].total),
        outstandingPayables: Number(payablesRes.rows[0].total),
        totalInventoryValue: Number(inventoryValueRes.rows[0].total),
        lowStockItems: Number(lowStockRes.rows[0].count),
        pendingApprovals: Number(pendingApprovalsRes.rows[0].count),
      },
    });
  } catch (err) { next(err); }
}

export async function salesTrend(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const days = Math.min(365, parseInt((req.query.days as string) || "30", 10));
    const r = await pool.query(
      `SELECT d::date AS date,
        COALESCE((SELECT SUM(total) FROM invoices WHERE organization_id = $1 AND invoice_date = d::date AND status != 'cancelled' AND deleted_at IS NULL), 0) AS sales,
        COALESCE((SELECT SUM(total) FROM purchase_invoices WHERE organization_id = $1 AND invoice_date = d::date AND status != 'cancelled' AND deleted_at IS NULL), 0) AS purchases
       FROM generate_series(CURRENT_DATE - ($2::int - 1), CURRENT_DATE, interval '1 day') d
       ORDER BY d ASC`,
      [organizationId, days]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

export async function salesByCategory(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const r = await pool.query(
      `SELECT COALESCE(c.name, 'Uncategorized') AS category, SUM(ii.line_total) AS total
       FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id JOIN products p ON p.id = ii.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE i.organization_id = $1 AND i.status != 'cancelled' AND i.deleted_at IS NULL
       GROUP BY c.name ORDER BY total DESC LIMIT 10`,
      [organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

export async function topProducts(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const r = await pool.query(
      `SELECT p.name, p.sku, SUM(ii.quantity) AS quantity_sold, SUM(ii.line_total) AS revenue
       FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id JOIN products p ON p.id = ii.product_id
       WHERE i.organization_id = $1 AND i.status != 'cancelled' AND i.deleted_at IS NULL
       GROUP BY p.id, p.name, p.sku ORDER BY revenue DESC LIMIT 10`,
      [organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

export async function recentActivity(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const [recentSales, recentPurchases, recentPayments, lowStock] = await Promise.all([
      pool.query(`SELECT i.id, i.invoice_number, i.total, i.status, i.invoice_date, c.name AS customer_name FROM invoices i JOIN customers c ON c.id=i.customer_id WHERE i.organization_id=$1 AND i.deleted_at IS NULL ORDER BY i.created_at DESC LIMIT 8`, [organizationId]),
      pool.query(`SELECT po.id, po.po_number, po.total, po.status, po.order_date, v.company_name AS vendor_name FROM purchase_orders po JOIN vendors v ON v.id=po.vendor_id WHERE po.organization_id=$1 AND po.deleted_at IS NULL ORDER BY po.created_at DESC LIMIT 8`, [organizationId]),
      pool.query(`SELECT p.id, p.payment_number, p.amount, p.payment_direction, p.payment_date, COALESCE(c.name, v.company_name) AS party FROM payments p LEFT JOIN customers c ON c.id=p.customer_id LEFT JOIN vendors v ON v.id=p.vendor_id WHERE p.organization_id=$1 ORDER BY p.created_at DESC LIMIT 8`, [organizationId]),
      pool.query(`SELECT p.id, p.name, p.sku, p.min_stock_level, COALESCE(SUM(inv.quantity),0) AS current_stock FROM products p LEFT JOIN inventory inv ON inv.product_id=p.id WHERE p.organization_id=$1 AND p.deleted_at IS NULL GROUP BY p.id HAVING COALESCE(SUM(inv.quantity),0) <= p.min_stock_level ORDER BY current_stock ASC LIMIT 8`, [organizationId]),
    ]);
    return ok(res, {
      recentSales: recentSales.rows, recentPurchases: recentPurchases.rows,
      recentPayments: recentPayments.rows, lowStockAlerts: lowStock.rows,
    });
  } catch (err) { next(err); }
}
