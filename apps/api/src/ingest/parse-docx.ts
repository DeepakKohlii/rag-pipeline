import mammoth from "mammoth";
import { IngestError, type ParsedDocument } from "./types.js";

/** DOCX → text via HTML so tables survive as " | "-separated rows. */
export async function parseDocx(buf: Buffer): Promise<ParsedDocument> {
  let html: string;
  try {
    ({ value: html } = await mammoth.convertToHtml({ buffer: buf }));
  } catch {
    throw new IngestError("This Word document could not be read.");
  }
  return { pages: [{ page: 1, text: htmlToText(html) }], pageCount: null, emptyPages: [] };
}

function htmlToText(html: string): string {
  // Cells wrap their text in <p>; drop those so a row stays on one line.
  html = html.replace(/<table[\s\S]*?<\/table>/gi, (t) => t.replace(/<\/?p[^>]*>/gi, " "));
  return decodeEntities(
    html
      .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, " | ")
      .replace(/<\/tr>/gi, "\n")
      .replace(/<\/table>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "- ")
      .replace(/<\/(p|h[1-6]|li|ul|ol)>/gi, "\n\n")
      .replace(/<[^>]+>/g, ""),
  )
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}
