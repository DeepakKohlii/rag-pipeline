import { parseDocx } from "./parse-docx.js";
import { parsePdf } from "./parse-pdf.js";
import { IngestError, type ParsedDocument } from "./types.js";

export const SUPPORTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"] as const;
export type FileKind = "pdf" | "docx" | "text";

export function detectKind(filename: string, buf: Buffer): FileKind {
  const ext = filename.toLowerCase().slice(filename.lastIndexOf("."));
  if (ext === ".pdf") {
    if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") throw new IngestError("This file isn't a valid PDF.");
    return "pdf";
  }
  if (ext === ".docx") {
    if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new IngestError("This file isn't a valid .docx document.");
    return "docx";
  }
  if (ext === ".txt" || ext === ".md") {
    if (buf.subarray(0, 8192).includes(0)) throw new IngestError("This file doesn't look like plain text.");
    return "text";
  }
  throw new IngestError(`Unsupported file type. Upload ${SUPPORTED_EXTENSIONS.join(", ")}.`);
}

export async function parseFile(kind: FileKind, buf: Buffer): Promise<ParsedDocument> {
  const doc =
    kind === "pdf"
      ? await parsePdf(buf)
      : kind === "docx"
        ? await parseDocx(buf)
        : { pages: [{ page: 1, text: buf.toString("utf8").replace(/\r\n/g, "\n") }], pageCount: null, emptyPages: [] };

  if (!doc.pages.some((p) => p.text.trim())) throw new IngestError("This document has no readable text.");
  return doc;
}
