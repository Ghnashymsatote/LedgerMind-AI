import type { PrismaClient } from "@ledgermind/database";
import { createPurchaseImport } from "./purchase-import.js";
import { createPurchaseSync } from "./purchase-sync.js";
import { createPurchaseVoucherService } from "./purchase-voucher.service.js";
import { createTallyClient } from "./tally.client.js";
import { tallyEnvironmentSchema } from "./tally.schema.js";
import { createTallyService } from "./tally.service.js";

export function createTallyRuntime(db: PrismaClient) {
  const result = tallyEnvironmentSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Check Tally configuration: ${result.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  }
  const config = result.data;
  const company = config.TALLY_COMPANY_NAME;
  const postXml = createTallyClient(config.TALLY_BASE_URL, config.TALLY_TIMEOUT_MS);
  const tally = createTallyService(company, postXml);
  const exportVoucher = createPurchaseVoucherService(db, {
    company,
    purchase: config.TALLY_PURCHASE_LEDGER,
    cgst: config.TALLY_CGST_LEDGER,
    sgst: config.TALLY_SGST_LEDGER,
    igst: config.TALLY_IGST_LEDGER,
    discount: config.TALLY_DISCOUNT_LEDGER,
    rounding: config.TALLY_ROUNDING_LEDGER,
  });
  return { tally, exportVoucher, posting: createPurchaseSync(db, exportVoucher, tally, createPurchaseImport(postXml), company) };
}
