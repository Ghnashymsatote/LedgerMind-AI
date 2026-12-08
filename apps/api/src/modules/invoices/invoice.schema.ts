import { z } from "zod";

export const invoiceId = z.uuid();
export const uploadFields = z.strictObject({ supplierId: z.uuid() });
export const fileOptions = z.strictObject({ download: z.literal("1").optional() });
export const invoiceExportFilters = z.strictObject({
  search: z.string().trim().max(120).optional(),
  supplierId: z.uuid().optional(),
  status: z.enum(["UPLOADED", "PROCESSING", "NEEDS_REVIEW", "EXTRACTION_FAILED", "APPROVED", "REJECTED"]).optional(),
});
export const invoiceFilters = invoiceExportFilters.extend({
  page: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(100_000)).default(1),
  pageSize: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(100)).default(20),
});
export type InvoiceFilters = z.infer<typeof invoiceFilters>;
export type InvoiceExportFilters = z.infer<typeof invoiceExportFilters>;

const nullableText = z.string().trim().max(240).nullable();
const nullableMoney = z.string().regex(/^\d{1,16}(\.\d{1,2})?$/, "Use a number like 1180.00, with up to 16 whole digits and two decimal places. Leave out currency symbols and commas.").nullable();
const nullableQuantity = z.string().regex(/^\d{1,14}(\.\d{1,4})?$/, "Use a number like 1 or 1.25, with up to 14 whole digits and four decimal places.").nullable();
const nullableRate = z.string().regex(/^\d{1,3}(\.\d{1,4})?$/, "Use a number like 18, with up to three whole digits and four decimal places. Leave out the % sign.").nullable();
const nullableGstin = z.string().trim().regex(/^[0-9A-Z]{15}$/, "Enter 15 letters or digits without spaces, or leave it blank.").nullable();
const invoiceLine = z.strictObject({
  description: nullableText, hsnSac: nullableText, quantity: nullableQuantity,
  unitPrice: nullableMoney, taxableAmount: nullableMoney, taxRate: nullableRate,
  cgstAmount: nullableMoney, sgstAmount: nullableMoney, igstAmount: nullableMoney,
  totalAmount: nullableMoney,
});
const version = z.number().int().positive().max(2147483646);

export const invoiceReview = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("approve"), version }),
  z.strictObject({ action: z.literal("reject"), version, reason: z.string().trim().min(1).max(500) }),
  z.strictObject({ action: z.literal("reopen"), version }),
]);
export type InvoiceReview = z.infer<typeof invoiceReview>;

export const invoiceCorrection = z.strictObject({
  version,
  invoiceNumber: nullableText,
  invoiceDate: z.iso.date("Enter a valid invoice date.").nullable(),
  supplierGstin: nullableGstin,
  buyerName: nullableText,
  buyerGstin: nullableGstin,
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "Use a three-letter currency code like INR."),
  taxableAmount: nullableMoney, cgstAmount: nullableMoney, sgstAmount: nullableMoney,
  igstAmount: nullableMoney, totalTax: nullableMoney, invoiceTotal: nullableMoney,
  discountAmount: nullableMoney.optional(),
  roundingAdjustment: z.string().regex(/^-?\d{1,16}(\.\d{1,2})?$/, "Enter a signed amount such as -0.25 or 0.25.").nullable().optional(),
  lines: z.array(invoiceLine).max(500),
});
export type InvoiceCorrection = z.infer<typeof invoiceCorrection>;
