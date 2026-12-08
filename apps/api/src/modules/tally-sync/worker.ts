import type { PrismaClient } from "@ledgermind/database";
import { Queue, Worker } from "bullmq";
import { publishTallyJobs } from "./producer.js";
import { createTallyRedis, tallyQueueName, type TallyDelivery } from "./queue.js";
import type { TallySyncJobs } from "./sync-job.service.js";

export function startTallyWorker(db: PrismaClient, jobs: Pick<TallySyncJobs, "process">, redisUrl: string, queueName = tallyQueueName) {
  const stop = new AbortController();
  const producerConnection = createTallyRedis(redisUrl, "producer");
  const workerConnection = createTallyRedis(redisUrl, "worker");
  for (const connection of [producerConnection, workerConnection]) {
    connection.on("error", () => console.error("Tally Redis connection unavailable."));
  }
  const queue = new Queue<TallyDelivery>(queueName, {
    connection: producerConnection,
    defaultJobOptions: { removeOnComplete: true, removeOnFail: true },
  });
  queue.on("error", () => console.error("Tally queue unavailable."));
  let currentJob: Promise<void> | undefined;
  const worker = new Worker<TallyDelivery>(queueName,
    async ({ data }) => {
      if (stop.signal.aborted) return;
      currentJob = jobs.process(data.jobId);
      try {
        await currentJob;
      } finally {
        currentJob = undefined;
      }
    },
    { connection: workerConnection },
  );
  worker.on("error", () => console.error("Tally worker encountered a queue error."));
  worker.on("failed", (job) => console.error("Tally job delivery failed.", job?.id));
  let publishing: Promise<void> | undefined;
  void queue.waitUntilReady().then(() => {
    if (!stop.signal.aborted) publishing = publishTallyJobs(db, queue, stop.signal);
  }).catch(() => {
    if (!stop.signal.aborted) console.error("Tally queue initialization failed.");
  });

  return async function close() {
    stop.abort();
    try {
      // When Redis is offline, drain business work without waiting to acknowledge the delivery.
      await Promise.allSettled([publishing, currentJob]);
      await worker.close(workerConnection.status !== "ready");
    } finally {
      try {
        await queue.close();
      } finally {
        producerConnection.disconnect();
        workerConnection.disconnect();
      }
    }
  };
}
