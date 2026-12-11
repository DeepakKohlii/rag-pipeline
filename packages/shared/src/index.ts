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
  /** Pages with no extractable text (scanned or blank); answers can't use them. */
  emptyPages: number[];
  /** Short AI-written overview of the document, or null if it couldn't be made. */
  summary: string | null;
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

// ---------- chat ----------
export const ChatRequestSchema = z.object({
  question: z.string().trim().min(1, "Ask a question").max(2000, "Question is too long"),
  /** Previous turns, oldest first; used only to understand follow-up questions. */
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
    .max(20)
    .default([]),
  /** Limit the search to these documents; empty means all of the user's documents. */
  documentIds: z.array(z.uuid()).max(100).default([]),
});
export type ChatRequest = z.input<typeof ChatRequestSchema>;

export type SourceDto = {
  /** The number the answer cites, as in [1]. */
  n: number;
  documentId: string;
  documentName: string;
  version: number;
  pageStart: number;
  pageEnd: number;
  paginated: boolean;
  excerpt: string;
};

/** Server-sent events emitted by POST /chat, in order: sources, token*, done | error. */
export type ChatEvent =
  | { type: "sources"; sources: SourceDto[]; searchedQuery: string }
  | { type: "token"; text: string }
  | {
      type: "done";
      /** The documents don't contain the answer; the text explains what is missing. */
      notFound: boolean;
      /** Source numbers the answer actually cites (invalid citations removed). */
      cited: number[];
      /** An answer that cites nothing should not be trusted. */
      unverified: boolean;
      /** The question could mean several documents: the text asks which, these are the choices. */
      clarify?: { documentId: string; documentName: string }[];
    }
  | { type: "error"; message: string };
