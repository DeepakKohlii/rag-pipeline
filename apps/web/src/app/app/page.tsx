"use client";

import type { DocumentDto, ListDocumentsResponse, MeResponse, PublicUser } from "@rag/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Chat } from "@/components/chat/Chat";
import { DocumentList } from "@/components/DocumentList";
import { UploadBox } from "@/components/UploadBox";
import { Logo, XIcon } from "@/components/icons";
import { api } from "@/lib/api";

export default function AppHome() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [docs, setDocs] = useState<DocumentDto[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<ListDocumentsResponse>("/documents");
      setDocs(r.documents);
    } catch {
      /* keep last list; auth failures are handled by /me */
    }
  }, []);

  useEffect(() => {
    api<MeResponse>("/auth/me")
      .then((r) => {
        setUser(r.user);
        void load();
      })
      .catch(() => router.replace("/login"));
  }, [router, load]);

  // Poll while anything is still being indexed.
  const indexing = docs?.some((d) => d.current?.status === "processing");
  useEffect(() => {
    if (!indexing) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [indexing, load]);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  if (!user) {
    return (
      <div className="grid h-screen place-items-center">
        <span className="size-5 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-950" />
      </div>
    );
  }

  const ready = docs?.filter((d) => d.current?.status === "ready").length ?? 0;

  return (
    <div className="flex h-screen flex-col bg-white">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 px-4">
        <Logo />
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-2 text-sm text-zinc-600 sm:flex">
            <span className="grid size-7 place-items-center rounded-full bg-zinc-100 text-xs font-semibold uppercase text-zinc-700">
              {user.email[0]}
            </span>
            {user.email}
          </span>
          <button
            onClick={logout}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="scroll-thin flex w-72 shrink-0 flex-col gap-4 xl:w-80 overflow-y-auto border-r border-zinc-200 bg-zinc-50/70 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Documents</h2>
            {docs && docs.length > 0 && (
              <span className="text-xs text-zinc-500">
                {ready} of {docs.length} ready
              </span>
            )}
          </div>
          <UploadBox onUploaded={load} onError={setNotice} />
          {notice && (
            <div className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white p-2.5 text-xs text-zinc-700">
              <p className="flex-1 whitespace-pre-line">{notice}</p>
              <button onClick={() => setNotice(null)} aria-label="Dismiss" className="text-zinc-400 hover:text-zinc-950">
                <XIcon width={14} height={14} />
              </button>
            </div>
          )}
          {docs ? (
            <DocumentList documents={docs} onChange={load} onError={setNotice} />
          ) : (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-zinc-200/60" />
              ))}
            </div>
          )}
        </aside>
        <main className="min-w-0 flex-1">
          <Chat documents={docs ?? []} />
        </main>
      </div>
    </div>
  );
}
