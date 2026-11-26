import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { postJournalEntry } from "../services/accounting";
import { writeAudit } from "../services/audit";
import { z } from "zod";

export async function listAccounts(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const r = await pool.query(`SELECT * FROM accounts WHERE organization_id = $1 ORDER BY code ASC`, [req.user!.organizationId]);
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

const accountSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(150),
  accountType: z.enum(["asset", "liability", "equity", "revenue", "expense"]),
  parentId: z.string().uuid().optional().nullable(),
});

export async function createAccount(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = accountSchema.parse(req.body);
    const r = await pool.query(
      `INSERT INTO accounts (organization_id, code, name, account_type, parent_id) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user!.organizationId, body.code, body.name, body.accountType, body.parentId || null]
    );
    return ok(res, r.rows[0], "Account created", 201);
  } catch (err) { next(err); }
}

/** General ledger for a single account: every journal line posted to it. */
export async function generalLedger(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const { accountId, from, to } = req.query as { accountId?: string; from?: string; to?: string };
    const conditions = ["je.organization_id = $1"];
    const values: unknown[] = [organizationId];
    if (accountId) { values.push(accountId); conditions.push(`jei.account_id = $${values.length}`); }
    if (from) { values.push(from); conditions.push(`je.entry_date >= $${values.length}`); }
    if (to) { values.push(to); conditions.push(`je.entry_date <= $${values.length}`); }
    const r = await pool.query(
      `SELECT je.entry_date, je.entry_number, je.description, a.code AS account_code, a.name AS account_name, jei.debit, jei.credit
       FROM journal_entry_items jei
       JOIN journal_entries je ON je.id = jei.journal_entry_id
       JOIN accounts a ON a.id = jei.account_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY je.entry_date ASC, je.entry_number ASC`,
      values
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

/** Trial balance: sum of debits/credits per account. Must always balance (a real assertion of double-entry integrity). */
export async function trialBalance(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const { from, to } = req.query as { from?: string; to?: string };
    const conditions = ["je.organization_id = $1"];
    const values: unknown[] = [organizationId];
    if (from) { values.push(from); conditions.push(`je.entry_date >= $${values.length}`); }
    if (to) { values.push(to); conditions.push(`je.entry_date <= $${values.length}`); }
    const r = await pool.query(
      `SELECT a.code, a.name, a.account_type, COALESCE(SUM(jei.debit),0) AS total_debit, COALESCE(SUM(jei.credit),0) AS total_credit
       FROM accounts a
       LEFT JOIN journal_entry_items jei ON jei.account_id = a.id
       LEFT JOIN journal_entries je ON je.id = jei.journal_entry_id AND ${conditions.join(" AND ")}
       WHERE a.organization_id = $1
       GROUP BY a.id ORDER BY a.code ASC`,
      values
    );
    const totalDebit = r.rows.reduce((s, row) => s + Number(row.total_debit), 0);
    const totalCredit = r.rows.reduce((s, row) => s + Number(row.total_credit), 0);
    return ok(res, { accounts: r.rows, totalDebit: Math.round(totalDebit * 100) / 100, totalCredit: Math.round(totalCredit * 100) / 100, isBalanced: Math.abs(totalDebit - totalCredit) < 0.01 });
  } catch (err) { next(err); }
}

/** Profit & Loss (Income Statement): revenue - expenses over a period, from actual posted journal entries. */
export async function profitAndLoss(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const { from, to } = req.query as { from?: string; to?: string };
    const dateFrom = from || "1970-01-01";
    const dateTo = to || new Date().toISOString().slice(0, 10);

    const revenueRes = await pool.query(
      `SELECT a.name, COALESCE(SUM(jei.credit) - SUM(jei.debit), 0) AS amount
       FROM accounts a JOIN journal_entry_items jei ON jei.account_id = a.id JOIN journal_entries je ON je.id = jei.journal_entry_id
       WHERE a.organization_id = $1 AND a.account_type = 'revenue' AND je.entry_date BETWEEN $2 AND $3
       GROUP BY a.id, a.name ORDER BY a.name`,
      [organizationId, dateFrom, dateTo]
    );
    const expenseRes = await pool.query(
      `SELECT a.name, COALESCE(SUM(jei.debit) - SUM(jei.credit), 0) AS amount
       FROM accounts a JOIN journal_entry_items jei ON jei.account_id = a.id JOIN journal_entries je ON je.id = jei.journal_entry_id
       WHERE a.organization_id = $1 AND a.account_type = 'expense' AND je.entry_date BETWEEN $2 AND $3
       GROUP BY a.id, a.name ORDER BY a.name`,
      [organizationId, dateFrom, dateTo]
    );
    const totalRevenue = revenueRes.rows.reduce((s, r) => s + Number(r.amount), 0);
    const totalExpense = expenseRes.rows.reduce((s, r) => s + Number(r.amount), 0);
    return ok(res, {
      period: { from: dateFrom, to: dateTo },
      revenue: revenueRes.rows, expenses: expenseRes.rows,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      totalExpense: Math.round(totalExpense * 100) / 100,
      netProfit: Math.round((totalRevenue - totalExpense) * 100) / 100,
    });
  } catch (err) { next(err); }
}

/** Balance Sheet: assets = liabilities + equity, as of a point in time. */
export async function balanceSheet(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const asOf = (req.query.asOf as string) || new Date().toISOString().slice(0, 10);
    async function sumByType(type: string, sign: 1 | -1) {
      const r = await pool.query(
        `SELECT a.name, (SUM(jei.debit) - SUM(jei.credit)) * $4 AS balance
         FROM accounts a JOIN journal_entry_items jei ON jei.account_id = a.id JOIN journal_entries je ON je.id = jei.journal_entry_id
         WHERE a.organization_id = $1 AND a.account_type = $2 AND je.entry_date <= $3
         GROUP BY a.id, a.name HAVING (SUM(jei.debit) - SUM(jei.credit)) != 0 ORDER BY a.name`,
        [organizationId, type, asOf, sign]
      );
      return r.rows;
    }
    const assets = await sumByType("asset", 1);
    const liabilities = await sumByType("liability", -1);
    const equity = await sumByType("equity", -1);
    // retained earnings = net profit to date, rolled into equity for a balanced sheet
    const plRes = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN a.account_type = 'revenue' THEN jei.credit - jei.debit ELSE 0 END), 0) -
         COALESCE(SUM(CASE WHEN a.account_type = 'expense' THEN jei.debit - jei.credit ELSE 0 END), 0) AS retained_earnings
       FROM accounts a JOIN journal_entry_items jei ON jei.account_id = a.id JOIN journal_entries je ON je.id = jei.journal_entry_id
       WHERE a.organization_id = $1 AND je.entry_date <= $2`,
      [organizationId, asOf]
    );
    const retainedEarnings = Math.round(Number(plRes.rows[0].retained_earnings) * 100) / 100;
    const totalAssets = Math.round(assets.reduce((s, a) => s + Number(a.balance), 0) * 100) / 100;
    const totalLiabilities = Math.round(liabilities.reduce((s, a) => s + Number(a.balance), 0) * 100) / 100;
    const totalEquity = Math.round((equity.reduce((s, a) => s + Number(a.balance), 0) + retainedEarnings) * 100) / 100;
    return ok(res, {
      asOf, assets, liabilities, equity: [...equity, { name: "Retained Earnings (Current)", balance: retainedEarnings }],
      totalAssets, totalLiabilities, totalEquity,
      isBalanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.5,
    });
  } catch (err) { next(err); }
}

