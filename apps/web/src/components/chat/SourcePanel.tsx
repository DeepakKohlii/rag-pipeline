"use client";

import type { SourceDto } from "@rag/shared";
import { useEffect } from "react";
import { pagesLabel, type SourceState } from "./sourceLabel";

export function SourcePanel({
  source,
  state,
  onClose,
}: {
  source: SourceDto;
  state: SourceState;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pages = pagesLabel(source);
  return (
    <aside className="flex h-full w-full flex-col border-l border-zinc-200 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200 p-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Source {source.n}</p>
          <p className="truncate font-medium">{source.documentName}</p>
          <p className="text-xs text-zinc-500">
            Version {source.version}
            {pages && ` · ${pages}`}
          </p>
        </div>
        <button onClick={onClose} className="rounded-md px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100" aria-label="Close source">
          ✕
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {state === "deleted" ? (
          <p className="text-sm text-zinc-500">This document has been deleted, so its text is no longer shown.</p>
        ) : (
          <>
            {state === "outdated" && (
              <p className="mb-3 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
                A newer version of this document was uploaded after this answer. This passage is from version {source.version} and may be out of date. Ask again to get an answer from the current version.
              </p>
            )}
            <p className="mb-2 text-xs text-zinc-500">Exact passage the answer was based on:</p>
            <pre className="whitespace-pre-wrap break-words rounded-md bg-zinc-50 p-3 font-sans text-sm leading-relaxed text-zinc-800">
              {source.excerpt}
            </pre>
          </>
        )}
      </div>
    </aside>
  );
}
