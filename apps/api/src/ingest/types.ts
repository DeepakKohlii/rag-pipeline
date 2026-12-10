export type ParsedPage = { page: number; text: string };

export type ParsedDocument = {
  pages: ParsedPage[];
  pageCount: number | null;
};

export class IngestError extends Error {}
