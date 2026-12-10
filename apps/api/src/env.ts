import { z } from "zod";

const EnvSchema = z.object({
  API_PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  EMBEDDINGS_API_KEY: z.string().optional(),
});

export const env = EnvSchema.parse(process.env);
