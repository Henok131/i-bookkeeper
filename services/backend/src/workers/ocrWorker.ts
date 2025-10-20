import { startOCRWorker } from "../lib/bull";
import { extractFromBuffer } from "../lib/ocr";
import { adminSupabase } from "../lib/supabase";
import fetch from "node-fetch";
import { logger } from "../lib/logger";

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
    throw new Error("All OCR providers failed");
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
