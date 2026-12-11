import { hash, verify } from "@node-rs/argon2";
import { LoginSchema, SignupSchema, type MeResponse } from "@rag/shared";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { sql as rawSql, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
import { requireAuth } from "../auth/middleware.js";
import {
  createSession,
  deleteSession,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "../auth/session.js";

export const authRouter = Router();

const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, try again later" },
});

authRouter.post("/signup", credentialLimiter, async (req, res) => {
  const parsed = SignupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();

  const passwordHash = await hash(parsed.data.password);
  const [user] = await db
    .insert(users)
    .values({ email, passwordHash })
    .onConflictDoNothing()
    .returning({ id: users.id, email: users.email });

  if (!user) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }

  const token = await createSession(user.id);
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
  const body: MeResponse = { user };
  res.status(201).json(body);
});

authRouter.post("/login", credentialLimiter, async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email or password" });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();

  const [user] = await db
    .select()
    .from(users)
    .where(eq(rawSql`lower(${users.email})`, email))
    .limit(1);

  // Saying which part is wrong reveals whether an email is registered. Sign-up already reveals
  // that ("account already exists"), so hiding it here would only cost usability; the rate
  // limit above is what slows down anyone probing for accounts.
  if (!user) {
    res.status(401).json({ error: "No account found with this email. Create one to get started.", code: "no_account" });
    return;
  }
  if (!(await verify(user.passwordHash, parsed.data.password))) {
    res.status(401).json({ error: "Incorrect password. Try again.", code: "wrong_password" });
    return;
  }

  const token = await createSession(user.id);
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
  const body: MeResponse = { user: { id: user.id, email: user.email } };
  res.json(body);
});

authRouter.post("/logout", async (req, res) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token === "string" && token) await deleteSession(token);
  const { maxAge: _maxAge, ...clearOpts } = sessionCookieOptions();
  res.clearCookie(SESSION_COOKIE, clearOpts);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, (req, res) => {
  const body: MeResponse = { user: req.user! };
  res.json(body);
});
