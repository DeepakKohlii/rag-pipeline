import { sql } from "../db/client.js";
import { embedQuery } from "../ingest/embed.js";

export type RetrievedChunk = {
  id: string;
  documentId: string;
  documentName: string;
  version: number;
  pageStart: number;
  pageEnd: number;
  paginated: boolean;
  content: string;
  similarity: number;
  keywordHit: boolean;
  score: number;
};

const CANDIDATES = 30;
const RRF_K = 60;

/**
 * Hybrid retrieval: pgvector cosine search + Postgres full-text search, merged with
 * reciprocal rank fusion. Vectors catch paraphrases ("end the lease" ~ "terminate");
 * keywords catch exact tokens that embeddings blur (part numbers, amounts, defined terms).
 *
 * Every query is scoped in SQL to the user, to each document's *current* version, and to
 * versions that finished indexing. Privacy and versioning are enforced here, not by callers.
 */
export async function retrieve(
  userId: string,
  question: string,
  opts: { limit?: number; documentIds?: string[] } = {},
): Promise<RetrievedChunk[]> {
  const limit = opts.limit ?? 8;
  const vector = JSON.stringify(await embedQuery(question));
  const docFilter = opts.documentIds?.length ? opts.documentIds : null;
  // Codes, IDs and figures in the question ("NW-1187", "4.2", "$4,815") are matched literally
  // and ranked first: embeddings can't tell one part number from another, and the full-text
  // parser splits them apart ("NW-1187" -> "nw", "-1187").
  const exact = exactTerms(question).map((t) => `%${t.replace(/[\\%_]/g, "\\$&")}%`);

  return sql.begin(async (tx) => {
    // Filtered HNSW search: keep scanning until enough rows pass the user/version filter.
    await tx`set local hnsw.iterative_scan = relaxed_order`;
    await tx`set local hnsw.ef_search = 100`;

    const rows = await tx`
      with eligible as (
        select c.id, c.document_id, c.page_start, c.page_end, c.content, c.embedding, c.tsv,
               d.name as document_name, v.version, v.page_count
        from chunks c
        join documents d on d.id = c.document_id and d.current_version_id = c.version_id
        join document_versions v on v.id = c.version_id and v.status = 'ready'
        where c.user_id = ${userId}
          and (${docFilter}::uuid[] is null or c.document_id = any(${docFilter}::uuid[]))
      ),
      -- The question's stemmed terms (stop-words drop out via to_tsvector).
      terms as (
        select distinct lexeme from unnest(to_tsvector('english', ${question}))
      ),
      n as (select count(*) as total from eligible),
      -- How many of this user's chunks contain each term.
      df as (
        select t.lexeme, quote_literal(t.lexeme)::tsquery as tq, count(e.id) as df
        from terms t left join eligible e on e.tsv @@ quote_literal(t.lexeme)::tsquery
        group by t.lexeme
      ),
      -- Keyword score = sum of IDF over the matched terms, so a rare term ("NW-1187",
      -- "lease") outweighs words that appear everywhere ("notice", "price").
      kw as (
        select e.id, row_number() over (order by sum(ln((n.total + 1.0) / (df.df + 0.5))) desc) as rank
        from eligible e
        join df on df.df > 0 and e.tsv @@ df.tq
        cross join n
        group by e.id, n.total
        order by sum(ln((n.total + 1.0) / (df.df + 0.5))) desc
        limit ${CANDIDATES}
      ),
      vec as (
        select id, row_number() over (order by embedding <=> ${vector}::vector) as rank
        from eligible
        order by embedding <=> ${vector}::vector
        limit ${CANDIDATES}
      ),
      exact as (
        select id from eligible where content ilike any(${exact}::text[])
        limit ${CANDIDATES}
      ),
      fused as (
        select coalesce(vec.id, kw.id, exact.id) as id,
               coalesce(1.0 / (${RRF_K} + vec.rank), 0) + coalesce(1.0 / (${RRF_K} + kw.rank), 0)
                 + case when exact.id is not null then 1 else 0 end as score,
               kw.id is not null or exact.id is not null as keyword_hit
        from vec
        full outer join kw on kw.id = vec.id
        full outer join exact on exact.id = coalesce(vec.id, kw.id)
      )
      select e.id, e.document_id, e.document_name, e.version, e.page_start, e.page_end,
             e.page_count is not null as paginated, e.content,
             1 - (e.embedding <=> ${vector}::vector) as similarity, f.keyword_hit, f.score
      from fused f join eligible e on e.id = f.id
      order by f.score desc
      limit ${limit}`;

    return rows.map((r) => ({
      id: r.id,
      documentId: r.document_id,
      documentName: r.document_name,
      version: r.version,
      pageStart: r.page_start,
      pageEnd: r.page_end,
      paginated: r.paginated,
      content: r.content,
      similarity: Number(r.similarity),
      keywordHit: r.keyword_hit,
      score: Number(r.score),
    }));
  });
}

/** Tokens that contain a digit and look like identifiers or figures, e.g. "NW-1187", "4,815.00", "§12.3". */
export function exactTerms(question: string): string[] {
  const found = question.match(/[\p{L}$€£§#]*[-./]?\d[\p{L}\d.,\-/]*/gu) ?? [];
  return [...new Set(found.map((t) => t.replace(/[.,]+$/, "").replace(/^[$€£#§]+/, "")).filter((t) => t.replace(/\D/g, "").length >= 2))];
}
