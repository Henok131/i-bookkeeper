import type { Request, Response, NextFunction } from "express";
import { getUserFromAuthHeader } from "../lib/supabase";

export interface AuthInfo {
  userId: string;
  email?: string;
  token: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthInfo;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = await getUserFromAuthHeader(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  req.auth = { userId: user.id, email: user.email, token: user.token };
  return next();
}
