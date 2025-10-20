import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router = Router();

const schema = z.object({
  vendor: z.string().optional(),
  amount: z.number().positive().optional(),
  currency: z.string().optional(),
  date: z.string().optional(),
});

router.post("/validate", requireAuth, async (req, res) => {
  try {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "Invalid QR payload" });
    }
    // Simple validation response for now
    return res.json({ ok: true, payload: parsed.data });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e.message || "Validation failed" });
  }
});

export default router;
