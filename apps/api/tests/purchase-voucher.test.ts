import { XMLParser, XMLValidator } from "fast-xml-parser";
import { expect, test } from "vitest";
import { buildPurchaseVoucher } from "../src/modules/tally/purchase-voucher.js";

const accounts = { company: "Demo & Co", purchase: "Purchase Account", cgst: "CGST", sgst: "SGST", igst: "IGST" };
const snapshot = {
  invoiceNumber: "INV <1>", invoiceDate: "2026-11-29T00:00:00.000Z", currency: "INR",
  taxableAmount: "1000", cgstAmount: "90", sgstAmount: "90", igstAmount: null,
  totalTax: "180", invoiceTotal: "1180",
};

test("builds well-formed purchase XML with the approved reference and balanced debit and credit entries", () => {
  const result = buildPurchaseVoucher(snapshot, "A & B", accounts);
  expect(result.xml).toBeDefined();
  expect(XMLValidator.validate(result.xml!)).toBe(true);
  const { ENVELOPE } = new XMLParser({ parseTagValue: false }).parse(result.xml!);
  expect(ENVELOPE.HEADER).toMatchObject({ TALLYREQUEST: "Import", ID: "Vouchers" });
  expect(ENVELOPE.BODY.DESC.STATICVARIABLES.SVCURRENTCOMPANY).toBe("Demo & Co");
  expect(ENVELOPE.BODY.DATA.TALLYMESSAGE.VOUCHER).toMatchObject({
    DATE: "20261129", REFERENCE: "INV <1>", REFERENCEDATE: "20261129", VOUCHERTYPENAME: "Purchase",
    "ALLLEDGERENTRIES.LIST": [
      { LEDGERNAME: "A & B", AMOUNT: "1180.00", ISDEEMEDPOSITIVE: "No", ISPARTYLEDGER: "Yes" },
      { LEDGERNAME: "Purchase Account", AMOUNT: "-1000.00", ISDEEMEDPOSITIVE: "Yes" },
      { LEDGERNAME: "CGST", AMOUNT: "-90.00", ISDEEMEDPOSITIVE: "Yes" },
      { LEDGERNAME: "SGST", AMOUNT: "-90.00", ISDEEMEDPOSITIVE: "Yes" },
    ],
  });
});

test("includes IGST and omits zero tax components", () => {
  const result = buildPurchaseVoucher({ ...snapshot, cgstAmount: "0", sgstAmount: null, igstAmount: "180" }, "Supplier", accounts);
  expect(result.xml).toContain("<LEDGERNAME>IGST</LEDGERNAME>");
  expect(result.xml).not.toMatch(/<LEDGERNAME>[CS]GST/);
});

test("preserves cents above JavaScript's safe integer range and omits taxes for an untaxed invoice", () => {
  const amount = "9999999999999999.99";
  const result = buildPurchaseVoucher({
    ...snapshot, taxableAmount: amount, invoiceTotal: amount, cgstAmount: null, sgstAmount: null, totalTax: "0",
  }, "Supplier", accounts);
  expect(result.xml).toContain(`<AMOUNT>${amount}</AMOUNT>`);
  expect(result.xml).toContain(`<AMOUNT>-${amount}</AMOUNT>`);
  expect(result.xml).not.toMatch(/<LEDGERNAME>(CGST|SGST|IGST)/);
});

test.each([
  { currency: "USD" }, { invoiceTotal: "1179.99" }, { taxableAmount: "bad" },
  { invoiceDate: "2026-02-31T00:00:00.000Z" }, { invoiceNumber: "a\u0004b" },
  { cgstAmount: "0", igstAmount: "90" },
])("rejects unsupported or inconsistent approved invoice data %o", (invalid) => {
  expect(buildPurchaseVoucher({ ...snapshot, ...invalid }, "Supplier", accounts)).toHaveProperty("error");
});

test("requires a valid supplier mapping distinct from its debit ledgers", () => {
  expect(buildPurchaseVoucher(snapshot, "", accounts)).toHaveProperty("error");
  expect(buildPurchaseVoucher(snapshot, " purchase account ", accounts)).toHaveProperty("error");
});
