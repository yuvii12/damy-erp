export interface RawLineItem {
  productId: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  taxRateId?: string | null;
  taxPercent?: number; // resolved server-side from tax_rate_id when present
}

export interface CalculatedLineItem extends RawLineItem {
  lineSubtotal: number;
  lineDiscount: number;
  lineTaxable: number;
  lineTax: number;
  lineTotal: number;
}

export interface DocumentTotals {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingAmount: number;
  total: number;
  items: CalculatedLineItem[];
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Computes subtotal, discount, tax, and grand total for a document's line items.
 *  Never trusts client-sent totals — always recalculated server-side from unit price/qty/discount/tax. */
export function calculateDocumentTotals(items: RawLineItem[], shippingAmount = 0): DocumentTotals {
  let subtotal = 0, discountTotal = 0, taxTotal = 0;
  const calculated: CalculatedLineItem[] = items.map((item) => {
    const lineSubtotal = round2(item.quantity * item.unitPrice);
    const lineDiscount = round2(lineSubtotal * ((item.discountPercent || 0) / 100));
    const lineTaxable = round2(lineSubtotal - lineDiscount);
    const lineTax = round2(lineTaxable * ((item.taxPercent || 0) / 100));
    const lineTotal = round2(lineTaxable + lineTax);
    subtotal += lineSubtotal;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
    return { ...item, lineSubtotal, lineDiscount, lineTaxable, lineTax, lineTotal };
  });
  const total = round2(subtotal - discountTotal + taxTotal + shippingAmount);
  return { subtotal: round2(subtotal), discountTotal: round2(discountTotal), taxTotal: round2(taxTotal), shippingAmount: round2(shippingAmount), total, items: calculated };
}
