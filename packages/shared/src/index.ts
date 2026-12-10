// Types and zod schemas shared by web and api: the API contract lives here.
import { z } from "zod";

export type HealthResponse = { status: "ok" };

export const SignupSchema = z.object({
  email: z.email("Enter a valid email").max(254),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(200, "Password is too long"),
});
export type SignupInput = z.infer<typeof SignupSchema>;

export const LoginSchema = z.object({
  email: z.string().max(254),
  password: z.string().max(200),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export type PublicUser = { id: string; email: string };
export type MeResponse = { user: PublicUser };
export type ApiError = { error: string };
