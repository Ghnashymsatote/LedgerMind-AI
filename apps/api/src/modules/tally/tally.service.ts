import { TallyError } from "./tally.errors.js";
import { parseCompanies, parseGroups, parseLedgers, parseVoucherReferences } from "./tally.parser.js";
import { buildExportRequest } from "./tally.requests.js";
import type { TallyGroup, TallyLedger } from "./tally.types.js";

function supplierLedgers(ledgers: TallyLedger[], groups: TallyGroup[]) {
  const creditors = "sundry creditors";
  const children = new Map<string, string[]>();
  for (const group of groups) {
    if (!group.parent) continue;
    const parent = group.parent.toLowerCase();
    const names = children.get(parent) ?? [];
    names.push(group.name.toLowerCase());
    children.set(parent, names);
  }

  const supplierGroups = new Set([creditors]);
  const pending = [creditors];
  for (const parent of pending) {
    for (const child of children.get(parent) ?? []) {
      if (supplierGroups.has(child)) continue;
      supplierGroups.add(child);
      pending.push(child);
    }
  }
  return ledgers.filter((ledger) => ledger.group && supplierGroups.has(ledger.group.toLowerCase()));
}

export function createTallyService(company: string, exportXml: (xml: string) => Promise<string>) {
  async function verifyCompany() {
    const companies = parseCompanies(await exportXml(buildExportRequest("Company")));
    if (!companies.includes(company)) throw new TallyError("COMPANY_NOT_FOUND");
  }

  async function getLedgers() {
    return parseLedgers(await exportXml(buildExportRequest("Ledger", company)));
  }

  return {
    async status() {
      let error: { code: string; message: string } | null = null;
      try {
        await verifyCompany();
      } catch (cause) {
        if (!(cause instanceof TallyError)) throw cause;
        error = { code: cause.code, message: cause.message };
      }
      return { connected: !error, company, checkedAt: new Date().toISOString(), error };
    },
    async ledgers() {
      await verifyCompany();
      return { company, ledgers: await getLedgers() };
    },
    async voucherReferences(date: string) {
      return parseVoucherReferences(await exportXml(buildExportRequest("Voucher", company, date)));
    },
    async suppliers() {
      await verifyCompany();
      const [ledgers, groupXml] = await Promise.all([getLedgers(), exportXml(buildExportRequest("Group", company))]);
      return { company, ledgers: supplierLedgers(ledgers, parseGroups(groupXml)) };
    },
  };
}

export type TallyService = ReturnType<typeof createTallyService>;
