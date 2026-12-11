import { getDocumentProxy } from "unpdf";
import { IngestError, type ParsedDocument } from "./types.js";

type Item = { str: string; x: number; y: number; w: number; h: number };

export async function parsePdf(buf: Buffer): Promise<ParsedDocument> {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buf));
  } catch {
    throw new IngestError("This PDF could not be opened. It may be corrupted or password-protected.");
  }

  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      items.push({
        str: it.str,
        x: it.transform[4],
        y: it.transform[5],
        w: it.width,
        h: Math.abs(it.transform[3]) || it.height || 10,
      });
    }
    pages.push({ page: i, text: itemsToText(items) });
    page.cleanup();
  }
  await pdf.cleanup();

  const chars = pages.reduce((n, p) => n + p.text.replace(/\s/g, "").length, 0);
  if (chars < 20 * Math.max(1, pages.length) && chars < 200) {
    throw new IngestError(
      "No readable text found. This looks like a scanned PDF (images only); scanned documents need OCR, which isn't supported yet.",
    );
  }
  // A page with almost no text is an image (a scan) or blank. We can't read it without OCR,
  // so record it and tell the user instead of silently answering without it.
  const emptyPages = pages.filter((p) => p.text.replace(/\s/g, "").length < 20).map((p) => p.page);
  return { pages, pageCount: pages.length, emptyPages };
}

function itemsToText(items: Item[]): string {
  // Top of page first (PDF y grows upward), then left to right.
  items.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: { y: number; h: number; items: Item[] }[] = [];
  for (const it of items) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.y - it.y) <= Math.max(2, Math.min(line.h, it.h) * 0.5)) {
      line.items.push(it);
    } else {
      lines.push({ y: it.y, h: it.h, items: [it] });
    }
  }

  const out: string[] = [];
  let prev: { y: number; h: number } | null = null;
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    let text = "";
    let end = -Infinity;
    for (const it of line.items) {
      const gap = it.x - end;
      if (text) {
        // A word space is ~0.28 em; cell padding is usually larger; anything well beyond that is a column gap.
        const afterBullet = /^[•●▪◦‣\-–*]$/.test(text.trim());
        if (gap > it.h * 0.4 && !afterBullet) text += " | ";
        else if ((gap > it.h * 0.1 || afterBullet) && !text.endsWith(" ") && !it.str.startsWith(" ")) text += " ";
      }
      text += it.str;
      end = it.x + it.w;
    }
    const bothRows = text.includes(" | ") && out.at(-1)?.includes(" | ");
    if (prev && !bothRows && prev.y - line.y > Math.max(prev.h, line.h) * 1.8) out.push("");
    out.push(text.replace(/\s+/g, " ").trim());
    prev = line;
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
