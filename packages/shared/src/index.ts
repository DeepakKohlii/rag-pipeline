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

// ---------- documents ----------
export type VersionStatus = "processing" | "ready" | "failed";

export type DocumentVersionDto = {
  id: string;
  version: number;
  filename: string;
  sizeBytes: number;
  status: VersionStatus;
  error: string | null;
  pageCount: number | null;
  chunkCount: number | null;
  createdAt: string;
  indexedAt: string | null;
};

export type DocumentDto = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  current: DocumentVersionDto | null;
};

export type ListDocumentsResponse = { documents: DocumentDto[] };
export type DocumentDetailResponse = { document: DocumentDto; versions: DocumentVersionDto[] };
export type UploadResponse = { document: DocumentDto; unchanged: boolean };

export const ACCEPTED_FILE_TYPES = [".pdf", ".docx", ".txt", ".md"] as const;
