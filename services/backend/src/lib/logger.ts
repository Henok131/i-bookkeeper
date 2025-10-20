import pino from "pino";
import pinoHttp from "pino-http";
import { createStream } from "rotating-file-stream";
import fs from "fs";
import path from "path";

const logsDir = path.join(process.cwd(), "logs");
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

const stream = createStream("app-%DATE%.log", {
  interval: "1d",
  path: logsDir,
  maxFiles: 14,
  size: "10M",
  compress: "gzip",
});

export const logger = pino({ level: process.env.LOG_LEVEL || "info" }, stream as any);

export const httpLogger = pinoHttp({
  logger,
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie"],
    remove: true,
  },
});
