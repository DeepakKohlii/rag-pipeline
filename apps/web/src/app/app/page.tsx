"use client";

import type { DocumentDto, ListDocumentsResponse, MeResponse, PublicUser } from "@rag/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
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
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Your documents</h1>
        <div className="flex items-center gap-3 text-sm text-zinc-600">
          <span>{user.email}</span>
          <button onClick={logout} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-50">
            Sign out
          </button>
        </div>
      </header>
      <UploadBox onUploaded={load} onError={setNotice} />
      {notice && <p className="whitespace-pre-line rounded-md bg-zinc-50 p-3 text-sm text-zinc-700">{notice}</p>}
      {docs && <DocumentList documents={docs} onChange={load} onError={setNotice} />}
    </main>
  );
}
