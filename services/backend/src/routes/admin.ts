import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { sendEmail } from "../lib/notify";
import { z } from "zod";

const router = Router();

const bodySchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1),
  text: z.string().min(1),
});

router.post("/test-email", requireAuth, async (req, res) => {
  try {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Invalid payload" });
    }
    const { to, subject, text } = parsed.data;
    const result = await sendEmail(to, subject, text);
    return res.json({ ok: true, result });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || "Send email failed" });
  }
});

export default router;
