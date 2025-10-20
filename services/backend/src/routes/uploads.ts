import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth";
import { buildReceiptPath, uploadBufferToBucket } from "../lib/storage";
import { extractFromBuffer } from "../lib/ocr";
import { adminSupabase } from "../lib/supabase";
import { enqueueOCR } from "../lib/bull";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("Invalid file type"));
    }
    cb(null, true);
  },
});

router.get("/healthz", (_req, res) => res.json({ ok: true, status: "up" }));

router.post("/upload-photo", requireAuth, upload.single("image"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });

    const userId = req.auth!.userId;
    const path = buildReceiptPath(userId, req.file.originalname);

    await uploadBufferToBucket("receipts", path, req.file.buffer, req.file.mimetype);

    const { data: inserted, error } = await adminSupabase
      .from("receipts")
      .insert({
        user_id: userId,
        file_name: req.file.originalname,
        file_url: path,
        file_type: req.file.mimetype,
        status: "pending",
      })
      .select("id")
      .single();

    if (error) throw error;
    await enqueueOCR({ userId, fileUrl: path, originalName: req.file.originalname, contentType: req.file.mimetype });
    return res.json({ ok: true, receiptId: inserted.id, path, status: "queued" });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "Upload failed" });
  }
});

router.post("/upload-document", requireAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });

    const userId = req.auth!.userId;
    const path = buildReceiptPath(userId, req.file.originalname);

    await uploadBufferToBucket("receipts", path, req.file.buffer, req.file.mimetype);

    const { data: inserted, error } = await adminSupabase
      .from("receipts")
      .insert({
        user_id: userId,
        file_name: req.file.originalname,
        file_url: path,
        file_type: req.file.mimetype,
        status: "pending",
      })
      .select("id")
      .single();

    if (error) throw error;
    await enqueueOCR({ userId, fileUrl: path, originalName: req.file.originalname, contentType: req.file.mimetype });
    return res.json({ ok: true, receiptId: inserted.id, path, status: "queued" });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "Upload failed" });
  }
});

export default router;
