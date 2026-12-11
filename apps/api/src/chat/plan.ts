import { complete } from "./groq.js";
import type { ReadyDoc } from "./scope.js";

export type QuestionPlan = {
  /** The message rewritten to stand alone, for searching. */
  query: string;
  /** document: a specific question; overview: about a whole document; chat: small talk or about the assistant. */
  kind: "document" | "overview" | "chat";
  /** Ids of the user's documents the message refers to, if any. */
  documentIds: string[];
};

const SYSTEM = `You route messages in an app where users ask questions about their own uploaded documents.
Given the user's document names, the recent conversation and the latest message, reply with JSON only:
{"query": string, "kind": "document" | "overview" | "chat", "documents": string[]}

- query: the latest message rewritten as one standalone question, resolving "it", "this pdf", "that file" etc. from the conversation. Keep names, numbers and terms exactly. Fix obvious typos.
- kind:
  - "overview": the user wants to know what a document (or their documents) is about as a whole: summaries, overviews, "what do you know about the pdf", "what's in this file", "tell me about X.pdf", main points, key takeaways.
  - "chat": greetings, thanks, small talk, or questions about the assistant itself (who/what it is, where it is from, what it can do).
  - "document": anything else, including any request for specific facts, and questions about the world.
- documents: exact names from the list that the message refers to, by name, by a clear reference ("the lease", "the manual"), or by type when only one document fits ("the pdf" when exactly one name ends in .pdf). Use [] when it refers to no specific document or to all of them.`;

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
          content: `Documents: ${JSON.stringify(names)}\n\nConversation:\n${convo || "(none)"}\n\nLatest message: ${question}`,
        },
      ],
      300,
      { json: true },
    );
    const out = JSON.parse(raw) as { query?: unknown; kind?: unknown; documents?: unknown };
    const kind = out.kind === "overview" || out.kind === "chat" ? out.kind : "document";
    const wanted = Array.isArray(out.documents) ? out.documents.map((n) => String(n).toLowerCase()) : [];
    return {
      query: typeof out.query === "string" && out.query.trim() ? out.query.trim().slice(0, 2000) : question,
      kind,
      documentIds: docs.filter((d) => wanted.includes(d.name.toLowerCase())).map((d) => d.id),
    };
  } catch (err) {
    console.error("question planning failed, falling back", err instanceof Error ? err.message : err);
    return null;
  }
}