export async function receivablesAging(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const r = await pool.query(
      `SELECT i.invoice_number, c.name AS customer_name, i.due_date, i.balance_due,
              GREATEST(0, CURRENT_DATE - i.due_date) AS days_overdue,
              CASE
                WHEN CURRENT_DATE - i.due_date <= 0 THEN 'current'
                WHEN CURRENT_DATE - i.due_date <= 30 THEN '1-30'
                WHEN CURRENT_DATE - i.due_date <= 60 THEN '31-60'
                WHEN CURRENT_DATE - i.due_date <= 90 THEN '61-90'
                ELSE '90+'
              END AS bucket
       FROM invoices i JOIN customers c ON c.id = i.customer_id
       WHERE i.organization_id = $1 AND i.balance_due > 0 AND i.status NOT IN ('cancelled') AND i.deleted_at IS NULL
       ORDER BY i.due_date ASC`,
      [organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

export async function payablesAging(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const r = await pool.query(
      `SELECT pi.invoice_number, v.company_name AS vendor_name, pi.due_date, pi.balance_due,
              GREATEST(0, CURRENT_DATE - pi.due_date) AS days_overdue,
              CASE
                WHEN CURRENT_DATE - pi.due_date <= 0 THEN 'current'
                WHEN CURRENT_DATE - pi.due_date <= 30 THEN '1-30'
                WHEN CURRENT_DATE - pi.due_date <= 60 THEN '31-60'
                WHEN CURRENT_DATE - pi.due_date <= 90 THEN '61-90'
                ELSE '90+'
              END AS bucket
       FROM purchase_invoices pi JOIN vendors v ON v.id = pi.vendor_id
       WHERE pi.organization_id = $1 AND pi.balance_due > 0 AND pi.status NOT IN ('cancelled') AND pi.deleted_at IS NULL
       ORDER BY pi.due_date ASC`,
      [organizationId]
    );
    return ok(res, r.rows);
  } catch (err) { next(err); }
}

const manualJournalSchema = z.object({
  entryDate: z.string().optional(),
  description: z.string().min(1),
  lines: z.array(z.object({ accountId: z.string().uuid(), debit: z.number().min(0).default(0), credit: z.number().min(0).default(0) })).min(2),
});

/** Manual journal entry — for adjustments not covered by an automated workflow. Must balance. */
export async function createManualJournalEntry(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = manualJournalSchema.parse(req.body);
    const totalDebit = body.lines.reduce((s, l) => s + l.debit, 0);
    const totalCredit = body.lines.reduce((s, l) => s + l.credit, 0);
    if (Math.abs(totalDebit - totalCredit) > 0.005) {
      throw Errors.validation(`Journal entry does not balance: debit ${totalDebit} vs credit ${totalCredit}`);
    }
    const result = await withTransaction(async (client) => {
      const { nextDocumentNumber } = await import("../services/numbering");
      const entryNumber = await nextDocumentNumber(client, organizationId, "journal_entry");
      const entryRes = await client.query(
        `INSERT INTO journal_entries (organization_id, entry_number, entry_date, reference_type, description, created_by)
         VALUES ($1,$2,COALESCE($3,CURRENT_DATE),'manual',$4,$5) RETURNING *`,
        [organizationId, entryNumber, body.entryDate || null, body.description, userId]
      );
      for (const line of body.lines) {
        if (line.debit === 0 && line.credit === 0) continue;
        await client.query(`INSERT INTO journal_entry_items (journal_entry_id, account_id, debit, credit) VALUES ($1,$2,$3,$4)`, [entryRes.rows[0].id, line.accountId, line.debit, line.credit]);
      }
      await writeAudit({ organizationId, userId, action: "journal_entry.create_manual", module: "accounting", entity: "journal_entry", entityId: entryRes.rows[0].id, newValue: entryRes.rows[0] }, client);
      return entryRes.rows[0];
    });
    return ok(res, result, "Manual journal entry posted", 201);
  } catch (err) { next(err); }
}
