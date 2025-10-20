import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { adminSupabase, createUserClient } from "../lib/supabase";
import { enqueueOCR } from "../lib/bull";

const router = Router();

router.post("/submit", requireAuth, async (req, res) => {
  try {
    const { imageUrl, qrPayload } = req.body ?? {};
    if (!imageUrl || typeof imageUrl !== "string") return res.status(400).json({ ok: false, error: "imageUrl required" });

    const token = req.auth!.token;
    const userId = req.auth!.userId;

    // Call existing Edge Function for OCR+categorization using the user's JWT
    const userClient = createUserClient(token);
    const { data, error } = await userClient.functions.invoke("process-receipt", {
      body: { userId, imageUrl, qrPayload: typeof qrPayload === "string" ? qrPayload : JSON.stringify(qrPayload ?? null) },
    });
    if (error) throw error;

    // Persist receipt row with parsed data
    const { data: inserted, error: insertError } = await adminSupabase
      .from("receipts")
      .insert({
        user_id: userId,
        file_name: imageUrl.split("/").pop() ?? "receipt.jpg",
        file_url: imageUrl,
        file_type: "image/auto",
        status: "processed",
        parsed_data: data,
      })
      .select("id")
      .single();

    if (insertError) throw insertError;

    return res.json({ ok: true, receiptId: inserted.id, parsed: data });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "Submit failed" });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const userId = req.auth!.userId;

    const { data, error } = await adminSupabase
      .from("receipts")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ ok: false, error: "Not found" });

    return res.json({ ok: true, receipt: data });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "Load failed" });
  }
});

export default router;

// Retry OCR for a specific receipt (owned by user)
router.post("/:id/retry-ocr", requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const userId = req.auth!.userId;

    const { data: receipt, error } = await adminSupabase
      .from("receipts")
      .select("id, file_url, file_name, file_type, user_id")
      .eq("id", id)
      .eq("user_id", userId)
      .single();

    if (error) throw error;
    if (!receipt) return res.status(404).json({ ok: false, error: "Not found" });

    // Mark pending and enqueue OCR
    const { error: updErr } = await adminSupabase
      .from("receipts")
      .update({ status: "pending" })
      .eq("id", id)
      .eq("user_id", userId);
    if (updErr) throw updErr;

    await enqueueOCR({
      userId,
      fileUrl: receipt.file_url,
      originalName: receipt.file_name,
      contentType: receipt.file_type,
    });

    return res.json({ ok: true, status: "queued" });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "Retry failed" });
  }
});
