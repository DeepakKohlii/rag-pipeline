"use client";

import type { DocumentDto, SourceDto } from "@rag/shared";
import { useEffect, useRef, useState } from "react";
import { streamChat } from "@/lib/chat";
import { AnswerText } from "./AnswerText";
import { SourcePanel } from "./SourcePanel";
import { pagesLabel, type SourceState } from "./sourceLabel";
import type { AssistantMessage, ChatMessage } from "./types";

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

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = messages
      .filter((m) => m.role === "user" || (!m.error && !m.streaming))
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));
    const answerId = uid();
    setMessages((ms) => [
      ...ms,
      { id: uid(), role: "user", content: q },
      { id: answerId, role: "assistant", content: "", sources: [], cited: [], notFound: false, unverified: false, streaming: true },
    ]);
    setInput("");
    setOpen(null);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      for await (const ev of streamChat({ question: q, history }, ctrl.signal)) {
        if (ev.type === "sources") patch(answerId, () => ({ sources: ev.sources }));
        else if (ev.type === "token") patch(answerId, (m) => ({ content: m.content + ev.text }));
        else if (ev.type === "done")
          patch(answerId, () => ({ cited: ev.cited, notFound: ev.notFound, unverified: ev.unverified, streaming: false }));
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

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {messages.length === 0 ? (
            <div className="mx-auto mt-16 max-w-md text-center text-sm text-zinc-500">
              <p className="text-base font-medium text-zinc-800">Ask a question about your documents</p>
              <p className="mt-2">
                {readyCount
                  ? `Answers come only from your ${readyCount} document${readyCount === 1 ? "" : "s"}, with a citation for every claim. If the answer isn't there, you'll be told so.`
                  : "Upload a document on the left. Once it shows Ready, you can ask about it here."}
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-zinc-900 px-4 py-2 text-sm text-white">{m.content}</p>
                  </div>
                ) : (
                  <Answer
                    key={m.id}
                    m={m}
                    sourceState={sourceState}
                    activeN={open?.msgId === m.id ? open.n : null}
                    onCite={(n) => setOpen({ msgId: m.id, n })}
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
          className="border-t border-zinc-200 p-4"
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder={readyCount ? "Ask about your documents…" : "Upload a document to start"}
              className="max-h-40 min-h-[42px] flex-1 resize-none rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
            />
            {busy ? (
              <button type="button" onClick={() => abortRef.current?.abort()} className="h-[42px] rounded-lg border border-zinc-300 px-4 text-sm">
                Stop
              </button>
            ) : (
              <button type="submit" disabled={!input.trim()} className="h-[42px] rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-40">
                Ask
              </button>
            )}
          </div>
          <div className="mx-auto mt-2 flex max-w-3xl justify-between text-xs text-zinc-400">
            <span>Chat history isn&apos;t saved: refreshing the page clears it.</span>
            {messages.length > 0 && !busy && (
              <button type="button" onClick={() => setMessages([])} className="hover:text-zinc-700">
                Clear chat
              </button>
            )}
          </div>
        </form>
      </section>

      {openSource && (
        <div className="w-[380px] shrink-0">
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
}: {
  m: AssistantMessage;
  sourceState: (s: SourceDto) => SourceState;
  activeN: number | null;
  onCite: (n: number) => void;
}) {
  const cited = m.sources.filter((s) => m.cited.includes(s.n));
  return (
    <div className="text-sm leading-relaxed text-zinc-800">
      {m.notFound && !m.streaming && (
        <p className="mb-2 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">Not found in your documents</p>
      )}
      {m.content ? (
        <AnswerText text={m.content} sourceCount={m.sources.length} onCite={onCite} />
      ) : (
        m.streaming && <p className="animate-pulse text-zinc-400">{m.sources.length ? "Reading sources…" : "Searching your documents…"}</p>
      )}
      {m.error && <p className="mt-2 text-sm text-red-600">{m.error}</p>}
      {m.unverified && (
        <p className="mt-2 rounded-md bg-red-50 p-2 text-xs text-red-700">
          This answer doesn&apos;t cite any source, so it couldn&apos;t be checked against your documents. Don&apos;t rely on it without verifying.
        </p>
      )}
      {cited.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {cited.map((s) => {
            const st = sourceState(s);
            const pages = pagesLabel(s);
            return (
              <button
                key={s.n}
                onClick={() => onCite(s.n)}
                className={`max-w-full truncate rounded-md border px-2 py-1 text-left text-xs ${
                  activeN === s.n ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 hover:border-zinc-400"
                } ${st === "deleted" ? "line-through opacity-60" : ""}`}
              >
                <span className="font-semibold">[{s.n}]</span> {s.documentName}
                {pages && ` · ${pages}`}
                {st === "outdated" && " · older version"}
                {st === "deleted" && " · deleted"}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
