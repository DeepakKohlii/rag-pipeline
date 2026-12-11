"use client";

import type { DocumentDto, UploadResponse } from "@rag/shared";
import { ACCEPTED_FILE_TYPES } from "@rag/shared";
import { useRef, useState } from "react";
import { api, uploadFile } from "@/lib/api";

const fmtSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** [3,4,5,9] -> "3–5, 9" */
function pageRanges(pages: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (pages[j + 1] === pages[j]! + 1) j++;
    out.push(j > i ? `${pages[i]}–${pages[j]}` : `${pages[i]}`);
    i = j;
  }
  return out.join(", ");
}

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
  onChange: (deletedId?: string) => void;
  onError: (msg: string | null) => void;
}) {
  const versionInput = useRef<HTMLInputElement>(null);
  const versionTarget = useRef<string | null>(null);
  const [openSummary, setOpenSummary] = useState<string | null>(null);

  async function remove(doc: DocumentDto) {
    if (!confirm(`Delete "${doc.name}"?\n\nThe file, all its versions and everything indexed from it will be permanently removed.`)) return;
    try {
      await api(`/documents/${doc.id}`, { method: "DELETE" });
      onChange(doc.id);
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
    return <p className="py-6 text-center text-sm text-zinc-500">No documents yet.</p>;
  }

  return (
    <>
      <input ref={versionInput} type="file" hidden accept={ACCEPTED_FILE_TYPES.join(",")} onChange={onVersionPicked} />
      <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200">
        {documents.map((doc) => {
          const v = doc.current;
          return (
            <li key={doc.id} className="p-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{doc.name}</span>
                  <StatusBadge doc={doc} />
                </div>
                {v && (
                  <p className="mt-1 text-xs text-zinc-500">
                    v{v.version} · {fmtSize(v.sizeBytes)}
                    {v.pageCount != null && ` · ${v.pageCount} page${v.pageCount === 1 ? "" : "s"}`}
                    {v.chunkCount != null && ` · ${v.chunkCount} passage${v.chunkCount === 1 ? "" : "s"}`}
                  </p>
                )}
                {v?.status === "failed" && v.error && <p className="mt-1 text-xs text-red-600">{v.error}</p>}
                {v?.status === "ready" && v.emptyPages.length > 0 && (
                  <p className="mt-1 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
                    {v.emptyPages.length === 1 ? "Page" : "Pages"} {pageRanges(v.emptyPages)} had no readable text (scanned
                    or blank) and {v.emptyPages.length === 1 ? "was" : "were"} skipped. Answers can&apos;t use{" "}
                    {v.emptyPages.length === 1 ? "it" : "them"}.
                  </p>
                )}
                {v?.status === "ready" && v.summary && openSummary === doc.id && (
                  <div className="mt-2 rounded bg-zinc-50 p-2 text-xs leading-relaxed text-zinc-700">
                    <p className="whitespace-pre-line">{v.summary}</p>
                    <p className="mt-1 text-[11px] text-zinc-400">AI-written from excerpts; check the document for details.</p>
                  </div>
                )}
              </div>
              <div className="mt-2 flex gap-3 text-xs">
                {v?.status === "ready" && v.summary && (
                  <button
                    onClick={() => setOpenSummary(openSummary === doc.id ? null : doc.id)}
                    className="text-zinc-600 hover:text-zinc-900 hover:underline"
                  >
                    {openSummary === doc.id ? "Hide overview" : "Overview"}
                  </button>
                )}
                <button
                  onClick={() => {
                    versionTarget.current = doc.id;
                    versionInput.current?.click();
                  }}
                  className="text-zinc-600 hover:text-zinc-900 hover:underline"
                >
                  Upload new version
                </button>
                <button onClick={() => remove(doc)} className="text-red-600 hover:underline">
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
