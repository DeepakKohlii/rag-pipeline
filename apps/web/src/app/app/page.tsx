"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MeResponse, PublicUser } from "@rag/shared";
import { api } from "@/lib/api";

export default function AppHome() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    api<MeResponse>("/auth/me")
      .then((r) => setUser(r.user))
      .catch(() => router.replace("/login"));
  }, [router]);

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
      <p className="text-zinc-600">Upload and chat come next.</p>
    </main>
  );
}
