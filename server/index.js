// server/index.js
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs/promises";
import path from "path";
import Stripe from "stripe";
import dotenv from "dotenv";
import { z } from "zod";

// FIXED pdf-parse import for ESM
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

import { createWorker } from "tesseract.js";
import mammoth from "mammoth";
import { parse as csvParse } from "csv-parse/sync";


dotenv.config();
const app = express();
app.use(cors({ origin: "*"}));

const upload = multer({ dest: "uploads/" });

const ok = (data) => ({ ok: true, ...data });
const fail = (message) => ({ ok: false, error: message });

app.get("/healthz", (_req, res) => res.json(ok({ status: "up" })));
// ===== Stripe Setup =====
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", { apiVersion: "2024-06-20" });

// Use raw body for webhook signature verification
app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error("Webhook signature verification failed.", err);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    // Optional: persist event for audit (requires a table); logging for now
    console.log("[stripe] event:", event.type);

    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        // Map subscription to our user via metadata or customer lookup
        // TODO: look up supabase profile by stripe_customer_id and update subscription_tier, expires_at, etc.
        break;
      }
      case "checkout.session.completed": {
        const session = event.data.object;
        // Grant access / tag plan tier based on session metadata/price
        break;
      }
      // Handle rest of the declared events implicitly via logging
      default:
        break;
    }
  } catch (err) {
    console.error("[stripe] handler error", err);
    return res.status(500).send("handler error");
  }

  res.json({ received: true });
});

// Parse JSON after webhook (raw) route
app.use(express.json());

// Create Checkout Session
app.post("/api/stripe/create-checkout-session", async (req, res) => {
  const schema = z.object({
    priceId: z.string(),
    userId: z.string(),
    successUrl: z.string().url(),
    cancelUrl: z.string().url(),
  });
  const parse = schema.safeParse(req.body);
  if (!parse.success) return res.status(400).json(fail("Invalid payload"));
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: parse.data.priceId, quantity: 1 }],
      success_url: parse.data.successUrl,
      cancel_url: parse.data.cancelUrl,
      metadata: { userId: parse.data.userId },
      // customer lookup can be added here using Supabase stored stripe_customer_id
    });
    res.json(ok({ id: session.id, url: session.url }));
  } catch (err) {
    console.error(err);
    res.status(500).json(fail("Stripe error"));
  }
});

// Billing Portal
app.post("/api/stripe/create-portal-session", async (req, res) => {
  const schema = z.object({ customerId: z.string(), returnUrl: z.string().url() });
  const parse = schema.safeParse(req.body);
  if (!parse.success) return res.status(400).json(fail("Invalid payload"));
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: parse.data.customerId,
      return_url: parse.data.returnUrl,
    });
    res.json(ok({ url: session.url }));
  } catch (err) {
    console.error(err);
    res.status(500).json(fail("Stripe portal error"));
  }
});

// Cancel subscription
app.post("/api/stripe/cancel-subscription", async (req, res) => {
  const schema = z.object({ subscriptionId: z.string() });
  const parse = schema.safeParse(req.body);
  if (!parse.success) return res.status(400).json(fail("Invalid payload"));
  try {
    const sub = await stripe.subscriptions.update(parse.data.subscriptionId, { cancel_at_period_end: true });
    res.json(ok({ status: sub.status }));
  } catch (err) {
    console.error(err);
    res.status(500).json(fail("Cancel failed"));
  }
});

app.post("/extract", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json(fail("No file uploaded"));
  const filePath = req.file.path;
  const ext = (req.file.originalname.split(".").pop() || "").toLowerCase();

  try {
    if (ext === "csv") {
      const raw = await fs.readFile(filePath, "utf8");
      const rows = csvParse(raw, { columns: true, skip_empty_lines: true });
      await fs.unlink(filePath);
      return res.json(ok({ type: "csv", rows, meta: { columns: Object.keys(rows[0] || {}) } }));
    }

    if (ext === "docx") {
      const raw = await fs.readFile(filePath);
      const result = await mammoth.extractRawText({ buffer: raw });
      await fs.unlink(filePath);
      return res.json(ok({ type: "docx", text: result.value }));
    }

    if (ext === "pdf") {
      const raw = await fs.readFile(filePath);
      const pdfText = (await pdfParse(raw)).text || "";
      await fs.unlink(filePath);
      if (pdfText.trim().length > 20) {
        return res.json(ok({ type: "pdf", text: pdfText }));
      }
      // Optional: fall back to OCR for scanned PDFs (needs more CPU/time)
      return res.json(fail("PDF contains no extractable text (likely scanned). Enable OCR fallback if needed."));
    }

    // Images → OCR
    if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
      const worker = await createWorker(); // uses bundled traineddata
      await worker.loadLanguage("eng");
      await worker.initialize("eng");
      const { data } = await worker.recognize(filePath);
      await worker.terminate();
      await fs.unlink(filePath);
      return res.json(ok({ type: "image", text: data.text }));
    }

    await fs.unlink(filePath);
    return res.status(415).json(fail(`Unsupported file type: .${ext}`));
  } catch (err) {
    console.error(err);
    try { await fs.unlink(filePath); } catch {}
    return res.status(500).json(fail("Extraction error"));
  }
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => console.log(`Extractor running on http://localhost:${PORT}`));
