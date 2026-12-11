import type { ApiError } from "@rag/shared";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as (ApiError & { code?: string }) | null;
    throw new ApiRequestError(body?.error ?? `Request failed (${res.status})`, res.status, body?.code);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** Multipart upload (no JSON content-type: the browser sets the boundary). */
export async function uploadFile<T>(
  path: string,
  file: File,
  fields: Record<string, string> = {},
  /** Document name to use instead of the file's own name. */
  name?: string,
): Promise<T> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append("file", file, name ?? file.name);
  const res = await fetch(`/api${path}`, { method: "POST", body: form, credentials: "include" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(body?.error ?? `Upload failed (${res.status})`, res.status);
  }
  return (await res.json()) as T;
}
