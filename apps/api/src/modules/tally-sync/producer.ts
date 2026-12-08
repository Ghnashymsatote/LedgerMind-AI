import { setTimeout } from "node:timers/promises";
import type { PrismaClient } from "@ledgermind/database";
import type { Queue } from "bullmq";
import { tallyJobName, type TallyDelivery } from "./queue.js";
import { activeSyncStatuses } from "./sync-job.service.js";

export async function publishTallyJobs(db: PrismaClient, queue: Queue<TallyDelivery>, signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      let afterId: string | undefined;
      while (!signal.aborted) {
        const jobs: { id: string }[] = await db.tallySyncJob.findMany({
          where: { status: { in: [...activeSyncStatuses] }, id: { gt: afterId } },
          orderBy: { id: "asc" }, take: 100, select: { id: true },
        });
        if (!jobs.length || signal.aborted) break;
        await queue.addBulk(jobs.map(({ id }) => ({
          name: tallyJobName, data: { jobId: id }, opts: { jobId: id },
        })));
        afterId = jobs.at(-1)?.id;
      }
    } catch {
      if (!signal.aborted) console.error("Could not publish Tally jobs. The worker will try again.");
    }
    await setTimeout(2_000, undefined, { signal }).catch((error: unknown) => {
      if (!signal.aborted) throw error;
    });
  }
}
