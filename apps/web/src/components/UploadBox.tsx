"use client";

import type { UploadResponse } from "@rag/shared";
import { ACCEPTED_FILE_TYPES } from "@rag/shared";
import { useEffect, useRef, useState } from "react";
import { uploadFile } from "@/lib/api";
import { filesFromDrop, filesFromInput, MAX_FILE_MB, MAX_FILES_PER_BATCH, prepareBatch, type PickedFile } from "@/lib/collectFiles";
import { UploadIcon } from "./icons";

export function UploadBox({ onUploaded, onError }: { onUploaded: () => void; onError: (msg: string | null) => void }) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const busy = progress !== null;

  // React doesn't know the folder-picker attribute, so set it directly.
  useEffect(() => {
    folderInput.current?.setAttribute("webkitdirectory", "");
  }, []);

  async function send(picked: PickedFile[]) {
    if (!picked.length) return;
    const { upload, skipped, tooLarge, overCap } = prepareBatch(picked);
    const notes: string[] = [];
    if (skipped.size) {
      const n = [...skipped.values()].reduce((a, b) => a + b, 0);
      const kinds = [...skipped.keys()].join(", ");
      notes.push(`Skipped ${n} unsupported file${n === 1 ? "" : "s"} (${kinds}). Supported: PDF, DOCX, TXT, MD.`);
    }
    if (tooLarge.length)
      notes.push(`Too large (over ${MAX_FILE_MB} MB), not uploaded: ${tooLarge.map((n) => `"${n}"`).join(", ")}.`);
    if (overCap) notes.push(`Only the first ${MAX_FILES_PER_BATCH} files were uploaded; ${overCap} more were left out. Upload them separately.`);
    if (!upload.length) {
      onError(notes.join("\n") || "No supported files found.");
      return;
    }

    onError(null);
    setProgress({ done: 0, total: upload.length });
    let ok = 0;
    for (const [i, { file, name }] of upload.entries()) {
      try {
        const r = await uploadFile<UploadResponse>("/documents", file, {}, name);
        ok++;
        if (r.unchanged) notes.push(`"${name}" is identical to the current version, nothing changed.`);
        else if (r.document.current && r.document.current.version > 1)
          notes.push(`"${name}" replaced the previous version (now version ${r.document.current.version}).`);
        else if (name !== file.name) notes.push(`"${file.name}" was uploaded as "${name}" (another file had the same name).`);
      } catch (e) {
        notes.push(`${name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
      setProgress({ done: i + 1, total: upload.length });
      onUploaded();
    }
    if (upload.length > 1) notes.unshift(`Uploaded ${ok} of ${upload.length} files.`);
    onError(notes.length ? notes.join("\n") : null);
    setProgress(null);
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
          if (!busy) void filesFromDrop(e.dataTransfer).then(send);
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
            if (e.target.files) void send(filesFromInput(e.target.files));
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
          <span className="block text-sm font-medium">
            {progress
              ? progress.total > 1
                ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
                : "Uploading…"
              : drag
                ? "Drop files or folders"
                : "Upload documents"}
          </span>
          <span className="block text-xs text-zinc-500">PDF, DOCX, TXT, MD · up to 20 MB</span>
        </span>
      </label>
      {progress && progress.total > 1 && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-200">
          <div className="h-full bg-zinc-950 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
        </div>
      )}
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        disabled={busy}
        onChange={(e) => {
          if (e.target.files) void send(filesFromInput(e.target.files));
          e.target.value = "";
        }}
      />
      <p className="mt-1.5 flex items-center justify-between gap-2 px-1 text-[11px] text-zinc-400">
        <span className="truncate">Same name replaces the old version.</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => folderInput.current?.click()}
          className="shrink-0 font-medium text-zinc-600 hover:text-zinc-950 disabled:opacity-50"
        >
          Upload folder
        </button>
      </p>
    </div>
  );
}
