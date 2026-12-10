"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MeResponse } from "@rag/shared";
import { api } from "@/lib/api";

type Mode = "login" | "signup";

const copy: Record<Mode, { title: string; cta: string; alt: string; altHref: string; altCta: string }> = {
  login: { title: "Sign in", cta: "Sign in", alt: "No account yet?", altHref: "/signup", altCta: "Create one" },
  signup: { title: "Create your account", cta: "Sign up", alt: "Already have an account?", altHref: "/login", altCta: "Sign in" },
};

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const c = copy[mode];

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      await api<MeResponse>(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      router.replace("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{c.title}</h1>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Email
          <input name="email" type="email" required autoComplete="email"
            className="rounded-md border border-zinc-300 px-3 py-2 outline-none focus:border-zinc-900" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input name="password" type="password" required minLength={mode === "signup" ? 8 : undefined}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            className="rounded-md border border-zinc-300 px-3 py-2 outline-none focus:border-zinc-900" />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={pending}
          className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
          {pending ? "…" : c.cta}
        </button>
      </form>
      <p className="text-sm text-zinc-600">
        {c.alt}{" "}
        <Link href={c.altHref} className="font-medium text-zinc-900 underline">{c.altCta}</Link>
      </p>
    </main>
  );
}
