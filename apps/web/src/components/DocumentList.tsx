"use client";

import type { DocumentDto, UploadResponse } from "@rag/shared";
import { ACCEPTED_FILE_TYPES } from "@rag/shared";
import { useRef } from "react";
import { api, uploadFile } from "@/lib/api";

const fmtSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

function StatusBadge({ doc }: { doc: DocumentDto }) {
  const s = doc.current?.status;
  const styles =
    s === "ready"
      ? "bg-emerald-50 text-emerald-700"
      : s === "failed"
        ? "bg-red-50 text-red-700"
        : "bg-amber-50 text-amber-700";
  const label = s === "ready" ? "Ready" : s === "failed" ? "Failed" : "Indexing…";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles}`}>{label}</span>;
}

export function DocumentList({
  documents,
  onChange,
  onError,
}: {
  documents: DocumentDto[];
  onChange: () => void;
  onError: (msg: string | null) => void;
}) {
  const versionInput = useRef<HTMLInputElement>(null);
  const versionTarget = useRef<string | null>(null);

  async function remove(doc: DocumentDto) {
    if (!confirm(`Delete "${doc.name}"?\n\nThe file, all its versions and everything indexed from it will be permanently removed.`)) return;
    try {
      await api(`/documents/${doc.id}`, { method: "DELETE" });
      onChange();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  async function onVersionPicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !versionTarget.current) return;
    onError(null);
    try {
      const r = await uploadFile<UploadResponse>("/documents", file, { documentId: versionTarget.current });
      if (r.unchanged) onError(`"${file.name}" is identical to the current version, nothing changed.`);
      onChange();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed");
    }
  }

  if (!documents.length) {
    return <p className="py-10 text-center text-sm text-zinc-500">No documents yet. Upload one to get started.</p>;
  }

  return (
    <>
      <input ref={versionInput} type="file" hidden accept={ACCEPTED_FILE_TYPES.join(",")} onChange={onVersionPicked} />
      <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200">
        {documents.map((doc) => {
          const v = doc.current;
          return (
            <li key={doc.id} className="flex items-start justify-between gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{doc.name}</span>
                  <StatusBadge doc={doc} />
                </div>
                {v && (
                  <p className="mt-1 text-xs text-zinc-500">
                    Version {v.version} · {fmtSize(v.sizeBytes)}
                    {v.pageCount != null && ` · ${v.pageCount} page${v.pageCount === 1 ? "" : "s"}`}
                    {v.chunkCount != null && ` · ${v.chunkCount} passage${v.chunkCount === 1 ? "" : "s"} indexed`}
                    {` · uploaded ${new Date(v.createdAt).toLocaleString()}`}
                  </p>
                )}
                {v?.status === "failed" && v.error && <p className="mt-1 text-xs text-red-600">{v.error}</p>}
              </div>
              <div className="flex shrink-0 gap-2 text-sm">
                <button
                  onClick={() => {
                    versionTarget.current = doc.id;
                    versionInput.current?.click();
                  }}
                  className="rounded-md border border-zinc-300 px-2.5 py-1 hover:bg-zinc-50"
                >
                  New version
                </button>
                <button onClick={() => remove(doc)} className="rounded-md border border-zinc-300 px-2.5 py-1 text-red-600 hover:bg-red-50">
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
