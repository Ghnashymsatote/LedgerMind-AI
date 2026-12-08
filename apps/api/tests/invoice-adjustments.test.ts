import { describe, expect, it } from "vitest";
import { Prisma } from "@ledgermind/database";
import { validateForApproval } from "../src/modules/invoices/invoice-validation.js";
import { buildPurchaseVoucher } from "../src/modules/tally/purchase-voucher.js";

const amount = (value: string) => new Prisma.Decimal(value);
const taxes = { cgstAmount: amount("9"), sgstAmount: amount("9"), igstAmount: null };
const invoice = {
  ...taxes, invoiceNumber: "INV-1", invoiceDate: new Date("2026-12-08T00:00:00Z"), supplierGstin: null,
  supplier: { status: "ACTIVE" as const, taxId: null }, currency: "INR", taxableAmount: amount("100"), totalTax: amount("18"),
  discountAmount: amount("5"), roundingAdjustment: amount("-0.25"), invoiceTotal: amount("112.75"),
  lines: [{ ...taxes, description: "Supplies", quantity: amount("1"), unitPrice: amount("100"), taxableAmount: amount("100"),
    taxRate: amount("18"), totalAmount: amount("118") }],
};
const accounts = { company: "Demo", purchase: "Purchases", cgst: "CGST", sgst: "SGST", igst: "IGST", discount: "Discounts", rounding: "Round-off" };

describe("invoice adjustments", () => {
  it("validates invoice adjustments separately from the line totals", () => {
    expect(validateForApproval(invoice)).toEqual([]);
    expect(validateForApproval({ ...invoice, invoiceTotal: amount("113.25") })).toContain(
      "Invoice total must equal taxable amount plus tax, less the after-tax discount, plus round-off.",
    );
  });

  it.each([["-0.25", "112.75", "0.25"], ["0.25", "113.25", "-0.25"]])(
    "balances the purchase voucher with signed round-off %s",
    (roundingAdjustment, invoiceTotal, roundOffEntry) => {
      const snapshot = { ...JSON.parse(JSON.stringify(invoice)), roundingAdjustment, invoiceTotal };
      const voucher = buildPurchaseVoucher(snapshot, "Supplier", accounts);
      if ("error" in voucher) throw new Error(voucher.error);
      const entries = [...voucher.xml.matchAll(/<AMOUNT>(-?\d+\.\d{2})<\/AMOUNT>/g)].map((entry) => entry[1]);
      expect(entries).toEqual([invoiceTotal, "-100.00", "-9.00", "-9.00", "5.00", roundOffEntry]);
      expect(voucher.ledgerNames).toContain("Round-off");
    },
  );

  it("requires an explicitly configured adjustment ledger", () => {
    const snapshot = JSON.parse(JSON.stringify(invoice));
    expect(buildPurchaseVoucher(snapshot, "Supplier", { ...accounts, discount: undefined })).toMatchObject({
      error: expect.stringContaining("discount ledger"),
    });
  });
});
