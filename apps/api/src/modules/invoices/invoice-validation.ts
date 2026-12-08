import { Prisma } from "@ledgermind/database";

const ExactDecimal = Prisma.Decimal.clone({ precision: 60 });

type Amount = Prisma.Decimal | null;
type Taxes = { cgstAmount: Amount; sgstAmount: Amount; igstAmount: Amount };
type Line = Taxes & {
  description: string | null;
  quantity: Amount;
  unitPrice: Amount;
  taxableAmount: Amount;
  taxRate: Amount;
  totalAmount: Amount;
};

const taxKeys = ["cgstAmount", "sgstAmount", "igstAmount"] as const;
const exact = (amount: Amount | undefined) => new ExactDecimal(amount?.toString() ?? "0");
const tax = (amounts: Taxes) => taxKeys.reduce((sum, key) => sum.plus(exact(amounts[key])), exact(null));

export function validateForApproval(invoice: Taxes & {
  invoiceNumber: string | null;
  invoiceDate: Date | null;
  supplierGstin: string | null;
  supplier: { taxId: string | null; status: "ACTIVE" | "INACTIVE" };
  currency: string;
  taxableAmount: Amount;
  totalTax: Amount;
  invoiceTotal: Amount;
  discountAmount?: Amount;
  roundingAdjustment?: Amount;
  lines: Line[];
}) {
  const issues: string[] = [];
  if (!invoice.invoiceNumber?.trim()) issues.push("Enter an invoice number.");
  if (!invoice.invoiceDate) issues.push("Enter the invoice date.");
  if (!/^[A-Z]{3}$/.test(invoice.currency)) issues.push("Enter a three-letter currency.");
  if (invoice.supplier.status !== "ACTIVE") issues.push("The selected supplier is inactive.");
  const registeredGstin = invoice.supplier.taxId?.trim().toUpperCase();
  if (registeredGstin && /^d{2}[A-Z]{5}d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(registeredGstin) && invoice.supplierGstin?.toUpperCase() !== registeredGstin) {
    issues.push("Supplier GSTIN must match the selected supplier's GSTIN.");
  }
  if (invoice.taxableAmount === null || invoice.totalTax === null || invoice.invoiceTotal === null) {
    issues.push("Enter the taxable amount, total tax and invoice total. Use zero for untaxed invoices.");
  }
  if (!tax(invoice).equals(exact(invoice.totalTax))) issues.push("Total tax must equal CGST, SGST and IGST combined.");
  const subtotal = exact(invoice.taxableAmount).plus(tax(invoice));
  const discount = exact(invoice.discountAmount);
  const rounding = exact(invoice.roundingAdjustment);
  if (discount.lt(0) || discount.gt(subtotal)) issues.push("The after-tax discount must be between zero and the subtotal.");
  if (!subtotal.minus(discount).plus(rounding).equals(exact(invoice.invoiceTotal)) || exact(invoice.invoiceTotal).lt(0)) {
    issues.push(discount.isZero() && rounding.isZero()
      ? "Invoice total must equal taxable amount plus total tax."
      : "Invoice total must equal taxable amount plus tax, less the after-tax discount, plus round-off.");
  }
  if (!invoice.lines.length) issues.push("Add at least one line item.");

  for (const [index, line] of invoice.lines.entries()) {
    const label = `Line ${index + 1}`;
    if (!line.description?.trim() || line.quantity === null || line.unitPrice === null || line.taxableAmount === null || line.totalAmount === null) {
      issues.push(`${label}: enter a description, quantity, unit price, taxable amount and total.`);
      continue;
    }
    if (!exact(line.quantity).gt(0)) issues.push(`${label}: quantity must be positive.`);
    if (!exact(line.quantity).times(exact(line.unitPrice)).toDecimalPlaces(2, ExactDecimal.ROUND_HALF_UP).equals(exact(line.taxableAmount))) {
      issues.push(`${label}: taxable amount must equal quantity times unit price, rounded to two decimals.`);
    }
    if (line.taxRate !== null) {
      const expected = exact(line.taxableAmount).times(exact(line.taxRate)).div(100).toDecimalPlaces(2, ExactDecimal.ROUND_HALF_UP);
      if (!expected.equals(tax(line))) issues.push(`${label}: tax components must match the stated tax rate.`);
    }
    if (!exact(line.taxableAmount).plus(tax(line)).equals(exact(line.totalAmount))) {
      issues.push(`${label}: total must equal taxable amount plus tax.`);
    }
  }

  if (invoice.lines.length) {
    const sum = (key: keyof Taxes | "taxableAmount" | "totalAmount") =>
      invoice.lines.reduce((total, line) => total.plus(exact(line[key])), exact(null));
    if (!sum("taxableAmount").equals(exact(invoice.taxableAmount))) issues.push("Line taxable amounts must add up to the invoice taxable amount.");
    if (taxKeys.some((key) => !sum(key).equals(exact(invoice[key])))) issues.push("Line tax components must add up to their invoice totals.");
    if (!sum("totalAmount").equals(subtotal)) issues.push("Line totals must add up to taxable amount plus tax, before invoice adjustments.");
  }
  return issues;
}
