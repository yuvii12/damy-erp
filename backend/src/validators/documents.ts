import { z } from "zod";

const lineItemSchema = z.object({
  productId: z.string().uuid(),
  description: z.string().optional(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  discountPercent: z.number().min(0).max(100).default(0),
  taxRateId: z.string().uuid().optional().nullable(),
});

export const quotationSchema = z.object({
  customerId: z.string().uuid(),
  quotationDate: z.string().optional(),
  validUntil: z.string().optional().nullable(),
  shippingAmount: z.number().min(0).default(0),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  items: z.array(lineItemSchema).min(1, "At least one line item is required"),
});

export const salesOrderSchema = z.object({
  customerId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  quotationId: z.string().uuid().optional().nullable(),
  orderDate: z.string().optional(),
  deliveryDate: z.string().optional().nullable(),
  paymentTermsDays: z.number().int().min(0).default(0),
  shippingAmount: z.number().min(0).default(0),
  notes: z.string().optional().nullable(),
  items: z.array(lineItemSchema).min(1),
});

export const directInvoiceSchema = z.object({
  customerId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  salesOrderId: z.string().uuid().optional().nullable(),
  invoiceDate: z.string().optional(),
  dueDate: z.string().optional(),
  shippingAmount: z.number().min(0).default(0),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  items: z.array(lineItemSchema).min(1),
});

export const paymentSchema = z.object({
  direction: z.enum(["in", "out"]),
  customerId: z.string().uuid().optional().nullable(),
  vendorId: z.string().uuid().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
  purchaseInvoiceId: z.string().uuid().optional().nullable(),
  amount: z.number().positive(),
  paymentDate: z.string().optional(),
  method: z.enum(["cash", "bank_transfer", "card", "upi", "cheque", "other"]),
  referenceNumber: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const purchaseOrderSchema = z.object({
  vendorId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  orderDate: z.string().optional(),
  expectedDate: z.string().optional().nullable(),
  paymentTermsDays: z.number().int().min(0).default(0),
  notes: z.string().optional().nullable(),
  items: z.array(lineItemSchema).min(1),
});

export const goodsReceiptSchema = z.object({
  purchaseOrderId: z.string().uuid(),
  receiptDate: z.string().optional(),
  notes: z.string().optional().nullable(),
  items: z.array(z.object({ purchaseOrderItemId: z.string().uuid(), productId: z.string().uuid(), quantity: z.number().positive() })).min(1),
});

export const purchaseInvoiceSchema = z.object({
  vendorId: z.string().uuid(),
  purchaseOrderId: z.string().uuid().optional().nullable(),
  invoiceDate: z.string().optional(),
  dueDate: z.string().optional(),
  notes: z.string().optional().nullable(),
  items: z.array(lineItemSchema).min(1),
});

export const expenseSchema = z.object({
  categoryId: z.string().uuid().optional().nullable(),
  amount: z.number().positive(),
  expenseDate: z.string().optional(),
  description: z.string().optional().nullable(),
  receiptUrl: z.string().optional().nullable(),
});
