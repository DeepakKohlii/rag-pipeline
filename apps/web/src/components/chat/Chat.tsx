"use client";

import type { DocumentDto, SourceDto } from "@rag/shared";
import { useEffect, useRef, useState } from "react";
import { streamChat } from "@/lib/chat";
import { AnswerText } from "./AnswerText";
import { SourcePanel } from "./SourcePanel";
import { pagesLabel, type SourceState } from "./sourceLabel";
import type { AssistantMessage, ChatMessage } from "./types";
import { AlertIcon, ArrowRightIcon, ArrowUpIcon, FileIcon, QuoteIcon, StopIcon } from "../icons";

const uid = () => Math.random().toString(36).slice(2);

export function Chat({ documents }: { documents: DocumentDto[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [open, setOpen] = useState<{ msgId: string; n: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const busy = messages.some((m) => m.role === "assistant" && m.streaming);
  const readyCount = documents.filter((d) => d.current?.status === "ready").length;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  // "When I delete something, I expect it to be gone": purge deleted documents' text from the chat too.
  const liveIds = new Set(documents.map((d) => d.id));
  const sourceState = (s: SourceDto): SourceState => {
    const doc = documents.find((d) => d.id === s.documentId);
    if (!doc) return "deleted";
    return doc.current && doc.current.version > s.version ? "outdated" : "ok";
  };
  useEffect(() => {
    setMessages((ms) =>
      ms.map((m) =>
        m.role === "assistant" && m.sources.some((s) => !liveIds.has(s.documentId) && s.excerpt)
          ? { ...m, sources: m.sources.map((s) => (liveIds.has(s.documentId) ? s : { ...s, excerpt: "" })) }
          : m,
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents]);

  const patch = (id: string, f: (m: AssistantMessage) => Partial<AssistantMessage>) =>
    setMessages((ms) => ms.map((m) => (m.id === id && m.role === "assistant" ? { ...m, ...f(m) } : m)));

  async function ask(question: string, pick?: { documentId: string; documentName: string }) {
    const q = question.trim();
    if (!q || busy) return;
    const history = messages
      .filter((m) => m.role === "user" || (!m.error && !m.streaming))
      .slice(-6)
      .map((m) => {
        if (m.role === "user") return { role: m.role, content: m.content };
        // Name the documents an answer drew on, so a follow-up like "summarize this pdf" can be resolved.
        const names = [...new Set(m.sources.filter((x) => m.cited.includes(x.n)).map((x) => x.documentName))];
        return { role: m.role, content: `${m.content.slice(0, 7000)}${names.length ? `\n\n(Sources: ${names.join(", ")})` : ""}` };
      });
    const answerId = uid();
    setMessages((ms) => [
      ...ms,
      { id: uid(), role: "user", content: q, scope: pick?.documentName },
      { id: answerId, role: "assistant", question: q, content: "", sources: [], cited: [], notFound: false, unverified: false, streaming: true },
    ]);
    setInput("");
    setOpen(null);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      for await (const ev of streamChat({ question: q, history, documentIds: pick ? [pick.documentId] : [] }, ctrl.signal)) {
        if (ev.type === "sources") patch(answerId, () => ({ sources: ev.sources }));
        else if (ev.type === "token") patch(answerId, (m) => ({ content: m.content + ev.text }));
        else if (ev.type === "done")
          patch(answerId, () => ({
            cited: ev.cited,
            notFound: ev.notFound,
            unverified: ev.unverified,
            clarify: ev.clarify,
            streaming: false,
          }));
        else if (ev.type === "error") patch(answerId, () => ({ error: ev.message, streaming: false }));
      }
    } catch (e) {
      if (!ctrl.signal.aborted) patch(answerId, () => ({ error: e instanceof Error ? e.message : "Connection lost", streaming: false }));
    } finally {
      patch(answerId, (m) => (m.streaming ? { streaming: false, error: ctrl.signal.aborted ? "Stopped." : m.error } : {}));
    }
  }

  const openMsg = open ? messages.find((m) => m.id === open.msgId) : null;
  const openSource = openMsg?.role === "assistant" ? openMsg.sources.find((s) => s.n === open!.n) : undefined;

  const readyDocs = documents.filter((d) => d.current?.status === "ready");
  const suggestions = readyDocs.length
    ? [
        `What is ${readyDocs[0]!.name} about?`,
        `What are the key dates and deadlines in ${readyDocs[0]!.name}?`,
        readyDocs.length > 1 ? "What do my documents say about fees or payments?" : "What are the main obligations described?",
      ]
    : [];

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="scroll-thin flex-1 overflow-y-auto px-6">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center pb-10 text-center">
              <span className="grid size-11 place-items-center rounded-xl border border-zinc-200 bg-white shadow-sm">
                <QuoteIcon width={18} height={18} />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight">Ask a question about your documents</h2>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-zinc-500">
                {readyCount
                  ? `Answers come only from your ${readyCount} document${readyCount === 1 ? "" : "s"}, with a citation for every claim. If the answer isn't there, you'll be told so.`
                  : "Upload a document on the left. Once it has finished indexing, you can ask about it here."}
              </p>
              {suggestions.length > 0 && (
                <div className="mt-6 grid w-full gap-2">
                  {suggestions.map((q) => (
                    <button
                      key={q}
                      onClick={() => void ask(q)}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left text-sm text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50"
                    >
                      <span className="truncate">{q}</span>
                      <ArrowRightIcon className="shrink-0 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-zinc-950" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-8 py-8">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex flex-col items-end gap-1">
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-zinc-950 px-4 py-2.5 text-sm leading-relaxed text-white">
                      {m.content}
                    </p>
                    {m.scope && <span className="text-[11px] text-zinc-400">in {m.scope}</span>}
                  </div>
                ) : (
                  <Answer
                    key={m.id}
                    m={m}
                    sourceState={sourceState}
                    activeN={open?.msgId === m.id ? open.n : null}
                    onCite={(n) => setOpen({ msgId: m.id, n })}
                    onPick={busy ? undefined : (d) => void ask(m.question, d)}
                  />
                ),
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
          className="px-6 pb-4"
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-zinc-300 bg-white p-2 shadow-sm transition focus-within:border-zinc-950 focus-within:ring-4 focus-within:ring-zinc-950/5">
            <textarea
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              rows={1}
              maxLength={2000}
              disabled={!readyCount && !busy}
              placeholder={readyCount ? "Ask about your documents…" : "Upload a document to start"}
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-zinc-400 disabled:cursor-not-allowed"
            />
            {busy ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop"
                className="grid size-9 shrink-0 place-items-center rounded-xl border border-zinc-300 text-zinc-700 hover:bg-zinc-50"
              >
                <StopIcon />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Ask"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400"
              >
                <ArrowUpIcon />
              </button>
            )}
          </div>
          <div className="mx-auto mt-2 flex max-w-3xl justify-between px-1 text-[11px] text-zinc-400">
            <span>Enter to send, Shift+Enter for a new line. Chat history clears when you refresh.</span>
            {messages.length > 0 && !busy && (
              <button type="button" onClick={() => setMessages([])} className="hover:text-zinc-950">
                Clear chat
              </button>
            )}
          </div>
        </form>
      </section>

      {openSource && (
        <div className="w-[340px] shrink-0 xl:w-[420px]">
          <SourcePanel source={openSource} state={sourceState(openSource)} onClose={() => setOpen(null)} />
        </div>
      )}
    </div>
  );
}

function Answer({
  m,
  sourceState,
  activeN,
  onCite,
  onPick,
}: {
  m: AssistantMessage;
  sourceState: (s: SourceDto) => SourceState;
  activeN: number | null;
  onCite: (n: number) => void;
  onPick?: (d: { documentId: string; documentName: string }) => void;
}) {
  const cited = m.sources.filter((s) => m.cited.includes(s.n));
  return (
    <div className="flex gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-[10px] font-semibold text-zinc-700">
        AI
      </span>
      <div className="min-w-0 flex-1 pt-0.5 text-sm leading-relaxed text-zinc-800">
        {m.notFound && !m.streaming && (
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
            <span className="size-1.5 rounded-full bg-zinc-400" />
            Not found in your documents
          </p>
        )}
        {m.content ? (
          <AnswerText text={m.content} sourceCount={m.sources.length} onCite={onCite} />
        ) : (
          m.streaming && (
            <p className="flex items-center gap-2 text-zinc-500">
              <span className="flex gap-1">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="size-1.5 animate-bounce rounded-full bg-zinc-400" style={{ animationDelay: `${d}ms` }} />
                ))}
              </span>
              {m.sources.length ? "Reading sources" : "Searching your documents"}
            </p>
          )
        )}
        {m.clarify && m.clarify.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {m.clarify.map((d) => (
              <button
                key={d.documentId}
                disabled={!onPick}
                onClick={() => onPick?.(d)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 transition hover:border-zinc-950 hover:text-zinc-950 disabled:opacity-50"
              >
                <FileIcon width={13} height={13} className="shrink-0 text-zinc-400" />
                <span className="truncate">{d.documentName}</span>
              </button>
            ))}
          </div>
        )}
        {m.error && (
          <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{m.error}</p>
        )}
        {m.unverified && (
          <p className="mt-3 flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700">
            <AlertIcon width={14} height={14} className="mt-px shrink-0" />
            This answer doesn&apos;t cite any source, so it couldn&apos;t be checked against your documents. Don&apos;t rely on it
            without verifying.
          </p>
        )}
        {cited.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">Sources</p>
            <div className="flex flex-wrap gap-1.5">
              {cited.map((s) => {
                const st = sourceState(s);
                const pages = pagesLabel(s);
                const active = activeN === s.n;
                return (
                  <button
                    key={s.n}
                    onClick={() => onCite(s.n)}
                    className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-xs transition ${
                      active ? "border-zinc-950 bg-zinc-950 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                    } ${st === "deleted" ? "line-through opacity-60" : ""}`}
                  >
                    <span
                      className={`grid h-4 min-w-4 place-items-center rounded px-1 text-[10px] font-semibold ${
                        active ? "bg-white text-zinc-950" : "bg-zinc-950 text-white"
                      }`}
                    >
                      {s.n}
                    </span>
                    <span className="truncate">{s.documentName}</span>
                    {pages && <span className={active ? "text-zinc-300" : "text-zinc-400"}>{pages}</span>}
                    {st === "outdated" && <span className="text-amber-600">older version</span>}
                    {st === "deleted" && <span>deleted</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
