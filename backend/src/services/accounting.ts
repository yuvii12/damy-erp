import { PoolClient } from "pg";
import { nextDocumentNumber } from "./numbering";
import { Errors } from "../utils/response";

export interface JournalLine {
  systemKey: string; // resolved to accounts.system_key for this org
  debit?: number;
  credit?: number;
  description?: string;
}

/** Ensures the organization's default chart-of-accounts system accounts exist (idempotent). */
export async function ensureDefaultAccounts(client: PoolClient, organizationId: string) {
  const defaults: { code: string; name: string; type: string; systemKey: string }[] = [
    { code: "1000", name: "Cash", type: "asset", systemKey: "cash" },
    { code: "1010", name: "Bank", type: "asset", systemKey: "bank" },
    { code: "1100", name: "Accounts Receivable", type: "asset", systemKey: "accounts_receivable" },
    { code: "1200", name: "Inventory", type: "asset", systemKey: "inventory" },
    { code: "2000", name: "Accounts Payable", type: "liability", systemKey: "accounts_payable" },
    { code: "2100", name: "Tax Payable", type: "liability", systemKey: "tax_payable" },
    { code: "2200", name: "Tax Receivable / Input Credit", type: "asset", systemKey: "tax_input_credit" },
    { code: "3000", name: "Owner's Equity", type: "equity", systemKey: "equity" },
    { code: "4000", name: "Sales Revenue", type: "revenue", systemKey: "sales_revenue" },
    { code: "4100", name: "Sales Discounts", type: "revenue", systemKey: "sales_discount" },
    { code: "5000", name: "Cost of Goods Sold", type: "expense", systemKey: "cogs" },
    { code: "5100", name: "Operating Expenses", type: "expense", systemKey: "operating_expense" },
    { code: "5200", name: "Shipping Expense", type: "expense", systemKey: "shipping_expense" },
  ];
  for (const acc of defaults) {
    await client.query(
      `INSERT INTO accounts (organization_id, code, name, account_type, is_system, system_key)
       VALUES ($1,$2,$3,$4,true,$5)
       ON CONFLICT (organization_id, system_key) DO NOTHING`,
      [organizationId, acc.code, acc.name, acc.type, acc.systemKey]
    );
  }
}

async function resolveAccountId(client: PoolClient, organizationId: string, systemKey: string): Promise<string> {
  const res = await client.query(
    `SELECT id FROM accounts WHERE organization_id = $1 AND system_key = $2`,
    [organizationId, systemKey]
  );
  if (res.rowCount === 0) throw Errors.internal(`Missing system account '${systemKey}' for organization`);
  return res.rows[0].id;
}

/**
 * Posts a balanced double-entry journal entry. Throws if debits != credits (never posts
 * an unbalanced entry) — this is the single choke point all automated postings go through.
 */
export async function postJournalEntry(
  client: PoolClient,
  params: {
    organizationId: string;
    referenceType: string;
    referenceId: string;
    description: string;
    lines: JournalLine[];
    userId?: string | null;
  }
): Promise<string> {
  const totalDebit = params.lines.reduce((s, l) => s + (l.debit || 0), 0);
  const totalCredit = params.lines.reduce((s, l) => s + (l.credit || 0), 0);
  if (Math.abs(totalDebit - totalCredit) > 0.005) {
    throw Errors.internal(
      `Journal entry does not balance (debit ${totalDebit.toFixed(2)} vs credit ${totalCredit.toFixed(2)})`
    );
  }

  const entryNumber = await nextDocumentNumber(client, params.organizationId, "journal_entry");
  const entryRes = await client.query(
    `INSERT INTO journal_entries (organization_id, entry_number, reference_type, reference_id, description, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [params.organizationId, entryNumber, params.referenceType, params.referenceId, params.description, params.userId ?? null]
  );
  const journalEntryId = entryRes.rows[0].id;

  for (const line of params.lines) {
    if ((line.debit || 0) === 0 && (line.credit || 0) === 0) continue;
    const accountId = await resolveAccountId(client, params.organizationId, line.systemKey);
    await client.query(
      `INSERT INTO journal_entry_items (journal_entry_id, account_id, debit, credit, description)
       VALUES ($1,$2,$3,$4,$5)`,
      [journalEntryId, accountId, line.debit || 0, line.credit || 0, line.description ?? null]
    );
  }

  return journalEntryId;
}
