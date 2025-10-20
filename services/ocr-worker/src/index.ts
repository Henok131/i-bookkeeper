import { createWorker } from "tesseract.js";
import pdfParse from "pdf-parse";
import mammoth from "mammoth";

export type OCRResult = { type: "image" | "pdf" | "docx"; text: string };

export async function extractText(filename: string, buffer: Buffer): Promise<OCRResult> {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") {
    const pdf = await pdfParse(buffer);
    return { type: "pdf", text: pdf.text ?? "" };
  }
  if (ext === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    return { type: "docx", text: result.value ?? "" };
  }
  const worker = await createWorker();
  await worker.loadLanguage("eng");
  await worker.initialize("eng");
  const { data } = await worker.recognize(buffer);
  await worker.terminate();
  return { type: "image", text: data.text ?? "" };
}
