import { Redis } from "ioredis";
import { z } from "zod";

export const tallyQueueName = "tally-purchase-sync";
export const tallyJobName = "post-purchase";
export type TallyDelivery = { jobId: string };
export const redisUrlSchema = z.url({ protocol: /^rediss?$/ });

export function createTallyRedis(url: string, role: "producer" | "worker") {
  return new Redis(url, role === "worker" ? { maxRetriesPerRequest: null } : {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    commandTimeout: 5_000,
  });
}
