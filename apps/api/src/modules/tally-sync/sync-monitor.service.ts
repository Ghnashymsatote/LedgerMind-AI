import type { PrismaClient } from "@ledgermind/database";
import { newestSyncJobFirst } from "./sync-job.service.js";
import { canReconcilePurchase } from "../tally/purchase-sync.js";

export const syncJobStatuses = ["QUEUED", "PROCESSING", "SUCCEEDED", "FAILED", "NEEDS_VERIFICATION"] as const;

export function listSyncJobs(db: PrismaClient, { status, page = 1, jobId }: {
  status?: (typeof syncJobStatuses)[number] | "ATTENTION";
  page?: number;
  jobId?: string;
}) {
  const pageSize = 20;
  const where = { id: jobId, status: status === "ATTENTION" ? { in: ["FAILED", "NEEDS_VERIFICATION"] as ("FAILED" | "NEEDS_VERIFICATION")[] } : status };
  return db.$transaction(async (tx) => {
    const total = await tx.tallySyncJob.count({ where });
    const jobs = await tx.tallySyncJob.findMany({
      where, skip: (page - 1) * pageSize, take: pageSize, orderBy: [...newestSyncJobFirst],
      select: {
        id: true, status: true, company: true, error: true, invoiceVersion: true,
        createdAt: true, startedAt: true, finishedAt: true,
        invoice: { select: {
          id: true, invoiceNumber: true, fileName: true, status: true, version: true,
          supplier: { select: { name: true } },
          tallySyncJobs: { orderBy: [...newestSyncJobFirst], take: 1, select: { id: true } },
        } },
      },
    });
    const attempts = await tx.tallyPurchaseAttempt.findMany({
      where: { id: { in: jobs.map(({ id }) => id) } },
      select: { id: true, status: true, code: true, voucherId: true, createdAt: true },
    });
    const attemptsById = new Map(attempts.map((attempt) => [attempt.id, attempt]));
    const items = jobs.map(({ invoice: { tallySyncJobs, ...invoice }, ...job }) => {
      // The worker uses the job ID as the posting attempt ID.
      const attempt = attemptsById.get(job.id) ?? null;
      const latest = tallySyncJobs[0]?.id === job.id;
      return {
        ...job, invoice, attempt,
        canCheck: latest && job.status === "NEEDS_VERIFICATION" && canReconcilePurchase(attempt),
        canRetry: latest && job.status === "FAILED" && attempt?.status === "REJECTED"
          && invoice.status === "APPROVED" && invoice.version === job.invoiceVersion,
      };
    });
    return { items, page, pageSize, total };
  }, { isolationLevel: "RepeatableRead" });
}
