import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().optional(),
  API_PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  MODEL_CACHE_DIR: z.string().optional(),
  MAX_UPLOAD_MB: z.coerce.number().default(20),
  GROQ_API_KEYS: z
    .string()
    .default("")
    .transform((s) => s.split(",").map((k) => k.trim()).filter(Boolean)),
  GROQ_MODEL: z.string().default("openai/gpt-oss-120b"),
  /** How many reverse proxies sit in front of the API (Caddy + Next.js in production). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
});

export const env = EnvSchema.parse(process.env);
export const isProd = env.NODE_ENV === "production";
// Render and most hosts inject PORT; fall back to API_PORT locally.
export const port = env.PORT ?? env.API_PORT;
