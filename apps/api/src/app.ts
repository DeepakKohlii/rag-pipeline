import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./env.js";
import { healthRouter } from "./routes/health.js";
import { authRouter } from "./routes/auth.js";
import { documentsRouter, uploadErrorHandler } from "./routes/documents.js";
import { chatRouter } from "./routes/chat.js";

export function createApp() {
  const app = express();

  // Behind Render's proxy: needed for correct client IPs (rate limiting) and secure cookies.
  // Lets rate limits see the real client address behind our own proxies, and no further.
  app.set("trust proxy", env.TRUST_PROXY);
  app.use(helmet());
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use("/health", healthRouter);
  app.use("/auth", authRouter);
  app.use("/documents", documentsRouter, uploadErrorHandler);
  app.use("/chat", chatRouter);

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  };
  app.use(onError);

  return app;
}
