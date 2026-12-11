"use client";

import type { DocumentDto, ListDocumentsResponse, MeResponse, PublicUser } from "@rag/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Chat } from "@/components/chat/Chat";
import { DocumentList } from "@/components/DocumentList";
import { UploadBox } from "@/components/UploadBox";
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

  if (!user) return null;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h1 className="font-semibold">Chat with your documents</h1>
        <div className="flex items-center gap-3 text-sm text-zinc-600">
          <span>{user.email}</span>
          <button onClick={logout} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-50">
            Sign out
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-80 shrink-0 flex-col gap-3 overflow-y-auto border-r border-zinc-200 p-4">
          <h2 className="text-sm font-semibold text-zinc-700">Your documents</h2>
          <UploadBox onUploaded={load} onError={setNotice} />
          {notice && <p className="whitespace-pre-line rounded-md bg-zinc-50 p-2 text-xs text-zinc-700">{notice}</p>}
          {docs && <DocumentList documents={docs} onChange={load} onError={setNotice} />}
        </aside>
        <main className="min-w-0 flex-1">
          <Chat documents={docs ?? []} />
        </main>
      </div>
    </div>
  );
}
