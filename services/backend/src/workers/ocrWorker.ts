import { startOCRWorker } from "../lib/bull";
import { extractFromBuffer } from "../lib/ocr";
import { adminSupabase } from "../lib/supabase";
import fetch from "node-fetch";
import { logger } from "../lib/logger";
import { sendEmail, sendSMS } from "../lib/notify";

async function performOCR(data: { userId: string; fileUrl: string; originalName: string; contentType: string }) {
  // Fallback chain: Google → Amazon → Local OCR
  const { userId, fileUrl, originalName, contentType } = data;

  async function tryGoogle(): Promise<string | null> {
    const key = process.env.GOOGLE_DOC_AI_KEY;
    if (!key) return null;
    try {
      const resp = await fetch("https://docai.example/ocr", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ url: fileUrl }) });
      if (!resp.ok) return null;
      const json = await resp.json();
      return json.text || null;
    } catch (e) {
      return null;
    }
  }

  async function tryTextract(): Promise<string | null> {
    const key = process.env.AWS_TEXTRACT_KEY;
    if (!key) return null;
    try {
      const resp = await fetch("https://textract.example/ocr", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ url: fileUrl }) });
      if (!resp.ok) return null;
      const json = await resp.json();
      return json.text || null;
    } catch (e) {
      return null;
    }
  }

  async function tryLocal(): Promise<string | null> {
    try {
      const { data, error } = await adminSupabase.storage.from("receipts").download(fileUrl);
      if (error) return null;
      const arrayBuffer = await data.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const extraction = await extractFromBuffer(originalName, buffer);
      return (extraction as any).text || null;
    } catch (e) {
      return null;
    }
  }

  let text = (await tryGoogle()) || (await tryTextract()) || (await tryLocal());
  if (!text) {
    const msg = "All OCR providers failed";
    logger.error({ userId, fileUrl }, msg);
    // fire notifications if configured
    try {
      if (process.env.SENDGRID_API_KEY) {
        await sendEmail(process.env.SENDGRID_FROM_EMAIL || "no-reply@example.com", "OCR Failure", `OCR failed for ${fileUrl}`);
      }
      if (process.env.TWILIO_ACCOUNT_SID) {
        const adminPhone = process.env.TWILIO_ADMIN_PHONE;
        if (adminPhone) await sendSMS(adminPhone, `OCR failed for ${fileUrl}`);
      }
    } catch (e) {
      logger.warn({ e }, "Notification failed after OCR failure");
    }
    throw new Error(msg);
  }

  const { error } = await adminSupabase
    .from("receipts")
    .update({ ocr_text: text, status: "processed" })
    .eq("user_id", userId)
    .eq("file_url", fileUrl);

  if (error) {
    logger.error({ error }, "Failed to update receipt with OCR text");
  }

  return { ok: true };
}

export function boot() {
  startOCRWorker(performOCR);
}
