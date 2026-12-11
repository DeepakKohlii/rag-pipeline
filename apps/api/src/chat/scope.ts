import { sql } from "../db/client.js";
import type { RetrievedChunk } from "./retrieve.js";

export type ReadyDoc = { id: string; name: string };

export async function readyDocuments(userId: string): Promise<ReadyDoc[]> {
  const rows = await sql`
    select d.id, d.name from documents d
    join document_versions v on v.id = d.current_version_id and v.status = 'ready'
    where d.user_id = ${userId}`;
  return rows.map((r) => ({ id: r.id, name: r.name }));
}

const norm = (s: string) => s.toLowerCase().replace(/[_\s]+/g, " ");
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Documents the question names, by file name with or without its extension ("lease", "2016904.pdf"). */
export function mentionedDocuments(question: string, docs: ReadyDoc[]): ReadyDoc[] {
  const q = norm(question);
  return docs.filter((d) => {
    const full = norm(d.name);
    const base = full.replace(/\.[a-z0-9]{2,4}$/, "");
    if (q.includes(full)) return true;
    return base.length >= 4 && new RegExp(`(^|[^a-z0-9])${escapeRe(base)}([^a-z0-9]|$)`).test(q);
  });
}

/** "Summarize X", "what is this document about", "give me an overview"... */
export function isOverviewQuestion(question: string): boolean {
  return /\b(summar(y|ies|ise|ize|ised|ized)|overview|gist|tl;?dr|main (points|topics|ideas)|key (points|takeaways))\b|\bwhat(?:'s| is| are)\b.{0,60}\babout\b/i.test(
    question,
  );
}

/**
 * For overview questions similarity search is the wrong tool: it returns the passages most like
 * the word "summary". Instead take passages spread evenly through each document, in order, so
 * the answer covers the whole thing. Same user/current-version/ready scoping as retrieve().
 */
export async function sampleDocuments(userId: string, documentIds: string[], total = 10): Promise<RetrievedChunk[]> {
  if (!documentIds.length) return [];
  const perDoc = Math.max(2, Math.floor(total / documentIds.length));
  const rows = await sql`
    with e as (
      select c.id, c.document_id, c.ordinal, c.page_start, c.page_end, c.content,
             d.name as document_name, v.version, v.page_count,
             row_number() over (partition by c.document_id order by c.ordinal) - 1 as rn,
             count(*) over (partition by c.document_id) as cnt
      from chunks c
      join documents d on d.id = c.document_id and d.current_version_id = c.version_id
      join document_versions v on v.id = c.version_id and v.status = 'ready'
      where c.user_id = ${userId} and c.document_id = any(${documentIds}::uuid[])
    )
    select * from e
    where cnt <= ${perDoc}
       or rn = any(array(select round(g * (cnt - 1)::numeric / (${perDoc} - 1))::int from generate_series(0, ${perDoc} - 1) g))
    order by document_name, ordinal`;
  return rows.map((r) => ({
    id: r.id,
    documentId: r.document_id,
    documentName: r.document_name,
    version: r.version,
    pageStart: r.page_start,
    pageEnd: r.page_end,
    paginated: r.page_count != null,
    content: r.content,
    similarity: 1,
    keywordHit: true,
    score: 1,
  }));
}

/** Every document of the user with its current version's details, for questions about the library itself. */
export async function libraryOverview(userId: string): Promise<string> {
  const rows = await sql`
    select d.name, v.version, v.status, v.page_count, v.size_bytes, v.chunk_count,
           coalesce(array_length(v.empty_pages, 1), 0) as skipped, d.created_at, v.created_at as version_at
    from documents d left join document_versions v on v.id = d.current_version_id
    where d.user_id = ${userId}
    order by d.created_at`;
  if (!rows.length) return "The user has no documents.";
  return rows
    .map((r) => {
      const parts = [
        `type ${String(r.name).split(".").pop()?.toUpperCase() ?? "?"}`,
        `version ${r.version}`,
        r.status === "processing" ? "still indexing" : r.status === "failed" ? "failed to index" : "ready",
        r.page_count != null ? `${r.page_count} pages` : null,
        `${Math.max(1, Math.round(Number(r.size_bytes) / 1024))} KB`,
        Number(r.skipped) ? `${r.skipped} unreadable page(s) skipped` : null,
        `first uploaded ${new Date(r.created_at).toISOString().slice(0, 10)}`,
        r.version > 1 ? `current version uploaded ${new Date(r.version_at).toISOString().slice(0, 10)}` : null,
      ].filter(Boolean);
      return `- ${r.name}: ${parts.join(", ")}`;
    })
    .join("\n");
}
