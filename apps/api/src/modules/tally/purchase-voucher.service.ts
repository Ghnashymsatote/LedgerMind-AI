import type { PrismaClient } from "@ledgermind/database";
import { buildPurchaseVoucher, type VoucherAccounts } from "./purchase-voucher.js";

type VoucherExport = { status: 404 | 409 | 422; error: string } | {
  xml: string; party: string; reference: string; date: string; ledgerNames: string[]; version: number;
};

export function createPurchaseVoucherService(db: PrismaClient, accounts: VoucherAccounts) {
  return async function exportVoucher(id: string, marker?: string): Promise<VoucherExport> {
    const invoice = await db.invoice.findUnique({
      where: { id },
      select: {
        status: true,
        version: true,
        supplier: { select: { tallyLedgerName: true, status: true } },
        reviewEvents: {
          where: { action: "APPROVED" },
          orderBy: { invoiceVersion: "desc" },
          take: 1,
          select: { snapshot: true, invoiceVersion: true },
        },
      },
    });
    if (!invoice) return { status: 404, error: "Invoice not found." } as const;
    const approval = invoice.reviewEvents[0];
    if (invoice.status !== "APPROVED" || approval?.invoiceVersion !== invoice.version - 1 || !approval.snapshot) {
      return { status: 409, error: "The invoice needs a current approval before it can be exported." } as const;
    }
    if (invoice.supplier.status !== "ACTIVE") return { status: 422, error: "The invoice supplier is inactive." } as const;

    const voucher = buildPurchaseVoucher(approval.snapshot, invoice.supplier.tallyLedgerName, accounts, marker);
    if (voucher.xml === undefined) return { status: 422, error: voucher.error } as const;
    const { xml, party, reference, date, ledgerNames } = voucher;
    return { xml, party, reference, date, ledgerNames, version: invoice.version } as const;
  };
}

export type ExportPurchaseVoucher = ReturnType<typeof createPurchaseVoucherService>;
