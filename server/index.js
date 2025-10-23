// server/index.js
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs/promises";
import path from "path";
import Stripe from "stripe";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { z } from "zod";
import { configureLogger } from "./utils/process.js";
import registerSupportRoutes from "./routes/support.js";

// FIXED pdf-parse import for ESM
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");

import { createWorker } from "tesseract.js";
import mammoth from "mammoth";
import { parse as csvParse } from "csv-parse/sync";


dotenv.config();
const app = express();

// Restrictive CORS: allow local dev and production domain
const allowedOrigins = [
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "https://bookkeeping.asenaytech.com",
];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // allow non-browser clients
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

const upload = multer({ dest: "uploads/" });

const ok = (data) => ({ ok: true, ...data });
const fail = (message) => ({ ok: false, error: message });

app.get("/healthz", (_req, res) => res.json(ok({ status: "up" })));
// Health endpoint per integration spec
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
// ===== Stripe Setup =====
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", { apiVersion: "2024-06-20" });
const supabaseAdmin = createSupabaseClient(process.env.SUPABASE_URL || "", process.env.SUPABASE_SERVICE_ROLE_KEY || "");

const PRICE_MAP = {
  starter: process.env.STRIPE_PRICE_STARTER || "",
  pro: process.env.STRIPE_PRICE_PRO || "",
  enterprise: process.env.STRIPE_PRICE_ENTERPRISE || "",
};

async function ensureStripeCustomer(userId) {
  const { data: prof } = await supabaseAdmin
    .from("profiles")
    .select("id, email, stripe_customer_id")
    .eq("id", userId)
    .single();
  if (!prof) throw new Error("Profile not found");
  if (prof.stripe_customer_id) return prof.stripe_customer_id;
  const customer = await stripe.customers.create({ email: prof.email, metadata: { userId } });
  await supabaseAdmin
    .from("profiles")
    .update({ stripe_customer_id: customer.id })
    .eq("id", userId);
  return customer.id;
}

