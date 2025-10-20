import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { httpLogger } from "./lib/logger";
import uploadsRouter from "./routes/uploads";
import csvRouter from "./routes/csv";
import receiptsRouter from "./routes/receipts";
import exportRouter from "./routes/export";
import adminRouter from "./routes/admin";
import qrRouter from "./routes/qr";
import swaggerUi from "swagger-ui-express";
import fs from "fs";
import path from "path";
import { boot as bootOCRWorker } from "./workers/ocrWorker";

const app = express();
const corsOrigin = process.env.CORS_ORIGIN ? new RegExp(process.env.CORS_ORIGIN) : true;
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(httpLogger);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

app.get("/healthz", (_req, res) => res.json({ ok: true, service: "backend", status: "up" }));

// Swagger docs (static openapi.json)
try {
  const specPath = path.join(process.cwd(), "src", "docs", "openapi.json");
  const specRaw = fs.readFileSync(specPath, "utf8");
  const spec = JSON.parse(specRaw);
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(spec));
} catch (e) {
  // eslint-disable-next-line no-console
  console.warn("Swagger spec not found; /docs disabled");
}

app.use("/uploads", uploadsRouter);
app.use("/csv", csvRouter);
app.use("/receipts", receiptsRouter);
app.use("/qr", qrRouter);
app.use("/export", exportRouter);
app.use("/admin", adminRouter);

const PORT = Number(process.env.PORT || 8787);
app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Backend listening on http://localhost:${PORT}`);
});

if (process.env.ENABLE_WORKER === "true") {
  bootOCRWorker();
}
