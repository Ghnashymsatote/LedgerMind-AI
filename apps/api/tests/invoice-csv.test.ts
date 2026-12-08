import { Prisma } from "@ledgermind/database";
import { expect, test } from "vitest";
import { invoicesCsv } from "../src/modules/invoices/invoice-csv.js";

test("exports spreadsheet-safe text, numeric amounts, and role-specific Tally status", () => {
  const row = {
    id: "test",
    supplier: { name: 'Supply, "West"' },
    invoiceNumber: " =1+1",
    invoiceDate: new Date("2026-12-03"),
    invoiceTotal: new Prisma.Decimal(0),
    currency: "INR",
    status: "APPROVED" as const,
    tallyStatus: "NEEDS_VERIFICATION" as const,
  };
  expect(invoicesCsv([row], false)).toBe(
    "\uFEFFSupplier,Invoice number,Invoice date,Amount,Currency,Workflow status\r\n" +
    `"Supply, ""West""","' =1+1",2026-12-03,0.00,"INR",APPROVED\r\n`,
  );
  expect(invoicesCsv([row], true)).toContain("APPROVED,NEEDS_VERIFICATION\r\n");
  expect(invoicesCsv([{ ...row, invoiceTotal: null, tallyStatus: undefined }], true))
    .toContain('2026-12-03,,"INR",APPROVED,NOT_SENT\r\n');
});
