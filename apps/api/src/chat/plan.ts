import { complete } from "./groq.js";
import { mentionedDocuments, type ReadyDoc } from "./scope.js";

export type QuestionPlan = {
  /** The message rewritten to stand alone, for searching. */
  query: string;
  /** document: a specific question; overview: about a whole document; chat: small talk or about the assistant. */
  kind: "document" | "overview" | "chat" | "clarify" | "library";
  /** Ids of the user's documents the message refers to, if any. */
  documentIds: string[];
  /** For "clarify": the question to ask the user. Candidates are in documentIds. */
  clarification?: string;
};

const SYSTEM = `You route messages in an app where users ask questions about their own uploaded documents.
Given the user's document names, the recent conversation and the latest message, reply with JSON only:
{"query": string, "kind": "document" | "overview" | "chat" | "clarify" | "library", "documents": string[], "clarification": string}

- query: the latest message rewritten as one standalone question, resolving "it", "this pdf", "that file" etc. from the conversation. A short follow-up keeps every filter and subject of the previous question: after "how many md files do I have?", "name" means "What are the names of my .md files?"; after "what is the notice period in the lease?", "and the fee?" means "What is the fee in the lease?". Keep names, numbers and terms exactly. Fix obvious typos.
- kind:
  - "overview": the user wants to know what a document (or their documents) is about as a whole: summaries, overviews, "what do you know about the pdf", "what's in this file", "tell me about X.pdf", main points, key takeaways.
  - "library": questions about the user's collection of files rather than their contents: how many documents or PDFs they have, which files are uploaded, file types, page counts, sizes, versions, upload dates, which are still indexing or failed.
  - "chat": greetings, thanks, small talk, or questions about the assistant itself (who/what it is, where it is from, what it can do).
  - "clarify": the message is about ONE particular document but doesn't say which, and more than one document in the list could fit, and the conversation doesn't settle it. Examples with several PDFs: "explain the pdf", "summarize this document", "what does the report say about pricing?". Do not clarify when only one document fits, when the user means all their documents ("my documents", "the pdfs", "any of my files"), or for a fact question with no document reference (that is "document": every document is searched).
  - "document": anything else, including any request for specific facts, and questions about the world.
- documents: exact names from the list that the message (or, for follow-ups, the conversation) explicitly refers to, by name, by a clear reference ("the lease", "the manual"), or by type when only one document fits ("the pdf" when exactly one name ends in .pdf). Never pick a document because its topic seems to match the question ("termination fee" does not mean "the lease"): a fact question that names no document gets [], so every document is searched and differing answers can be compared. Use [] when it refers to no specific document or to all of them. For "clarify", list the documents that could fit.
- clarification: only for "clarify", one short friendly question asking which document they mean, e.g. "Which PDF do you mean?". Otherwise "".`;

const DOC_WORDS = /\b(pdfs?|docx?|documents?|files?|reports?|papers?|attachments?|uploads?|manual|brief|contract|agreement|lease|policy|invoice|spreadsheet)\b/i;
const FOLLOW_UP_WORDS = /\b(it|its|this|that|these|those|same|above)\b/i;

/**
 * Short follow-ups ("name", "and the fee?") refer to the exchange just before them. Repeating it
 * right next to the message stops the model copying how an older, identical message was read.
 */
export function lastExchange(history: { role: string; content: string }[]): string {
  const lastUser = [...history].reverse().find((m) => m.role === "user");
  if (!lastUser) return "";
  const i = history.lastIndexOf(lastUser);
  const reply = history[i + 1]?.content.slice(0, 400) ?? "";
  return `The latest message follows directly on from this exchange; resolve it against this one, not older turns:\nUser: ${lastUser.content.slice(0, 400)}\nAssistant: ${reply}\n\n`;
}

/** One small model call that rewrites, classifies and scopes the message. Never throws. */
export async function planQuestion(
  question: string,
  history: { role: string; content: string }[],
  docs: ReadyDoc[],
): Promise<QuestionPlan | null> {
  const names = docs.slice(0, 50).map((d) => d.name);
  const convo = history
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 800)}`)
    .join("\n");
  try {
    const raw = await complete(
      [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Documents: ${JSON.stringify(names)}\n\nConversation:\n${convo || "(none)"}\n\n${lastExchange(history)}Latest message: ${question}`,
        },
      ],
      300,
      { json: true },
    );
    const out = JSON.parse(raw) as { query?: unknown; kind?: unknown; documents?: unknown; clarification?: unknown };
    let kind: QuestionPlan["kind"] =
      out.kind === "overview" || out.kind === "chat" || out.kind === "clarify" || out.kind === "library"
        ? out.kind
        : "document";
    const wanted = Array.isArray(out.documents) ? out.documents.map((n) => String(n).toLowerCase()) : [];
    let documentIds = docs.filter((d) => wanted.includes(d.name.toLowerCase())).map((d) => d.id);

    // The model sometimes infers a document from the topic ("termination fee" -> the lease), which
    // silently hides other documents' answers. Only a message that actually refers to a document
    // (by name, by "pdf"/"file"/..., or by "this"/"it" in a follow-up) may be narrowed or clarified.
    const refers =
      mentionedDocuments(question, docs).length > 0 ||
      DOC_WORDS.test(question) ||
      (history.length > 0 && FOLLOW_UP_WORDS.test(question));
    if (!refers && kind !== "overview" && kind !== "library") {
      documentIds = [];
      if (kind === "clarify") kind = "document";
    }
    return {
      query: typeof out.query === "string" && out.query.trim() ? out.query.trim().slice(0, 2000) : question,
      kind,
      documentIds,
      clarification: typeof out.clarification === "string" ? out.clarification.trim().slice(0, 300) : undefined,
    };
  } catch (err) {
    console.error("question planning failed, falling back", err instanceof Error ? err.message : err);
    return null;
  }
}
