import { PoolClient } from "pg";
import { RawLineItem } from "../utils/lineItems";
import { Errors } from "../utils/response";

/** Looks up each line's product to validate it exists/belongs to the org, and resolves the
 *  tax rate percentage server-side (never trusts a client-supplied tax percentage). */
export async function resolveLineItems(
  client: PoolClient,
  organizationId: string,
  items: { productId: string; description?: string; quantity: number; unitPrice: number; discountPercent?: number; taxRateId?: string | null }[]
): Promise<RawLineItem[]> {
  const resolved: RawLineItem[] = [];
  for (const item of items) {
    const prodRes = await client.query(`SELECT id, name, tax_rate_id FROM products WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`, [item.productId, organizationId]);
    if (prodRes.rowCount === 0) throw Errors.validation(`Product ${item.productId} not found`);

    const taxRateId = item.taxRateId !== undefined ? item.taxRateId : prodRes.rows[0].tax_rate_id;
    let taxPercent = 0;
    if (taxRateId) {
      const taxRes = await client.query(`SELECT rate_percent FROM tax_rates WHERE id = $1 AND organization_id = $2`, [taxRateId, organizationId]);
      if (taxRes.rowCount === 0) throw Errors.validation(`Tax rate ${taxRateId} not found`);
      taxPercent = Number(taxRes.rows[0].rate_percent);
    }
    resolved.push({
      productId: item.productId,
      description: item.description || prodRes.rows[0].name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent || 0,
      taxRateId: taxRateId || null,
      taxPercent,
    });
  }
  return resolved;
}
