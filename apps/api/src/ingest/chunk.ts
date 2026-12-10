import type { ParsedPage } from "./types.js";

export type Chunk = { content: string; pageStart: number; pageEnd: number };

// bge-small reads at most 512 tokens; ~4 chars per token keeps us well under that.
const TARGET = 1100;
const MAX = 1600;
const OVERLAP = 200;

type Block = { text: string; page: number; table?: { header: string; rows: string[] } };



export function chunkPages(pages: ParsedPage[]): Chunk[] {
  const blocks = withTableHeaders(pages.flatMap(toBlocks)).flatMap(splitBlock);
  const chunks: Chunk[] = [];
  let cur: Block[] = [];
  let len = 0;
  let fresh = 0; // blocks in `cur` not already emitted as overlap

  const flush = () => {
    chunks.push({
      content: cur.map((b) => b.text).join("\n\n"),
      pageStart: cur[0]!.page,
      pageEnd: cur[cur.length - 1]!.page,
    });
    // Carry a short prose tail forward so a thought that straddles the boundary is
    // retrievable from either side.
    const last = cur[cur.length - 1]!;
    cur = !last.table && last.text.length <= OVERLAP ? [last] : [];
    len = cur.reduce((n, b) => n + b.text.length, 0);
    fresh = 0;
  };

  for (const block of blocks) {
    if (fresh > 0 && len + block.text.length > TARGET) flush();
    cur.push(block);
    len += block.text.length + 2;
    fresh++;
  }
  if (fresh > 0) flush();
  return chunks;
}

const columns = (line: string) => line.split(" | ").length;

function toBlocks(p: ParsedPage): Block[] {
  return p.text
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text) => {
      const lines = text.split("\n");
      const tabular = lines.filter((l) => l.includes(" | ")).length;
      const isTable = lines.length >= 2 && tabular / lines.length >= 0.6;
      return isTable ? { text, page: p.page, table: { header: lines[0]!, rows: lines.slice(1) } } : { text, page: p.page };
    });
}

/** A table that starts a page right after a same-shaped table on the previous page continues it. */
function withTableHeaders(blocks: Block[]): Block[] {
  for (let i = 1; i < blocks.length; i++) {
    const prev = blocks[i - 1]!;
    const b = blocks[i]!;
    if (!b.table || !prev.table || b.page !== prev.page + 1) continue;
    if (columns(b.table.header) !== columns(prev.table.header)) continue;
    const firstPageBlock = blocks.findIndex((x) => x.page === b.page) === i;
    if (!firstPageBlock) continue;
    b.table = { header: prev.table.header, rows: b.text.split("\n") };
    b.text = `${b.table.header}\n${b.text}`;
  }
  return blocks;
}

function splitBlock(block: Block): Block[] {
  if (block.text.length <= MAX) return [block];
  if (block.table) {
    const { header, rows } = block.table;
    return pack(rows, MAX - header.length - 1).map((body) => ({ ...block, text: `${header}\n${body}` }));
  }
  // Prose: split on lines, then sentences, then hard-wrap as a last resort.
  const units = block.text
    .split("\n")
    .flatMap((l) => (l.length > MAX ? l.split(/(?<=[.!?;:])\s+/) : [l]))
    .flatMap((u) => (u.length > MAX ? u.match(new RegExp(`[\\s\\S]{1,${MAX}}`, "g"))! : [u]));
  return pack(units, TARGET).map((text) => ({ text, page: block.page }));
}

function pack(units: string[], limit: number): string[] {
  const out: string[] = [];
  let buf = "";
  for (const u of units) {
    if (buf && buf.length + u.length + 1 > limit) {
      out.push(buf);
      buf = "";
    }
    buf = buf ? `${buf}\n${u}` : u;
  }
  if (buf) out.push(buf);
  return out;
}
