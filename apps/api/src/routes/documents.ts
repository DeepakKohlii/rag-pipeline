import { createHash } from "node:crypto";
import type { DocumentDetailResponse, DocumentDto, DocumentVersionDto, ListDocumentsResponse, UploadResponse } from "@rag/shared";
import { and, desc, eq, max, sql } from "drizzle-orm";
import { Router, type ErrorRequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { db } from "../db/client.js";
import { chunks, documents, documentVersions } from "../db/schema.js";
import { env } from "../env.js";
import { enqueueIndexing } from "../ingest/indexer.js";
import { detectKind } from "../ingest/parse.js";
import { IngestError } from "../ingest/types.js";

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

// Files are held in memory only long enough to index them; originals are never stored.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

const IdParam = z.object({ id: z.uuid() });

type VersionRow = typeof documentVersions.$inferSelect;
type DocRow = typeof documents.$inferSelect;

const toVersionDto = (v: VersionRow): DocumentVersionDto => ({
  id: v.id,
  version: v.version,
  filename: v.filename,
  sizeBytes: v.sizeBytes,
  status: v.status,
  error: v.error,
  pageCount: v.pageCount,
  chunkCount: v.chunkCount,
  emptyPages: v.emptyPages,
  summary: v.summary,
  createdAt: v.createdAt.toISOString(),
  indexedAt: v.indexedAt?.toISOString() ?? null,
});

const toDocDto = (d: DocRow, v: VersionRow | null): DocumentDto => ({
  id: d.id,
  name: d.name,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
  current: v ? toVersionDto(v) : null,
});

documentsRouter.get("/", async (req, res) => {
  const rows = await db
    .select({ doc: documents, version: documentVersions })
    .from(documents)
    .leftJoin(documentVersions, eq(documentVersions.id, documents.currentVersionId))
    .where(eq(documents.userId, req.user!.id))
    .orderBy(desc(documents.updatedAt));
  const body: ListDocumentsResponse = { documents: rows.map((r) => toDocDto(r.doc, r.version)) };
  res.json(body);
});

documentsRouter.get("/:id", async (req, res) => {
  const params = IdParam.safeParse(req.params);
  if (!params.success) return void res.status(404).json({ error: "Document not found" });

  const [doc] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, params.data.id), eq(documents.userId, req.user!.id)));
  if (!doc) return void res.status(404).json({ error: "Document not found" });

  const versions = await db
    .select()
    .from(documentVersions)
    .where(eq(documentVersions.documentId, doc.id))
    .orderBy(desc(documentVersions.version));
  const current = versions.find((v) => v.id === doc.currentVersionId) ?? null;
  const body: DocumentDetailResponse = { document: toDocDto(doc, current), versions: versions.map(toVersionDto) };
  res.json(body);
});

/**
 * Upload a document, or a new version of one. A new version is used when `documentId` is
 * given or when a document with the same name already exists. The previous version's chunks
 * are deleted in the same transaction, so answers can never come from a superseded version,
 * not even while the new one is still being indexed.
 */
documentsRouter.post("/", upload.single("file"), async (req, res) => {
  const userId = req.user!.id;
  const file = req.file;
  if (!file) return void res.status(400).json({ error: "Choose a file to upload" });

  // Multer decodes the multipart filename as latin1.
  const filename = Buffer.from(file.originalname, "latin1").toString("utf8").trim().slice(0, 255) || "Untitled";
  let kind;
  try {
    kind = detectKind(filename, file.buffer);
  } catch (err) {
    if (err instanceof IngestError) return void res.status(400).json({ error: err.message });
    throw err;
  }
  const sha256 = createHash("sha256").update(file.buffer).digest("hex");

  const targetId = typeof req.body?.documentId === "string" && req.body.documentId ? req.body.documentId : null;
  if (targetId && !z.uuid().safeParse(targetId).success) {
    return void res.status(404).json({ error: "Document not found" });
  }

  const result = await db.transaction(async (tx) => {
    let [doc] = await tx
      .select()
      .from(documents)
      .where(
        and(
          eq(documents.userId, userId),
          targetId ? eq(documents.id, targetId) : sql`lower(${documents.name}) = lower(${filename})`,
        ),
      )
      .for("update");
    if (targetId && !doc) return null;

    if (doc?.currentVersionId) {
      const [cur] = await tx.select().from(documentVersions).where(eq(documentVersions.id, doc.currentVersionId));
      if (cur && cur.sha256 === sha256 && cur.status !== "failed") {
        return { doc, version: cur, unchanged: true };
      }
    }

    doc ??= (await tx.insert(documents).values({ userId, name: filename }).returning())[0]!;

    const [{ latest } = { latest: 0 }] = await tx
      .select({ latest: max(documentVersions.version) })
      .from(documentVersions)
      .where(eq(documentVersions.documentId, doc.id));

    const [version] = await tx
      .insert(documentVersions)
      .values({
        documentId: doc.id,
        userId,
        version: (latest ?? 0) + 1,
        filename,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        sha256,
      })
      .returning();

    await tx.delete(chunks).where(eq(chunks.documentId, doc.id));
    [doc] = await tx
      .update(documents)
      .set({ currentVersionId: version!.id, updatedAt: new Date() })
      .where(eq(documents.id, doc.id))
      .returning();

    return { doc: doc!, version: version!, unchanged: false };
  });

  if (!result) return void res.status(404).json({ error: "Document not found" });

  if (!result.unchanged) {
    enqueueIndexing({
      versionId: result.version.id,
      documentId: result.doc.id,
      userId,
      name: result.doc.name,
      kind,
      buf: file.buffer,
    });
  }

  const body: UploadResponse = { document: toDocDto(result.doc, result.version), unchanged: result.unchanged };
  res.status(result.unchanged ? 200 : 202).json(body);
});

/** Hard delete: the document, every version and every chunk/embedding (FK cascade). */
documentsRouter.delete("/:id", async (req, res) => {
  const params = IdParam.safeParse(req.params);
  if (!params.success) return void res.status(404).json({ error: "Document not found" });

  const deleted = await db
    .delete(documents)
    .where(and(eq(documents.id, params.data.id), eq(documents.userId, req.user!.id)))
    .returning({ id: documents.id });
  if (!deleted.length) return void res.status(404).json({ error: "Document not found" });
  res.status(204).end();
});

export const uploadErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === "LIMIT_FILE_SIZE" ? `File is too large (max ${env.MAX_UPLOAD_MB} MB)` : "Upload failed: " + err.message;
    return void res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: msg });
  }
  next(err);
};
