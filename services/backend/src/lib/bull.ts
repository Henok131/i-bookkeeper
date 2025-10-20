import { Queue, Worker, QueueScheduler, JobsOptions, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { logger } from "./logger";

const connection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379");

export const ocrQueue = new Queue("ocr", { connection, defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 2000 } } });
export const ocrScheduler = new QueueScheduler("ocr", { connection });
export const ocrEvents = new QueueEvents("ocr", { connection });

ocrEvents.on("failed", ({ jobId, failedReason }) => logger.error({ jobId, failedReason }, "OCR job failed"));
ocrEvents.on("completed", ({ jobId }) => logger.info({ jobId }, "OCR job completed"));

export function enqueueOCR(data: any, opts?: JobsOptions) {
  return ocrQueue.add("perform-ocr", data, opts);
}

export function startOCRWorker(handler: (data: any) => Promise<any>) {
  const worker = new Worker("ocr", async (job) => handler(job.data), { connection });
  worker.on("failed", (job, err) => logger.error({ jobId: job?.id, err }, "OCR worker failed"));
  return worker;
}
