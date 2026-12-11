"use client";

import type { UploadResponse } from "@rag/shared";
import { ACCEPTED_FILE_TYPES } from "@rag/shared";
import { useState } from "react";
import { uploadFile } from "@/lib/api";
import { UploadIcon } from "./icons";

export function UploadBox({ onUploaded, onError }: { onUploaded: () => void; onError: (msg: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  async function send(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    onError(null);
    const notes: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const r = await uploadFile<UploadResponse>("/documents", file);
        if (r.unchanged) notes.push(`"${file.name}" is identical to the current version, nothing changed.`);
        else if (r.document.current && r.document.current.version > 1)
          notes.push(`"${file.name}" replaced the previous version (now version ${r.document.current.version}).`);
      } catch (e) {
        notes.push(`${file.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
      onUploaded();
    }
    onError(notes.length ? notes.join("\n") : null);
    setBusy(false);
  }

  return (
    <div>
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void send(e.dataTransfer.files);
      }}
      className={`group flex cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3 transition ${
        drag ? "border-zinc-950 bg-white" : "border-zinc-300 bg-white/60 hover:border-zinc-400 hover:bg-white"
      } ${busy ? "pointer-events-none opacity-70" : ""}`}
    >
      <input
        type="file"
        multiple
        hidden
        disabled={busy}
        accept={ACCEPTED_FILE_TYPES.join(",")}
        onChange={(e) => {
          void send(e.target.files);
          e.target.value = "";
        }}
      />
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition group-hover:border-zinc-300">
        {busy ? (
          <span className="size-4 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-950" />
        ) : (
          <UploadIcon />
        )}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{busy ? "Uploading…" : drag ? "Drop to upload" : "Upload documents"}</span>
        <span className="block text-xs text-zinc-500">PDF, DOCX, TXT, MD · up to 20 MB</span>
      </span>
    </label>
    <p className="mt-1.5 px-1 text-[11px] text-zinc-400">Same file name replaces the old version.</p>
    </div>
  );
}
