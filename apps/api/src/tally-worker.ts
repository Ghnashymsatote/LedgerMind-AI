import { PrismaClient } from "@ledgermind/database";
import { z } from "zod";
import { redisUrlSchema } from "./modules/tally-sync/queue.js";
import { createTallySyncJobs } from "./modules/tally-sync/sync-job.service.js";
import { startTallyWorker } from "./modules/tally-sync/worker.js";
import { createTallyRuntime } from "./modules/tally/purchase-runtime.js";

const environment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  REDIS_URL: redisUrlSchema,
}).safeParse(process.env);
if (!environment.success) throw new Error("Check the worker DATABASE_URL and REDIS_URL configuration.");

const db = new PrismaClient({ datasourceUrl: environment.data.DATABASE_URL });
const { posting } = createTallyRuntime(db);
const close = startTallyWorker(db, createTallySyncJobs(db, posting), environment.data.REDIS_URL);
let stopping = false;

async function shutdown() {
  if (stopping) return;
  stopping = true;
  try {
    await close();
  } catch {
    console.error("Tally worker shutdown failed.");
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

process.once("SIGTERM", () => void shutdown());
process.once("SIGINT", () => void shutdown());
