import { z } from "zod";

export const customerSchema = z.object({
  name: z.string().min(1).max(200),
  companyName: z.string().max(200).optional().nullable(),
  contactPerson: z.string().max(150).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().max(30).optional().nullable(),
  address: z.string().optional().nullable(),
  taxId: z.string().max(60).optional().nullable(),
  creditLimit: z.number().min(0).default(0),
  paymentTermsDays: z.number().int().min(0).default(0),
  currency: z.string().max(10).default("INR"),
  status: z.enum(["active", "inactive"]).default("active"),
  notes: z.string().optional().nullable(),
});

export const vendorSchema = z.object({
  companyName: z.string().min(1).max(200),
  contactPerson: z.string().max(150).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().max(30).optional().nullable(),
  address: z.string().optional().nullable(),
  taxId: z.string().max(60).optional().nullable(),
  paymentTermsDays: z.number().int().min(0).default(0),
  bankName: z.string().max(150).optional().nullable(),
  bankAccountNo: z.string().max(60).optional().nullable(),
  bankIfsc: z.string().max(30).optional().nullable(),
  status: z.enum(["active", "inactive"]).default("active"),
  notes: z.string().optional().nullable(),
});

export const productSchema = z.object({
  sku: z.string().min(1).max(60),
  name: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  brandId: z.string().uuid().optional().nullable(),
  unitId: z.string().uuid(),
  taxRateId: z.string().uuid().optional().nullable(),
  costPrice: z.number().min(0).default(0),
  sellingPrice: z.number().min(0).default(0),
  minStockLevel: z.number().min(0).default(0),
  barcode: z.string().max(80).optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  trackInventory: z.boolean().default(true),
  allowNegativeStock: z.boolean().default(false),
  status: z.enum(["active", "inactive"]).default("active"),
});

export const warehouseSchema = z.object({
  name: z.string().min(1).max(150),
  code: z.string().min(1).max(30),
  address: z.string().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  managerId: z.string().uuid().optional().nullable(),
});

export const categorySchema = z.object({ name: z.string().min(1).max(120), parentId: z.string().uuid().optional().nullable() });
export const brandSchema = z.object({ name: z.string().min(1).max(120) });
export const unitSchema = z.object({ name: z.string().min(1).max(60), shortCode: z.string().min(1).max(10) });
export const taxRateSchema = z.object({
  name: z.string().min(1).max(60),
  ratePercent: z.number().min(0).max(100),
  components: z.record(z.string(), z.number()).optional().nullable(),
  isInclusive: z.boolean().default(false),
});
