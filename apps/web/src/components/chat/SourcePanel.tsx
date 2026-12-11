"use client";

import type { SourceDto } from "@rag/shared";
import { useEffect } from "react";
import { pagesLabel, type SourceState } from "./sourceLabel";
import { AlertIcon, XIcon } from "../icons";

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
    <aside className="flex h-full w-full flex-col border-l border-zinc-200 bg-zinc-50/70">
      <div className="flex items-start justify-between gap-3 border-b border-zinc-200 bg-white px-5 py-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            <span className="grid h-4 min-w-4 place-items-center rounded bg-zinc-950 px-1 text-[10px] text-white">{source.n}</span>
            Source
          </p>
          <p className="mt-1.5 truncate font-medium" title={source.documentName}>
            {source.documentName}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">
            Version {source.version}
            {pages && ` · ${pages}`}
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-950"
          aria-label="Close source"
        >
          <XIcon />
        </button>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto p-5">
        {state === "deleted" ? (
          <p className="rounded-lg border border-zinc-200 bg-white p-3 text-sm text-zinc-500">
            This document has been deleted, so its text is no longer shown.
          </p>
        ) : (
          <>
            {state === "outdated" && (
              <p className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                <AlertIcon width={14} height={14} className="mt-px shrink-0" />
                <span>
                  A newer version of this document was uploaded after this answer. This passage is from version {source.version}{" "}
                  and may be out of date. Ask again to get an answer from the current version.
                </span>
              </p>
            )}
            <p className="mb-2 text-xs text-zinc-500">The exact passage the answer was based on</p>
            <blockquote className="whitespace-pre-wrap break-words rounded-xl border border-zinc-200 bg-white p-4 text-[13px] leading-relaxed text-zinc-800 shadow-sm">
              {source.excerpt}
            </blockquote>
          </>
        )}
      </div>
      <p className="border-t border-zinc-200 px-5 py-3 text-[11px] text-zinc-400">Press Esc to close</p>
    </aside>
  );
}
