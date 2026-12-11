import { ACCEPTED_FILE_TYPES } from "@rag/shared";

export const MAX_FILES_PER_BATCH = 100;
/** Matches the API's default MAX_UPLOAD_MB; checked here so a big file is refused before a slow upload. */
export const MAX_FILE_MB = 20;

export type PickedFile = { file: File; /** Path inside the dropped or chosen folder, e.g. "contracts/2024/lease.pdf". */ path: string };

type Entry = FileSystemEntry;
const isFile = (e: Entry): e is FileSystemFileEntry => e.isFile;
const isDir = (e: Entry): e is FileSystemDirectoryEntry => e.isDirectory;

/** Every file under a dropped entry, walking into subfolders. */
async function walk(entry: Entry, out: PickedFile[]): Promise<void> {
  if (isFile(entry)) {
    const file = await new Promise<File>((res, rej) => entry.file(res, rej));
    out.push({ file, path: entry.fullPath.replace(/^\//, "") });
  } else if (isDir(entry)) {
    const reader = entry.createReader();
    // readEntries returns results in batches (about 100 in Chrome) until it returns an empty one.
    for (;;) {
      const batch = await new Promise<Entry[]>((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const child of batch) await walk(child, out);
    }
  }
}

/** Files from a drop, including the contents of any dropped folders. */
export async function filesFromDrop(dt: DataTransfer): Promise<PickedFile[]> {
  const entries = Array.from(dt.items)
    .map((it) => (it.kind === "file" ? it.webkitGetAsEntry() : null))
    .filter((e): e is Entry => !!e);
  if (!entries.length) return Array.from(dt.files).map((file) => ({ file, path: file.name }));
  const out: PickedFile[] = [];
  for (const e of entries) await walk(e, out);
  return out;
}

/** Files from an <input type="file">, with folder paths when it was a folder picker. */
export const filesFromInput = (list: FileList): PickedFile[] =>
  Array.from(list).map((file) => ({ file, path: file.webkitRelativePath || file.name }));

const ext = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "");

export type Batch = {
  /** Files to upload, each with the document name to use. */
  upload: { file: File; name: string }[];
  /** Unsupported or hidden files left out, counted by extension. */
  skipped: Map<string, number>;
  /** Supported files over the size limit. */
  tooLarge: string[];
  /** Supported files beyond the per-batch cap. */
  overCap: number;
};

/**
 * Keep supported files, drop hidden/system files, cap the batch, and make names unique: two
 * "report.pdf" files from different subfolders would otherwise become versions of one document.
 */
export function prepareBatch(files: PickedFile[]): Batch {
  const skipped = new Map<string, number>();
  const supported: PickedFile[] = [];
  const tooLarge: string[] = [];
  for (const f of files) {
    const base = f.file.name;
    if (base.startsWith(".") || base.startsWith("~$")) continue; // .DS_Store, Office lock files
    if (!(ACCEPTED_FILE_TYPES as readonly string[]).includes(ext(base))) {
      const key = ext(base) || "no extension";
      skipped.set(key, (skipped.get(key) ?? 0) + 1);
      continue;
    }
    if (f.file.size > MAX_FILE_MB * 1024 * 1024) {
      tooLarge.push(base);
      continue;
    }
    supported.push(f);
  }

  const used = new Set<string>();
  const upload = supported.slice(0, MAX_FILES_PER_BATCH).map(({ file, path }) => {
    let name = file.name;
    if (used.has(name.toLowerCase())) {
      const parts = path.split("/");
      const folder = parts.length > 1 ? parts[parts.length - 2] : "copy";
      const dot = name.lastIndexOf(".");
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const e = dot > 0 ? name.slice(dot) : "";
      name = `${stem} (${folder})${e}`;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${stem} (${folder} ${n})${e}`;
    }
    used.add(name.toLowerCase());
    return { file, name };
  });
  return { upload, skipped, tooLarge, overCap: Math.max(0, supported.length - MAX_FILES_PER_BATCH) };
}
