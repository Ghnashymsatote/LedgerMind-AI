import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@ledgermind/database";
import type { PurchaseSync } from "../tally/purchase-sync.js";
import { TallyError } from "../tally/tally.errors.js";

export const activeSyncStatuses = ["QUEUED", "PROCESSING"] as const;
const active = { in: [...activeSyncStatuses] };
const jobFields = {
  id: true, status: true, error: true, createdAt: true, startedAt: true, finishedAt: true,
} as const;
export const newestSyncJobFirst = [{ createdAt: "desc" }, { id: "desc" }] as const;

export function createTallySyncJobs(db: PrismaClient, posting: PurchaseSync) {
  async function status(invoiceId: string) {
    const [job, { attempt }] = await Promise.all([
      db.tallySyncJob.findFirst({
        where: { invoiceId }, orderBy: [...newestSyncJobFirst], select: jobFields,
      }),
      posting.status(invoiceId),
    ]);
    return { job, attempt };
  }

  return {
    status,
    async enqueue(invoiceId: string, actorId: string, invoiceVersion: number, expectedJobId?: string) {
      return db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId}::uuid FOR UPDATE`;
        const invoice = await tx.invoice.findUnique({
          where: { id: invoiceId }, select: { status: true, version: true },
        });
        if (!invoice) return { status: 404, error: "Invoice not found." } as const;
        if (invoice.status !== "APPROVED" || invoice.version !== invoiceVersion) {
          return { status: 409, error: "Confirm the current approved invoice version before sending." } as const;
        }
        const existing = await tx.tallySyncJob.findFirst({
          where: { invoiceId, status: active }, select: jobFields,
        });
        if (existing && !expectedJobId) return { job: existing };
        const attempt = await tx.tallyPurchaseAttempt.findFirst({
          where: { invoiceId }, orderBy: [...newestSyncJobFirst], select: { id: true, status: true },
        });
        if (expectedJobId) {
          const latest = await tx.tallySyncJob.findFirst({
            where: { invoiceId }, orderBy: [...newestSyncJobFirst], select: { id: true, status: true },
          });
          if (existing || latest?.id !== expectedJobId || latest.status !== "FAILED"
            || attempt?.id !== expectedJobId || attempt.status !== "REJECTED") {
            return { status: 409, error: "The posting has changed. Refresh the Sync Monitor before retrying." } as const;
          }
        }
        if (attempt && attempt.status !== "REJECTED") {
          return { status: 409, error: "Check the existing Tally posting before sending again." } as const;
        }
        const job = await tx.tallySyncJob.create({
          data: { invoiceId, actorId, invoiceVersion, company: posting.company }, select: jobFields,
        });
        return { job };
      });
    },
    async reconcile(invoiceId: string, actorId: string, expectedJobId?: string) {
      const result = await posting.reconcile(invoiceId, actorId, expectedJobId);
      if ("status" in result) return result;
      return status(invoiceId);
    },
    async process(jobId: string) {
      const runId = randomUUID();
      const claimed = await db.tallySyncJob.updateMany({
        where: { id: jobId, status: active },
        data: { status: "PROCESSING", runId, startedAt: new Date() },
      });
      if (!claimed.count) return;
      const job = await db.tallySyncJob.findUniqueOrThrow({ where: { id: jobId } });
      const finish = (status: "FAILED" | "NEEDS_VERIFICATION", error: string) =>
        db.tallySyncJob.updateMany({
          where: { id: jobId, runId, status: "PROCESSING" },
          data: { status, error, finishedAt: new Date(), runId: null },
        });

      const attempt = await db.tallyPurchaseAttempt.findUnique({
        where: { id: jobId }, select: { status: true },
      });
      if (attempt) {
        // A persisted reservation means a request may already have reached Tally.
        await finish("NEEDS_VERIFICATION", "Check Tally to confirm the previous submission.");
        return;
      }
      if (job.company !== posting.company) {
        await finish("FAILED", "The worker's Tally company differs from the company requested for this job.");
        return;
      }

      try {
        const result = await posting.send(job.invoiceId, job.actorId, job.invoiceVersion, { jobId, runId });
        if ("status" in result) {
          await finish("FAILED", result.error);
        } else if (result.attempt?.id !== jobId) {
          await finish("FAILED", "This invoice already has a Tally posting. Check its status.");
        }
        // The posting service writes the attempt and job outcome in the same transaction.
      } catch (error) {
        if (!(error instanceof TallyError)) throw error;
        await finish("FAILED", error.message);
      }
    },
  };
}

export type TallySyncJobs = ReturnType<typeof createTallySyncJobs>;
