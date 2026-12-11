import { ChatRequestSchema, type ChatEvent, type SourceDto } from "@rag/shared";
import { Router, type Response } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../auth/middleware.js";
import { LlmError, stream } from "../chat/groq.js";
import {
  buildAnswerMessages,
  buildLibraryMessages,
  extractCitations,
  normalizeBrackets,
  CHAT_MARKER,
  NOT_FOUND_MARKER,
} from "../chat/prompt.js";
import { retrieve, type RetrievedChunk } from "../chat/retrieve.js";
import { planQuestion } from "../chat/plan.js";
import { isOverviewQuestion, libraryOverview, mentionedDocuments, readyDocuments, sampleDocuments } from "../chat/scope.js";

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
const NO_DOCS_TEXT = "You don't have any searchable documents yet. Upload a document and wait for it to finish indexing.";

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
    const userId = req.user!.id;
    const isRelevant = (cs: RetrievedChunk[]) => cs.some((c) => c.similarity >= MIN_SIMILARITY || c.keywordHit);
    const docs = await readyDocuments(userId);

    // One small model call works out what the message is: a specific question, a request for an
    // overview, or small talk; which document it means; and a standalone version for search.
    // If that call fails, fall back to simple name and phrase matching.
    const plan = docs.length ? await planQuestion(question, history, docs) : null;
    // Asking which document beats guessing. Only when the user hasn't already picked documents,
    // and only when more than one candidate really exists.
    if (plan?.kind === "clarify" && !documentIds.length) {
      const candidates = plan.documentIds.length >= 2 ? docs.filter((d) => plan.documentIds.includes(d.id)) : docs;
      if (candidates.length >= 2) {
        send(res, { type: "sources", sources: [], searchedQuery: plan.query });
        send(res, { type: "token", text: plan.clarification || "Which document do you mean?" });
        send(res, {
          type: "done",
          notFound: false,
          cited: [],
          unverified: false,
          clarify: candidates.slice(0, 12).map((d) => ({ documentId: d.id, documentName: d.name })),
        });
        return void res.end();
      }
    }
    const query = plan?.query ?? question;

    if (plan?.kind === "library") {
      send(res, { type: "sources", sources: [], searchedQuery: query });
      for await (const piece of stream(buildLibraryMessages(question, query, await libraryOverview(userId), history), abort.signal)) {
        send(res, { type: "token", text: piece });
      }
      send(res, { type: "done", notFound: false, cited: [], unverified: false });
      return void res.end();
    }
    // A "clarify" that needed no question (one candidate, or the user already picked a document)
    // is answered from that document: as an overview, or by search for a specific question.
    const kind =
      plan && plan.kind !== "clarify" ? plan.kind : isOverviewQuestion(query) || /\b(explain|describe)\b/i.test(query) ? "overview" : "document";
    const named = documentIds.length ? [] : (plan?.documentIds ?? mentionedDocuments(question, docs).map((d) => d.id));
    const scope = documentIds.length ? documentIds : named;
    const overview = kind === "overview";

    let chunks: RetrievedChunk[] = [];
    if (kind === "chat") {
      // Small talk: no search, and no document text goes to the model.
    } else if (overview && (scope.length || docs.length <= 8)) {
      chunks = await sampleDocuments(userId, scope.length ? scope : docs.map((d) => d.id));
    } else {
      chunks = await retrieve(userId, query, { documentIds: scope, limit: 8 });
      // A name match can be wrong ("policy" in a question vs policy.docx): widen if it found nothing.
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
    // Below the relevance gate nothing retrieved is about the message, so no document text is
    // sent to the model. It still gets the message: it may be small talk, which deserves a reply.
    const relevant = isRelevant(chunks);
    const used = relevant ? chunks : [];
    send(res, { type: "sources", sources: relevant ? sources : [], searchedQuery: query });

    // Hold back the start of the reply until we know whether it opens with a marker.
    const markers = [NOT_FOUND_MARKER, CHAT_MARKER];
    let answer = "";
    let pending = "";
    let mode: "answer" | "notFound" | "chat" | null = null;
    const emit = (text: string) => {
      if (!text) return;
      // With no documents at all, a "not found" reply is better replaced by what to do next.
      if (mode === "notFound" && !docs.length) return;
      send(res, { type: "token", text });
    };
    const decide = (final: boolean) => {
      const trimmed = pending.trimStart();
      if (!final && markers.some((m) => trimmed.length < m.length && m.startsWith(trimmed))) return false;
      const marker = markers.find((m) => trimmed.startsWith(m));
      mode = marker === NOT_FOUND_MARKER ? "notFound" : marker === CHAT_MARKER ? "chat" : "answer";
      emit(marker ? trimmed.slice(marker.length).trimStart() : pending);
      return true;
    };
    for await (const raw of stream(buildAnswerMessages(query, used, { overview: overview && relevant }), abort.signal)) {
      const piece = normalizeBrackets(raw);
      answer += piece;
      if (mode) emit(piece);
      else {
        pending += piece;
        decide(false);
      }
    }
    if (!mode) decide(true);
    if (mode === "notFound" && !docs.length) send(res, { type: "token", text: NO_DOCS_TEXT });
    else if (!answer.replace(/\[\[[A-Z_]+\]\]/g, "").trim()) send(res, { type: "token", text: NOT_FOUND_TEXT });

    const cited = mode === "answer" ? extractCitations(answer, used.length) : [];
    send(res, { type: "done", notFound: mode === "notFound", cited, unverified: mode === "answer" && cited.length === 0 });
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
