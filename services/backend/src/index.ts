import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import uploadsRouter from "./routes/uploads";
import csvRouter from "./routes/csv";
import receiptsRouter from "./routes/receipts";
import qrRouter from "./routes/qr";
import swaggerUi from "swagger-ui-express";
import fs from "fs";
import path from "path";

const app = express();
app.use(cors());
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(morgan("tiny"));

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

const PORT = Number(process.env.PORT || 8787);
app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Backend listening on http://localhost:${PORT}`);
});
