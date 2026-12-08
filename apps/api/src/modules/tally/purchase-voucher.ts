import { z } from "zod";
import { escapeXml } from "./tally.requests.js";

// Prisma's approval snapshot stores decimal fields as strings.
function toCents(value: string) {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return negative ? -amount : amount;
}
const cents = z.string().regex(/^\d{1,16}(?:\.\d{1,2})?$/).transform(toCents);
const signedCents = z.string().regex(/^-?\d{1,16}(?:\.\d{1,2})?$/).transform(toCents);

export const voucherText = z.string().trim().min(1).refine(
  (value) => /^[\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]+$/u.test(value),
  "Use text without XML control characters.",
);

const voucherSnapshot = z.object({
  invoiceNumber: voucherText,
  invoiceDate: z.iso.datetime(),
  currency: z.literal("INR"),
  taxableAmount: cents,
  cgstAmount: cents.nullable().transform((value) => value ?? 0n),
  sgstAmount: cents.nullable().transform((value) => value ?? 0n),
  igstAmount: cents.nullable().transform((value) => value ?? 0n),
  totalTax: cents,
  invoiceTotal: cents,
  discountAmount: cents.nullish().transform((value) => value ?? 0n),
  roundingAdjustment: signedCents.nullish().transform((value) => value ?? 0n),
});

export type VoucherAccounts = { company: string; 
  purchase: string; cgst: string; 
  sgst: string; igst: string; discount?: string; rounding?: string };

function formatAmount(cents: bigint) {
  const magnitude = cents < 0n ? -cents : cents;
  return `${cents < 0n ? "-" : ""}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, "0")}`;
}

export function buildPurchaseVoucher(snapshot: unknown,
   supplierLedger: string, accounts: VoucherAccounts, marker?: string) {

  const approved = voucherSnapshot.safeParse(snapshot);
  const supplier = voucherText.safeParse(supplierLedger);
  if (!approved.success)
     return { error: "Voucher export requires a complete approved invoice in INR with valid amounts." } as const;
  if (!supplier.success) 
    return { error: "The supplier needs a valid Tally ledger mapping." } as const;

  const invoice = approved.data;
  const tax = invoice.cgstAmount + invoice.sgstAmount + invoice.igstAmount;
  const subtotal = invoice.taxableAmount + tax;
  if (invoice.taxableAmount <= 0n || invoice.invoiceTotal <= 0n || tax !== invoice.totalTax || invoice.discountAmount > subtotal
      || subtotal - invoice.discountAmount + invoice.roundingAdjustment !== invoice.invoiceTotal) {
    return { error: "The approved purchase and tax amounts must balance to a positive invoice total." } as const;
  }
  if (invoice.igstAmount > 0n && invoice.cgstAmount + invoice.sgstAmount > 0n) {
    return { error: "This voucher format supports either IGST or CGST and SGST on one invoice." } as const;
  }

  const debits = [
    { ledger: accounts.purchase, amount: invoice.taxableAmount },
    { ledger: accounts.cgst, amount: invoice.cgstAmount },
    { ledger: accounts.sgst, amount: invoice.sgstAmount },
    { ledger: accounts.igst, amount: invoice.igstAmount },
  ].filter(({ amount }) => amount > 0n);
  const entries = debits.map(({ ledger, amount }) => ({ ledger, amount: -amount }));
  if (invoice.discountAmount !== 0n) {
    if (!accounts.discount) return { error: "Configure the Tally discount ledger before exporting an adjusted invoice." } as const;
    entries.push({ ledger: accounts.discount, amount: invoice.discountAmount });
  }
  if (invoice.roundingAdjustment !== 0n) {
    if (!accounts.rounding) return { error: "Configure the Tally round-off ledger before exporting an adjusted invoice." } as const;
    entries.push({ ledger: accounts.rounding, amount: -invoice.roundingAdjustment });
  }
  const ledgerNames = [supplier.data, ...entries.map(({ ledger }) => ledger)];
  if (new Set(ledgerNames.map((name) => name.trim().toLowerCase())).size !== ledgerNames.length) {
    return { error: "The supplier, purchase, tax, and adjustment ledgers must be distinct." } as const;
  }

  const date = invoice.invoiceDate.slice(0, 10).replaceAll("-", "");
  const reference = escapeXml(invoice.invoiceNumber);
  const party = escapeXml(supplier.data);
  return { company: accounts.company, party: supplier.data, reference: invoice.invoiceNumber, date, ledgerNames,
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID></HEADER>
  <BODY>
    <DESC><STATICVARIABLES><SVCURRENTCOMPANY>${escapeXml(accounts.company)}</SVCURRENTCOMPANY></STATICVARIABLES></DESC>
    <DATA><TALLYMESSAGE>
      <VOUCHER VCHTYPE="Purchase" ACTION="Create">
        <DATE>${date}</DATE>
        <VOUCHERTYPENAME>Purchase</VOUCHERTYPENAME>
        <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
        <ISINVOICE>No</ISINVOICE>
        <REFERENCE>${reference}</REFERENCE>
        <REFERENCEDATE>${date}</REFERENCEDATE>
${marker ? `        <NARRATION>${escapeXml(marker)}</NARRATION>\n` : ""}        <PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${party}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
          <ISPARTYLEDGER>Yes</ISPARTYLEDGER>
          <AMOUNT>${formatAmount(invoice.invoiceTotal)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
${entries.map(({ ledger, amount }) => `        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${escapeXml(ledger)}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>${amount < 0n ? "Yes" : "No"}</ISDEEMEDPOSITIVE>
          <ISPARTYLEDGER>No</ISPARTYLEDGER>
          <AMOUNT>${formatAmount(amount)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`).join("\n")}
      </VOUCHER>
    </TALLYMESSAGE></DATA>
  </BODY>
</ENVELOPE>
` } as const;
}
