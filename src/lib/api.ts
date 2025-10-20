import { createClient } from "@supabase/supabase-js";

// Supabase client
const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL!,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!
);

// Backend base URL
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL!; // e.g., http://localhost:8787

async function getAuthHeader() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Uploads & OCR
export async function uploadDocument(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  const headers = await getAuthHeader();
  const res = await fetch(`${BACKEND_URL}/uploads/upload-document`, { method: "POST", headers, body: formData });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function uploadPhoto(image: File) {
  const formData = new FormData();
  formData.append("image", image);
  const headers = await getAuthHeader();
  const res = await fetch(`${BACKEND_URL}/uploads/upload-photo`, { method: "POST", headers, body: formData });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function retryOCR(receiptId: string) {
  const headers = { ...(await getAuthHeader()), "Content-Type": "application/json" } as any;
  const res = await fetch(`${BACKEND_URL}/receipts/${receiptId}/retry-ocr`, { method: "POST", headers });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// Receipts / QR
export async function submitReceipt(imageUrl: string, qrPayload?: any) {
  const headers = { ...(await getAuthHeader()), "Content-Type": "application/json" } as any;
  const res = await fetch(`${BACKEND_URL}/receipts/submit`, {
    method: "POST",
    headers,
    body: JSON.stringify({ imageUrl, qrPayload }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function validateQr(payload: any) {
  const headers = { ...(await getAuthHeader()), "Content-Type": "application/json" } as any;
  const res = await fetch(`${BACKEND_URL}/qr/validate`, { method: "POST", headers, body: JSON.stringify(payload) });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// CSV / Exports
export async function importCsv(file: File) {
  const formData = new FormData();
  formData.append("csv", file);
  const headers = await getAuthHeader();
  const res = await fetch(`${BACKEND_URL}/csv/import`, { method: "POST", headers, body: formData });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function exportCsv() {
  const headers = await getAuthHeader();
  const res = await fetch(`${BACKEND_URL}/csv/export`, { headers });
  if (!res.ok) throw new Error(await res.text());
  return await res.blob();
}

export async function exportPdf() {
  const headers = await getAuthHeader();
  const res = await fetch(`${BACKEND_URL}/export/pdf`, { headers });
  if (!res.ok) throw new Error(await res.text());
  return await res.blob();
}

export async function exportXlsx() {
  const headers = await getAuthHeader();
  const res = await fetch(`${BACKEND_URL}/export/xlsx`, { headers });
  if (!res.ok) throw new Error(await res.text());
  return await res.blob();
}
