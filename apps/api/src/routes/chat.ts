import { ChatRequestSchema, type ChatEvent, type SourceDto } from "@rag/shared";
import { Router, type Response } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../auth/middleware.js";
import { complete, LlmError, stream } from "../chat/groq.js";
import {
  buildAnswerMessages,
  buildRewriteMessages,
  extractCitations,
  normalizeBrackets,
  NOT_FOUND_MARKER,
} from "../chat/prompt.js";
import { retrieve, type RetrievedChunk } from "../chat/retrieve.js";
import { isOverviewQuestion, mentionedDocuments, readyDocuments, sampleDocuments } from "../chat/scope.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => req.user!.id,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many questions in a short time. Wait a minute and try again." },
});

// Below this similarity, with no keyword match either, nothing retrieved is plausibly about
// the question: answer "not found" without asking the model (and without sending it text).
const MIN_SIMILARITY = 0.4;
const NOT_FOUND_TEXT = "I couldn't find this in your documents.";

chatRouter.post("/", limiter, async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid request" });
  const { question, history, documentIds } = parsed.data;

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  const abort = new AbortController();
  res.on("close", () => abort.abort());

  try {
    const query = history.length ? (await complete(buildRewriteMessages(question, history), 200)) || question : question;
    const userId = req.user!.id;
    const isRelevant = (cs: RetrievedChunk[]) => cs.some((c) => c.similarity >= MIN_SIMILARITY || c.keywordHit);

    // A question that names a document ("summarize 2016904.pdf", "fees in the lease") is
    // answered from that document only, unless the caller already chose documents.
    const docs = await readyDocuments(userId);
    const named = documentIds.length ? [] : mentionedDocuments(query, docs).map((d) => d.id);
    const scope = documentIds.length ? documentIds : named;
    const overview = isOverviewQuestion(query);

    let chunks: RetrievedChunk[];
    if (overview && (scope.length || (docs.length > 0 && docs.length <= 6))) {
      chunks = await sampleDocuments(userId, scope.length ? scope : docs.map((d) => d.id));
    } else {
      chunks = await retrieve(userId, query, { documentIds: scope, limit: 8 });
      // A name match can be accidental ("policy" in a question vs policy.docx): widen if it found nothing.
      if (named.length && !isRelevant(chunks)) chunks = await retrieve(userId, query, { limit: 8 });
    }

    const sources: SourceDto[] = chunks.map((c, i) => ({
      n: i + 1,
      documentId: c.documentId,
      documentName: c.documentName,
      version: c.version,
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      paginated: c.paginated,
      excerpt: c.content,
    }));
    send(res, { type: "sources", sources, searchedQuery: query });

    if (!isRelevant(chunks)) {
      const text = chunks.length
        ? NOT_FOUND_TEXT
        : "You don't have any searchable documents yet. Upload a document and wait for it to show as Ready.";
      send(res, { type: "token", text });
      send(res, { type: "done", notFound: true, cited: [], unverified: false });
      return void res.end();
    }

    // Hold back the first few characters so the not-found marker never reaches the user.
    let answer = "";
    let pending = "";
    let decided = false;
    let notFound = false;
    for await (const raw of stream(buildAnswerMessages(query, chunks, { overview }), abort.signal)) {
      const piece = normalizeBrackets(raw);
      answer += piece;
      if (decided) {
        send(res, { type: "token", text: piece });
        continue;
      }
      pending += piece;
      const trimmed = pending.trimStart();
      if (trimmed.length < NOT_FOUND_MARKER.length && NOT_FOUND_MARKER.startsWith(trimmed)) continue;
      decided = true;
      notFound = trimmed.startsWith(NOT_FOUND_MARKER);
      const visible = notFound ? trimmed.slice(NOT_FOUND_MARKER.length).trimStart() : pending;
      if (visible) send(res, { type: "token", text: visible });
    }
    if (!decided) {
      notFound = pending.trimStart().startsWith(NOT_FOUND_MARKER);
      const visible = notFound ? pending.trimStart().slice(NOT_FOUND_MARKER.length).trim() : pending;
      send(res, { type: "token", text: visible || NOT_FOUND_TEXT });
    }

    const cited = extractCitations(answer, sources.length);
    send(res, { type: "done", notFound, cited, unverified: !notFound && cited.length === 0 });
    res.end();
  } catch (err) {
    if (abort.signal.aborted) return;
    if (!(err instanceof LlmError)) console.error("chat failed", err);
    send(res, { type: "error", message: err instanceof LlmError ? err.message : "Something went wrong answering that." });
    res.end();
  }
});

function send(res: Response, event: ChatEvent) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}
