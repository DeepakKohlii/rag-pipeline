"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MeResponse } from "@rag/shared";
import { api, ApiRequestError } from "@/lib/api";
import { Logo } from "./icons";

type Mode = "login" | "signup";

const copy: Record<Mode, { title: string; sub: string; cta: string; alt: string; altHref: string; altCta: string }> = {
  login: {
    title: "Welcome back",
    sub: "Sign in to your documents.",
    cta: "Sign in",
    alt: "No account yet?",
    altHref: "/signup",
    altCta: "Create one",
  },
  signup: {
    title: "Create your account",
    sub: "Upload documents and start asking questions.",
    cta: "Create account",
    alt: "Already have an account?",
    altHref: "/login",
    altCta: "Sign in",
  },
};

const inputCls =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none transition placeholder:text-zinc-400 focus:border-zinc-950 focus:ring-4 focus:ring-zinc-950/5";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [show, setShow] = useState(false);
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
      setError(
        err instanceof ApiRequestError
          ? { message: err.message, code: err.code }
          : { message: err instanceof Error ? err.message : "Something went wrong" },
      );
      setPending(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="bg-grid pointer-events-none absolute inset-0" />
      <header className="relative px-6 py-5">
        <Link href="/">
          <Logo />
        </Link>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-6 pb-24">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-[0_20px_60px_-24px_rgba(0,0,0,0.2)]">
          <h1 className="text-xl font-semibold tracking-tight">{c.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">{c.sub}</p>

          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Email
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Password
              <span className="relative">
                <input
                  name="password"
                  type={show ? "text" : "password"}
                  required
                  minLength={mode === "signup" ? 8 : undefined}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                  className={`${inputCls} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute inset-y-0 right-0 px-3 text-xs font-normal text-zinc-500 hover:text-zinc-950"
                >
                  {show ? "Hide" : "Show"}
                </button>
              </span>
            </label>
            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error.message}
                {error.code === "no_account" && (
                  <>
                    {" "}
                    <Link href="/signup" className="font-medium underline underline-offset-2">
                      Create an account
                    </Link>
                  </>
                )}
              </p>
            )}
            <button
              type="submit"
              disabled={pending}
              className="mt-1 rounded-lg bg-zinc-950 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              {pending ? (mode === "signup" ? "Creating account…" : "Signing in…") : c.cta}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-500">
            {c.alt}{" "}
            <Link href={c.altHref} className="font-medium text-zinc-950 underline-offset-4 hover:underline">
              {c.altCta}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
