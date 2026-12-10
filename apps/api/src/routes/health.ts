import { Router } from "express";
import type { HealthResponse } from "@rag/shared";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  const body: HealthResponse = { status: "ok" };
  res.json(body);
});
