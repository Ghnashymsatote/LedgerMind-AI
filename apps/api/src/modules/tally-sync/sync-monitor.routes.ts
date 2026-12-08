import type { RequestHandler, Router } from "express";
import type { PrismaClient } from "@ledgermind/database";
import { z } from "zod";
import { requireAdmin } from "../../middleware/authorization.js";
import { listSyncJobs, syncJobStatuses } from "./sync-monitor.service.js";

const filters = z.strictObject({
  jobId: z.uuid().optional(),
  status: z.enum([...syncJobStatuses, "ATTENTION"]).optional(),
  page: z.string().regex(/^[1-9]\d{0,6}$/).transform(Number).optional(),
});
const historyFilters = filters.pick({ page: true });

export function registerSyncMonitorRoutes(router: Router, db: PrismaClient, requireSession: RequestHandler) {
  router.get("/sync-jobs", requireSession, requireAdmin, async (request, response) => {
    response.set("Cache-Control", "no-store");
    const parsed = filters.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ error: "Choose a valid sync status and page." });
      return;
    }
    response.json(await listSyncJobs(db, parsed.data));
  });
  router.get("/sync-jobs/:id/verification-history", requireSession, requireAdmin, async (request, response) => {
    response.set("Cache-Control", "no-store");
    const id = z.uuid().safeParse(request.params.id);
    const query = historyFilters.safeParse(request.query);
    if (!id.success || !query.success) {
      response.status(400).json({ error: "Choose a valid sync job and page." });
      return;
    }
    const job = await db.tallySyncJob.findUnique({ where: { id: id.data }, select: { id: true } });
    if (!job) {
      response.status(404).json({ error: "Sync job not found." });
      return;
    }
    const pageSize = 10;
    const page = query.data.page ?? 1;
    const checks = await db.tallyVerificationCheck.findMany({
      // The posting attempt uses the job ID.
      where: { attemptId: job.id },
      orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
      select: { id: true, checkedAt: true, outcome: true, code: true, voucherId: true, actor: { select: { email: true } } },
    });
    response.json({ items: checks.slice(0, pageSize), page, hasMore: checks.length > pageSize });
  });
}
