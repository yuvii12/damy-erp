import { PoolClient } from "pg";

const PREFIX_COLUMN: Record<string, string> = {
  invoice: "invoice_prefix",
  sales_order: "sales_order_prefix",
  quotation: "quotation_prefix",
  purchase_order: "purchase_prefix",
  payment: "payment_prefix",
  expense: "expense_prefix",
};

/**
 * Atomically generates the next sequential document number for an org/doc-type/fiscal-year,
 * e.g. INV-2026-000001. Uses SELECT ... FOR UPDATE to avoid race conditions under concurrency;
 * must be called within an existing transaction (client from withTransaction).
 */
export async function nextDocumentNumber(
  client: PoolClient,
  organizationId: string,
  docType: keyof typeof PREFIX_COLUMN | "purchase_invoice" | "goods_receipt" | "stock_transfer" | "journal_entry",
  fiscalYear: string = new Date().getFullYear().toString()
): Promise<string> {
  const prefixCol = PREFIX_COLUMN[docType] || null;
  let prefix = docType.toUpperCase().slice(0, 3);
  if (prefixCol) {
    const orgRes = await client.query(`SELECT ${prefixCol} AS prefix FROM organizations WHERE id = $1`, [organizationId]);
    prefix = orgRes.rows[0]?.prefix || prefix;
  } else {
    const map: Record<string, string> = {
      purchase_invoice: "PINV",
      goods_receipt: "GRN",
      stock_transfer: "TRF",
      journal_entry: "JE",
    };
    prefix = map[docType] || prefix;
  }

  await client.query(
    `INSERT INTO document_sequences (organization_id, doc_type, fiscal_year, last_number)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (organization_id, doc_type, fiscal_year) DO NOTHING`,
    [organizationId, docType, fiscalYear]
  );

  const res = await client.query(
    `UPDATE document_sequences
     SET last_number = last_number + 1
     WHERE organization_id = $1 AND doc_type = $2 AND fiscal_year = $3
     RETURNING last_number`,
    [organizationId, docType, fiscalYear]
  );
  const num = res.rows[0].last_number as number;
  const padded = String(num).padStart(6, "0");
  return `${prefix}-${fiscalYear}-${padded}`;
}
