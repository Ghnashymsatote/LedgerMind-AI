import { Prisma, type PrismaClient } from "@ledgermind/database";
import type { createPurchaseImport } from "./purchase-import.js";
import type { ExportPurchaseVoucher } from "./purchase-voucher.service.js";
import { TallyError } from "./tally.errors.js";
import type { TallyService } from "./tally.service.js";

const attemptFields = {
  id: true, status: true, code: true, voucherId: true, company: true, party: true,
  reference: true, voucherDate: true, createdAt: true, finishedAt: true,
} as const;
const normalize = (value: string | null) => value?.normalize("NFKC").trim().toLowerCase();
const marker = (id: string) => `LedgerMind purchase attempt ${id}`;

export function canReconcilePurchase(attempt: { status: string; createdAt: Date } | null) {
  return attempt !== null && (attempt.status === "UNKNOWN"
    || (attempt.status === "PENDING" && Date.now() - attempt.createdAt.getTime() > 120_000));
}

export function createPurchaseSync(
  db: PrismaClient,
  exportVoucher: ExportPurchaseVoucher,
  tally: Pick<TallyService, "ledgers" | "voucherReferences">,
  submit: ReturnType<typeof createPurchaseImport>,
  company: string,
) {
  const latest = (invoiceId: string) => db.tallyPurchaseAttempt.findFirst({
    where: { invoiceId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: attemptFields,
  });

  async function finish(
    invoiceId: string, id: string,
    data: Pick<Prisma.TallyPurchaseAttemptUpdateManyMutationInput, "status" | "code" | "voucherId">,
    verification?: Prisma.TallyVerificationCheckUncheckedCreateInput,
  ) {
    const finishedAt = new Date();
    await db.$transaction(async (tx) => {
      const result = await tx.tallyPurchaseAttempt.updateMany({
        where: { id, status: { in: ["PENDING", "UNKNOWN"] } },
        data: { ...data, finishedAt },
      });
      if (verification) await tx.tallyVerificationCheck.create({ data: verification });
      if (!result.count) return;
      await tx.tallySyncJob.updateMany({
        where: { id },
        data: {
          status: data.status === "CREATED" ? "SUCCEEDED" : data.status === "REJECTED" ? "FAILED" : "NEEDS_VERIFICATION",
          error: null, finishedAt, runId: null,
        },
      });
    });
    return { attempt: await latest(invoiceId) };
  }

  return {
    company,
    async status(invoiceId: string) {
      return { attempt: await latest(invoiceId) };
    },
    async send(invoiceId: string, actorId: string, version: number, delivery: { jobId: string; runId: string }) {
      const previous = await latest(invoiceId);
      if (previous && previous.status !== "REJECTED") return { attempt: previous };

      const attemptId = delivery.jobId;
      const voucher = await exportVoucher(invoiceId, marker(attemptId));
      if ("status" in voucher) return { status: voucher.status, error: voucher.error } as const;
      if (voucher.version !== version) return { status: 409, error: "Reload the invoice and confirm its current approved version." } as const;

      const { ledgers } = await tally.ledgers();
      const available = new Set(ledgers.map(({ name }) => name));
      const missing = voucher.ledgerNames.filter((name) => !available.has(name));
      if (missing.length) return { status: 422, error: `Missing Tally ledgers: ${missing.join(", ")}.` } as const;

      const sameReference = (record: { party: string | null; reference: string | null }) =>
        normalize(record.party) === normalize(voucher.party) && normalize(record.reference) === normalize(voucher.reference);
      if ((await tally.voucherReferences(voucher.date)).some(sameReference)) {
        return { status: 409, error: "A voucher with this supplier and reference already exists in Tally for the invoice date. Check the Day Book." } as const;
      }

      try {
        const reserved = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId}::uuid FOR UPDATE`;
          // Keep the delivery claim locked until the posting reservation is durable.
          const claim = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM "TallySyncJob" WHERE id = ${delivery.jobId}::uuid
              AND "runId" = ${delivery.runId}::uuid AND status = 'PROCESSING' FOR UPDATE
          `;
          if (!claim.length) return false;
          const current = await tx.invoice.findUnique({
            where: { id: invoiceId },
            select: { status: true, version: true, supplier: { select: { status: true, tallyLedgerName: true } } },
          });
          if (current?.status !== "APPROVED" || current.version !== version ||
            current.supplier.status !== "ACTIVE" || current.supplier.tallyLedgerName.trim() !== voucher.party) return false;
          const lastAttempt = await tx.tallyPurchaseAttempt.findFirst({
            where: { invoiceId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true },
          });
          if (lastAttempt?.id !== previous?.id) return false;
          await tx.tallyPurchaseAttempt.create({ data: {
            id: attemptId, invoiceId, actorId, invoiceVersion: version, company, party: voucher.party,
            reference: voucher.reference, referenceKey: JSON.stringify([normalize(voucher.party), normalize(voucher.reference)]),
            voucherDate: voucher.date,
          } });
          return true;
        });
        if (!reserved) return { status: 409, error: "The approval, supplier mapping, or posting status changed. Refresh before sending." } as const;
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        return { status: 409, error: "This invoice or Tally reference already has a posting attempt. Refresh its status before continuing." } as const;
      }

      const result = await submit(voucher.xml);
      if (result.outcome === "created") {
        return finish(invoiceId, attemptId, { status: "CREATED", voucherId: result.voucherId, code: null });
      }
      return finish(invoiceId, attemptId, { status: result.outcome === "rejected" ? "REJECTED" : "UNKNOWN", code: result.code });
    },
    async reconcile(invoiceId: string, actorId: string, expectedJobId?: string) {
      const attempt = await latest(invoiceId);
      if (expectedJobId && (attempt?.id !== expectedJobId || !canReconcilePurchase(attempt))) {
        return { status: 409, error: "The posting has changed or is still processing. Refresh the Sync Monitor." } as const;
      }
      if (!attempt || !canReconcilePurchase(attempt)) return { attempt };
      const check = { attemptId: attempt.id, actorId, checkedAt: new Date() };
      if (attempt.company !== company) {
        await db.tallyVerificationCheck.create({
          data: { ...check, outcome: "CHECK_FAILED", code: "COMPANY_MISMATCH" },
        });
        return { status: 409, error: "Restore the Tally company used for this attempt before checking its outcome." } as const;
      }
      let records;
      try {
        const connection = await tally.ledgers();
        if (connection.company !== attempt.company) throw new TallyError("COMPANY_NOT_FOUND");
        records = await tally.voucherReferences(attempt.voucherDate);
      } catch (error) {
        if (error instanceof TallyError) {
          await db.tallyVerificationCheck.create({ data: { ...check, outcome: "CHECK_FAILED", code: error.code } });
        }
        throw error;
      }
      const matches = records.filter((record) => record.marker === marker(attempt.id));
      if (matches.length === 1 && !matches[0].inactive && normalize(matches[0].party) === normalize(attempt.party)
        && normalize(matches[0].reference) === normalize(attempt.reference)) {
        const voucherId = matches[0].id;
        return finish(invoiceId, attempt.id, { status: "CREATED", code: null, voucherId },
          { ...check, outcome: "VOUCHER_FOUND", voucherId });
      }
      const code = "VOUCHER_NOT_CONFIRMED";
      return finish(invoiceId, attempt.id, { status: "UNKNOWN", code }, { ...check, outcome: "NOT_CONFIRMED", code });
    },
  };
}

export type PurchaseSync = ReturnType<typeof createPurchaseSync>;
