import { TallyError } from "./tally.errors.js";
import { parsePurchaseImport } from "./tally.parser.js";

export function createPurchaseImport(sendXml: (xml: string) => Promise<string>) {
  return async function importPurchaseVoucher(xml: string) {
    try {
      return parsePurchaseImport(await sendXml(xml));
    } catch (error) {
      if (!(error instanceof TallyError)) throw error;
      // The server may have recorded the voucher before the response was lost.
      return { outcome: "unknown", code: error.code } as const;
    }
  };
}
