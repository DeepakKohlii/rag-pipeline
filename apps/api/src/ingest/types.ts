export type ParsedPage = { page: number; text: string };

export type ParsedDocument = {
  pages: ParsedPage[];
  pageCount: number | null;
  /** Pages with no extractable text (scanned images or blank); they are not indexed. */
  emptyPages: number[];
};

export class IngestError extends Error {}
