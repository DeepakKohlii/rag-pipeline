"use client";

import type { DocumentDto, UploadResponse } from "@rag/shared";
import { ACCEPTED_FILE_TYPES } from "@rag/shared";
import { useRef, useState } from "react";
import { api, uploadFile } from "@/lib/api";
import { AlertIcon, FileIcon, RefreshIcon, SparkIcon, TrashIcon } from "./icons";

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
  if (s === "ready") return null;
  return s === "failed" ? (
    <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-red-200">Failed</span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
      <span className="size-1.5 animate-pulse rounded-full bg-zinc-950" />
      Indexing
    </span>
  );
}

const ext = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toUpperCase().slice(0, 4) : "DOC");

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
    return (
      <div className="rounded-xl border border-zinc-200 bg-white px-4 py-8 text-center">
        <FileIcon className="mx-auto text-zinc-400" width={20} height={20} />
        <p className="mt-2 text-sm font-medium">No documents yet</p>
        <p className="mt-1 text-xs text-zinc-500">Upload a file to start asking questions.</p>
      </div>
    );
  }

  const action = "inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950";

  return (
    <>
      <input ref={versionInput} type="file" hidden accept={ACCEPTED_FILE_TYPES.join(",")} onChange={onVersionPicked} />
      <ul className="space-y-2">
        {documents.map((doc) => {
          const v = doc.current;
          const ready = v?.status === "ready";
          const showSummary = ready && v.summary && openSummary === doc.id;
          return (
            <li key={doc.id} className="group rounded-xl border border-zinc-200 bg-white p-3 transition hover:border-zinc-300">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-8 shrink-0 place-items-center rounded-md border border-zinc-200 bg-zinc-50 font-mono text-[9px] font-semibold text-zinc-600">
                  {ext(doc.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium" title={doc.name}>
                      {doc.name}
                    </span>
                    <StatusBadge doc={doc} />
                  </div>
                  {v && (
                    <p className="mt-0.5 text-xs text-zinc-500">
                      v{v.version} · {fmtSize(v.sizeBytes)}
                      {v.pageCount != null && ` · ${v.pageCount} page${v.pageCount === 1 ? "" : "s"}`}
                    </p>
                  )}
                </div>
              </div>

              {v?.status === "failed" && v.error && (
                <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs leading-relaxed text-red-700">{v.error}</p>
              )}
              {ready && v.emptyPages.length > 0 && (
                <p className="mt-2 flex gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs leading-relaxed text-amber-900">
                  <AlertIcon width={14} height={14} className="mt-px shrink-0" />
                  <span>
                    {v.emptyPages.length === 1 ? "Page" : "Pages"} {pageRanges(v.emptyPages)} had no readable text (scanned or
                    blank) and {v.emptyPages.length === 1 ? "was" : "were"} skipped. Answers can&apos;t use{" "}
                    {v.emptyPages.length === 1 ? "it" : "them"}.
                  </span>
                </p>
              )}
              {showSummary && (
                <div className="mt-2 rounded-lg bg-zinc-50 p-2.5 text-xs leading-relaxed text-zinc-700">
                  <p className="whitespace-pre-line">{v.summary}</p>
                  <p className="mt-1.5 text-[11px] text-zinc-400">AI-written from excerpts. Check the document for details.</p>
                </div>
              )}

              <div className="-mx-1.5 mt-2 flex items-center gap-0.5 text-xs">
                {ready && v.summary && (
                  <button onClick={() => setOpenSummary(openSummary === doc.id ? null : doc.id)} className={action}>
                    <SparkIcon width={13} height={13} />
                    {openSummary === doc.id ? "Hide overview" : "Overview"}
                  </button>
                )}
                <button
                  onClick={() => {
                    versionTarget.current = doc.id;
                    versionInput.current?.click();
                  }}
                  className={action}
                >
                  <RefreshIcon width={13} height={13} />
                  New version
                </button>
                <button onClick={() => remove(doc)} className={`${action} ml-auto hover:bg-red-50 hover:text-red-700`} title="Delete">
                  <TrashIcon width={13} height={13} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
