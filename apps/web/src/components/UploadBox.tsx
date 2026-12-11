"use client";

import type { UploadResponse } from "@rag/shared";
import { ACCEPTED_FILE_TYPES } from "@rag/shared";
import { useState } from "react";
import { uploadFile } from "@/lib/api";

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
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed p-5 text-center text-sm transition ${
        drag ? "border-zinc-900 bg-zinc-50" : "border-zinc-300 hover:border-zinc-400"
      }`}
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
      <span className="font-medium">{busy ? "Uploading…" : "Drop files here or click to upload"}</span>
      <span className="text-xs text-zinc-500">PDF, .docx, .txt, .md · max 20 MB<br />Same file name replaces the old version</span>
    </label>
  );
}
