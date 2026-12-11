import type { SourceDto } from "@rag/shared";

export const pagesLabel = (s: SourceDto) =>
  !s.paginated ? null : s.pageStart === s.pageEnd ? `p. ${s.pageStart}` : `pp. ${s.pageStart}–${s.pageEnd}`;

export type SourceState = "ok" | "deleted" | "outdated";
