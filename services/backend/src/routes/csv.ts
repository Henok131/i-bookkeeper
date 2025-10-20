import { Router } from "express";
import multer from "multer";
import { parse as parseCsv } from "csv-parse/sync";
import { stringify } from "csv-stringify";
import { requireAuth } from "../middleware/auth";
import { adminSupabase } from "../lib/supabase";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "text/csv" && !file.originalname.toLowerCase().endsWith(".csv")) {
      return cb(new Error("Invalid file type"));
    }
    cb(null, true);
  },
});

router.post("/import", requireAuth, upload.single("csv"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });

    const userId = req.auth!.userId;
    const text = req.file.buffer.toString("utf8");
    const rows: Record<string, string>[] = parseCsv(text, { columns: true, skip_empty_lines: true });

    const prepared = [] as any[];
    for (const row of rows) {
      const dateRaw = row.date || row.Date || row.posted_at || row.Posted || row["Transaction Date"];
      const descRaw = row.description || row.Description || row.memo || row.Memo || row.Details || row.Payee;
      const amtRaw = row.amount || row.Amount || row.debit || row.Debit || row.credit || row.Credit;
      if (!dateRaw || !descRaw || !amtRaw) continue;

      const amountNum = parseFloat(String(amtRaw).replace(/[^0-9.-]/g, ""));
      const isoDate = new Date(dateRaw).toISOString().slice(0, 10);

      prepared.push({
        user_id: userId,
        date: isoDate,
        description: String(descRaw).slice(0, 512),
        amount: amountNum,
        category: "other",
        source: "csv",
        needs_review: true,
      });
    }

    if (prepared.length === 0) {
      return res.status(400).json({ ok: false, error: "No valid rows found" });
    }

    const { error } = await adminSupabase.from("transactions").insert(prepared);
    if (error) throw error;

    return res.json({ ok: true, inserted: prepared.length });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "Import failed" });
  }
});

router.get("/export", requireAuth, async (req, res) => {
  try {
    const userId = req.auth!.userId;
    const { data, error } = await adminSupabase
      .from("transactions")
      .select("date, description, amount, category, vendor, notes")
      .eq("user_id", userId)
      .order("date", { ascending: true });

    if (error) throw error;

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=transactions.csv");

    const stringifier = stringify({ header: true, columns: ["date", "description", "amount", "category", "vendor", "notes"] });
    stringifier.pipe(res);
    for (const row of data || []) stringifier.write(row);
    stringifier.end();
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "Export failed" });
  }
});

export default router;
