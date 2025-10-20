import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import uploadsRouter from "./routes/uploads";
import csvRouter from "./routes/csv";
import receiptsRouter from "./routes/receipts";

const app = express();
app.use(cors());
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(morgan("tiny"));

app.get("/healthz", (_req, res) => res.json({ ok: true, service: "backend", status: "up" }));

app.use("/uploads", uploadsRouter);
app.use("/csv", csvRouter);
app.use("/receipts", receiptsRouter);

const PORT = Number(process.env.PORT || 8787);
app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Backend listening on http://localhost:${PORT}`);
});
