import { z } from "zod";

export const fileUploadSchema = z.object({
  mimetype: z.string().refine((v) => [
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ].includes(v), { message: "Invalid file type" }),
  size: z.number().max(5 * 1024 * 1024, "File too large"),
});

export const receiptSubmitSchema = z.object({
  imageUrl: z.string().url(),
  qrPayload: z.union([z.string(), z.record(z.any())]).optional(),
});
