import { Response, NextFunction } from "express";
import { pool, withTransaction } from "../lib/db";
import { AuthedRequest } from "../types";
import { ok, Errors } from "../utils/response";
import { parseListParams, paginationMeta } from "../utils/listQuery";
import { expenseSchema } from "../validators/documents";
import { nextDocumentNumber } from "../services/numbering";
import { postJournalEntry } from "../services/accounting";
import { writeAudit } from "../services/audit";
import { createNotification } from "../services/notifications";

export async function list(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId } = req.user!;
    const params = parseListParams(req, { allowedSort: ["created_at", "expense_date", "amount"], defaultSort: "created_at" });
    const conditions = ["e.organization_id = $1"];
    const values: unknown[] = [organizationId];
    if (req.query.status) { values.push(req.query.status); conditions.push(`e.status = $${values.length}`); }
    const where = conditions.join(" AND ");
    const totalRes = await pool.query(`SELECT COUNT(*) FROM expenses e WHERE ${where}`, values);
    values.push(params.pageSize, params.offset);
    const rowsRes = await pool.query(
      `SELECT e.*, ec.name AS category_name, u.full_name AS submitted_by_name FROM expenses e
       LEFT JOIN expense_categories ec ON ec.id = e.category_id JOIN users u ON u.id = e.submitted_by
       WHERE ${where} ORDER BY e.${params.sortBy} ${params.sortDir} LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return ok(res, rowsRes.rows, "OK", 200, paginationMeta(params.page, params.pageSize, parseInt(totalRes.rows[0].count, 10)));
  } catch (err) { next(err); }
}

export async function create(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const body = expenseSchema.parse(req.body);
    const result = await withTransaction(async (client) => {
      const number = await nextDocumentNumber(client, organizationId, "expense");
      const r = await client.query(
        `INSERT INTO expenses (organization_id, expense_number, category_id, submitted_by, amount, expense_date, description, receipt_url)
         VALUES ($1,$2,$3,$4,$5,COALESCE($6,CURRENT_DATE),$7,$8) RETURNING *`,
        [organizationId, number, body.categoryId || null, userId, body.amount, body.expenseDate || null, body.description || null, body.receiptUrl || null]
      );
      await writeAudit({ organizationId, userId, action: "expense.submit", module: "purchase", entity: "expense", entityId: r.rows[0].id, newValue: r.rows[0] }, client);
      return r.rows[0];
    });
    await createNotification({ organizationId, type: "expense_submitted", title: "New expense claim", message: `${req.user!.fullName} submitted an expense of ₹${body.amount}`, link: "/purchase/expenses" });
    return ok(res, result, "Expense claim submitted", 201);
  } catch (err) { next(err); }
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ["manager_approved", "rejected"],
  manager_approved: ["approved", "rejected"],
  approved: ["paid"],
  rejected: [], paid: [],
};

/** Approves or rejects an expense at whatever stage it's currently in. Posts the accounting
 *  entry (Debit Operating Expense, Credit Accounts Payable) only at final approval. */
export async function updateStatus(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { organizationId, id: userId } = req.user!;
    const { status, rejectionReason } = req.body as { status: string; rejectionReason?: string };
    const result = await withTransaction(async (client) => {
      const existing = await client.query(`SELECT * FROM expenses WHERE id = $1 AND organization_id = $2 FOR UPDATE`, [req.params.id, organizationId]);
      if (existing.rowCount === 0) throw Errors.notFound("Expense not found");
      const expense = existing.rows[0];
      if (!VALID_TRANSITIONS[expense.status]?.includes(status)) {
        throw Errors.businessRule(`Cannot transition expense from '${expense.status}' to '${status}'`);
      }
      if (expense.submitted_by === userId && status !== "rejected") {
        throw Errors.forbidden("You cannot approve your own expense claim");
      }

      let journalEntryId = expense.journal_entry_id;
      if (status === "approved") {
        journalEntryId = await postJournalEntry(client, {
          organizationId, referenceType: "expense", referenceId: expense.id, description: `Expense ${expense.expense_number}`, userId,
          lines: [
            { systemKey: "operating_expense", debit: Number(expense.amount), description: "Approved expense" },
            { systemKey: "accounts_payable", credit: Number(expense.amount), description: "Payable to employee" },
          ],
        });
      }

      const r = await client.query(
        `UPDATE expenses SET status = $1, approved_by = $2, approved_at = CASE WHEN $1 IN ('approved','manager_approved') THEN now() ELSE approved_at END,
           rejection_reason = $3, journal_entry_id = $4 WHERE id = $5 RETURNING *`,
        [status, userId, rejectionReason || null, journalEntryId, expense.id]
      );
      await writeAudit({ organizationId, userId, action: `expense.${status}`, module: "purchase", entity: "expense", entityId: expense.id, oldValue: { status: expense.status }, newValue: { status } }, client);
      return r.rows[0];
    });
    return ok(res, result, `Expense ${status.replace("_", " ")}`);
  } catch (err) { next(err); }
}
