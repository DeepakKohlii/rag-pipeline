import { and, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { chunks, documents, documentVersions } from "../db/schema.js";
import { chunkPages } from "./chunk.js";
import { embedPassages } from "./embed.js";
import { parseFile, type FileKind } from "./parse.js";
import { summarize } from "./summarize.js";
import { IngestError } from "./types.js";

type Job = { versionId: string; documentId: string; userId: string; name: string; kind: FileKind; buf: Buffer };

let tail: Promise<void> = Promise.resolve();

export function enqueueIndexing(job: Job) {
  tail = tail.then(() => indexVersion(job)).catch((err) => console.error("indexing crashed", err));
}

async function indexVersion(job: Job) {
  const started = Date.now();
  try {
    const parsed = await parseFile(job.kind, job.buf);
    const pieces = chunkPages(parsed.pages);
    if (!pieces.length) throw new IngestError("This document has no readable text.");

    // The document name gives each chunk context ("Lease 2024: ..."), which helps retrieval.
    const vectors = await embedPassages(pieces.map((c) => `${job.name}\n\n${c.content}`));
    const summary = await summarize(job.name, pieces);

    await db.transaction(async (tx) => {
      // The document may have been deleted, or replaced by a newer upload, while we worked.
      const [doc] = await tx
        .select({ current: documents.currentVersionId })
        .from(documents)
        .where(eq(documents.id, job.documentId))
        .for("update");
      if (!doc || doc.current !== job.versionId) return;

      for (let i = 0; i < pieces.length; i += 200) {
        await tx.insert(chunks).values(
          pieces.slice(i, i + 200).map((c, j) => ({
            versionId: job.versionId,
            documentId: job.documentId,
            userId: job.userId,
            ordinal: i + j,
            pageStart: c.pageStart,
            pageEnd: c.pageEnd,
            content: c.content,
            embedding: vectors[i + j]!,
          })),
        );
      }
      await tx
        .update(documentVersions)
        .set({
          status: "ready",
          pageCount: parsed.pageCount,
          chunkCount: pieces.length,
          emptyPages: parsed.emptyPages,
          summary,
          indexedAt: new Date(),
        })
        .where(eq(documentVersions.id, job.versionId));
    });
    console.log(`indexed version ${job.versionId}: ${pieces.length} chunks in ${Date.now() - started} ms`);
  } catch (err) {
    const message = err instanceof IngestError ? err.message : "Indexing failed unexpectedly. Try uploading again.";
    if (!(err instanceof IngestError)) console.error(`indexing ${job.versionId} failed`, err);
    await db
      .update(documentVersions)
      .set({ status: "failed", error: message })
      .where(and(eq(documentVersions.id, job.versionId), eq(documentVersions.status, "processing")));
  }
}

/** Jobs live in memory, so anything mid-flight when the process stopped can't resume. */
export async function failInterruptedJobs() {
  await db
    .update(documentVersions)
    .set({ status: "failed", error: "Indexing was interrupted by a server restart. Upload the file again." })
    .where(eq(documentVersions.status, "processing"));
}
