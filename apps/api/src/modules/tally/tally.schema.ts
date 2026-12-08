import { z } from "zod";
import { voucherText } from "./purchase-voucher.js";

export const tallyEnvironmentSchema = z.object({
  TALLY_BASE_URL: z.url({ protocol: /^https?$/ }).transform((value) => new URL(value)).refine(
    (url) => !url.username && !url.password && !url.search && !url.hash,
    "Use an HTTP endpoint without credentials, query parameters, or a fragment.",
  ).default(new URL("http://127.0.0.1:9000")),

  TALLY_COMPANY_NAME: z.string().trim().min(1).max(256).refine(
    (value) => !/[\p{Cc}]/u.test(value),
    "Use a company name without control characters.",
  ).default("Demo Traders Pvt Ltd"),
  
  TALLY_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
  TALLY_PURCHASE_LEDGER: voucherText.default("Purchase Account"),
  TALLY_CGST_LEDGER: voucherText.default("CGST"),
  TALLY_SGST_LEDGER: voucherText.default("SGST"),
  TALLY_IGST_LEDGER: voucherText.default("IGST"),
  TALLY_DISCOUNT_LEDGER: z.preprocess((value) => value === "" ? undefined : value, voucherText.optional()),
  TALLY_ROUNDING_LEDGER: z.preprocess((value) => value === "" ? undefined : value, voucherText.optional()),
});

const optionalText = z.string().nullable();

export const tallyLedgerSchema = z.object({
  name: z.string().min(1),
  group: optionalText,
  guid: optionalText,
  gstin: optionalText,
  state: optionalText,
});