function mapPriceToTier(priceId) {
  const entries = Object.entries(PRICE_MAP);
  for (const [tier, pid] of entries) {
    if (pid && pid === priceId) return tier;
  }
  return null;
}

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
    // Store event to stripe_events (optional)
    try {
      const customerId = event.data?.object?.customer || null;
      let userId = null;
      if (customerId) {
        const { data: p } = await supabaseAdmin.from('profiles').select('id').eq('stripe_customer_id', customerId).maybeSingle();
        userId = p?.id || null;
      }
      await supabaseAdmin.from('stripe_events').insert({ id: event.id, event_type: event.type, user_id: userId, customer_id: customerId, raw_event: event });
    } catch (e) { console.warn('[stripe] event store failed', e.message); }

    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object; // Subscription
        const customerId = sub.customer;
        const { data: prof } = await supabaseAdmin.from('profiles').select('id').eq('stripe_customer_id', customerId).single();
        if (prof?.id) {
          const item = sub.items?.data?.[0];
          const priceId = item?.price?.id || null;
          const tier = mapPriceToTier(priceId) || null;
          const endsAt = sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null;
          await supabaseAdmin.from('profiles').update({
            subscription_tier: tier,
            subscription_status: sub.status,
            subscription_ends_at: endsAt,
          }).eq('id', prof.id);
        }
        break;
      }
      case "checkout.session.completed": {
        const session = event.data.object; // Checkout Session
        const customerId = session.customer;
        if (customerId) {
          const { data: prof } = await supabaseAdmin.from('profiles').select('id').eq('stripe_customer_id', customerId).maybeSingle();
          if (prof?.id) {
            // Retrieve subscription to map tier
            let subscription = null;
            if (session.subscription) {
              subscription = await stripe.subscriptions.retrieve(session.subscription);
            }
            const priceId = subscription?.items?.data?.[0]?.price?.id || null;
            const tier = mapPriceToTier(priceId) || null;
            const endsAt = subscription?.current_period_end ? new Date(subscription.current_period_end * 1000).toISOString() : null;
            await supabaseAdmin.from('profiles').update({
              stripe_customer_id: customerId,
              subscription_tier: tier || 'starter',
              subscription_status: subscription?.status || 'active',
              subscription_ends_at: endsAt,
            }).eq('id', prof.id);
          }
        }
        break;
      }
      case "customer.subscription.created": {
        const sub = event.data.object;
        const customerId = sub.customer;
        const { data: prof } = await supabaseAdmin.from('profiles').select('id,email').eq('stripe_customer_id', customerId).maybeSingle();
        if (prof?.id) {
          // Trial start email
          await supabaseAdmin.from('email_queue').insert({ user_id: prof.id, email: prof.email, subject: 'Welcome to i-Bookkeeper', body: 'Thanks for starting your trial! Here are next steps...' });
          if (sub.trial_end) {
            const threeDaysBefore = new Date(sub.trial_end*1000 - 3*24*60*60*1000).toISOString();
            await supabaseAdmin.from('email_queue').insert({ user_id: prof.id, email: prof.email, subject: 'Your trial ends soon', body: 'Upgrade now to continue access.', scheduled_at: threeDaysBefore });
          }
        }
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        const customerId = sub.customer;
        const { data: prof } = await supabaseAdmin.from('profiles').select('id,email').eq('stripe_customer_id', customerId).maybeSingle();
        if (prof?.id) {
          await supabaseAdmin.from('email_queue').insert({ user_id: prof.id, email: prof.email, subject: 'Sorry to see you go', body: 'We would love your feedback. How can we improve?' });
        }
        break;
      }
      case "invoice.payment_failed":
      case "invoice.payment_succeeded": {
        const invoice = event.data.object;
        const customerId = invoice.customer;
        const { data: prof } = await supabaseAdmin.from('profiles').select('id').eq('stripe_customer_id', customerId).maybeSingle();
        if (prof?.id) {
          await supabaseAdmin.from('profiles').update({ subscription_status: invoice.status || null }).eq('id', prof.id);
        }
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

// ===== Support Ticket APIs =====
registerSupportRoutes({ app, supabaseAdmin });

// ===== Simple auth helpers for API =====
function getBearer(req) {
  const auth = req.headers["authorization"] || "";
  const token = auth.replace("Bearer ", "");
  return token || null;
}

async function getAuthUser(req) {
  try {
    const token = getBearer(req);
    if (!token) return null;
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
  } catch {
    return null;
  }
}

// Create Checkout Session
app.post("/api/stripe/create-checkout-session", async (req, res) => {
  const schema = z.object({ plan: z.enum(["starter","pro","enterprise"]), userId: z.string(), successUrl: z.string().url(), cancelUrl: z.string().url() });
  const parse = schema.safeParse(req.body);
  if (!parse.success) return res.status(400).json(fail("Invalid payload"));
  try {
    const customerId = await ensureStripeCustomer(parse.data.userId);
    const priceId = PRICE_MAP[parse.data.plan];
    if (!priceId) return res.status(500).json(fail("Price not configured"));
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: parse.data.successUrl,
      cancel_url: parse.data.cancelUrl,
      metadata: { userId: parse.data.userId, plan: parse.data.plan },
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
  const schema = z.object({ userId: z.string(), returnUrl: z.string().url() });
  const parse = schema.safeParse(req.body);
  if (!parse.success) return res.status(400).json(fail("Invalid payload"));
  try {
    const customerId = await ensureStripeCustomer(parse.data.userId);
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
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

// Upload endpoint (accepts a single file and returns basic info)
app.post("/api/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json(fail("No file uploaded"));
    const info = {
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      tempPath: req.file.path,
    };
    return res.json(ok({ file: info }));
  } catch (err) {
    console.error(err);
    return res.status(500).json(fail("Upload error"));
  }
});

// OCR/Extraction endpoint (placeholder but functional using local extractors)
app.post("/api/ocr", upload.single("file"), async (req, res) => {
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

// Back-compat for any legacy clients
app.post("/extract", upload.single("file"), async (req, res) => {
  // Delegate to /api/ocr logic
  req.url = "/api/ocr";
  return app._router.handle(req, res);
});

// Transactions API - read/write from Supabase `transactions`
app.get("/api/transactions", async (req, res) => {
  try {
    const user = await getAuthUser(req);
    const userId = user?.id || (req.query.userId || null);
    if (!userId) return res.status(401).json(fail("Unauthorized"));
    const { data, error } = await supabaseAdmin
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false });
    if (error) return res.status(500).json(fail(error.message));
    return res.json(ok({ transactions: data || [] }));
  } catch (e) {
    console.error(e);
    return res.status(500).json(fail("Server error"));
  }
});

app.post("/api/transactions", async (req, res) => {
  try {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json(fail("Unauthorized"));
    const schema = z.object({
      date: z.string(),
      description: z.string().min(1),
      amount: z.number(),
      category: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json(fail("Invalid payload"));
    const row = {
      user_id: user.id,
      date: parsed.data.date,
      description: parsed.data.description,
      amount: parsed.data.amount,
      category: parsed.data.category || null,
      source: "api",
    };
    const { data, error } = await supabaseAdmin
      .from("transactions")
      .insert(row)
      .select("id")
      .single();
    if (error) return res.status(500).json(fail(error.message));
    return res.json(ok({ id: data?.id }));
  } catch (e) {
    console.error(e);
    return res.status(500).json(fail("Server error"));
  }
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => console.log(`Extractor running on http://localhost:${PORT}`));

// Configure server-side logger sink -> app_logs
configureLogger({
  insert: async ({ level, message, context, userId, route, timestamp }) => {
    try {
      await supabaseAdmin.from('app_logs').insert({ level, message, context, user_id: userId || null, route: route || null, timestamp });
    } catch (e) {
      console.warn('[logger] failed to insert app_logs', e?.message || e);
    }
  },
  notifyCritical: async ({ message, context, userId, route }) => {
    try {
      const webhook = process.env.SLACK_WEBHOOK_URL || '';
      const supportEmail = process.env.SENDGRID_TO_CRITICAL || 'support@asenaytech.com';
      const bodyText = `CRITICAL ERROR\nMessage: ${message}\nUser: ${userId||'-'}\nRoute: ${route||'-'}\nContext: ${JSON.stringify(context||{}, null, 2)}`;
      if (webhook) {
        await fetch(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: bodyText }) });
        return;
      }
      // Fallback: queue email via email_queue
      await supabaseAdmin.from('email_queue').insert({ email: supportEmail, subject: 'CRITICAL ERROR', body: bodyText });
    } catch (e) {
      console.warn('[logger] notifyCritical failed', e?.message || e);
    }
  }
});
