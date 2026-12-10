import type { NextFunction, Request, Response } from "express";
import { getSessionUser, SESSION_COOKIE } from "./session.js";

export type AuthedUser = { id: string; email: string };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthedUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || !token) {
    res.status(401).json({ error: "Not signed in" });
    return;
  }
  const user = await getSessionUser(token);
  if (!user) {
    res.status(401).json({ error: "Session expired" });
    return;
  }
  req.user = user;
  next();
}
