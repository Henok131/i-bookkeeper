import { adminSupabase } from "./supabase";

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function buildReceiptPath(userId: string, originalName: string): string {
  const ts = Date.now();
  const base = sanitizeFileName(originalName || "upload");
  return `${userId}/${ts}-${base}`;
}

export async function uploadBufferToBucket(
  bucket: string,
  path: string,
  buffer: Buffer,
  contentType: string
): Promise<{ path: string }>{
  const { error } = await adminSupabase.storage.from(bucket).upload(path, buffer, {
    contentType,
    upsert: true,
  });
  if (error) throw error;
  return { path };
}

export async function createSignedUrl(bucket: string, path: string, expiresIn = 3600): Promise<string> {
  const { data, error } = await adminSupabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) throw error ?? new Error("Failed to create signed URL");
  return data.signedUrl;
}
