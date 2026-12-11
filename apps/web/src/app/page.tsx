import Link from "next/link";
import { ArrowRightIcon, LayersIcon, LockIcon, Logo, QuoteIcon } from "@/components/icons";

const features = [
  {
    icon: QuoteIcon,
    title: "Every answer is cited",
    body: "Each claim links to the exact passage and page it came from. If the answer isn't in your documents, you're told so.",
  },
  {
    icon: LockIcon,
    title: "Private to you",
    body: "Your documents are only searched for your questions. Delete one and its text and index are gone.",
  },
  {
    icon: LayersIcon,
    title: "Always the latest version",
    body: "Upload a new version and the old one stops being used immediately. Tables in long PDFs stay intact.",
  },
];

export default function Home() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[640px]" />

      <header className="relative mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/login" className="rounded-lg px-3 py-2 text-zinc-600 hover:text-zinc-950">
            Sign in
          </Link>
          <Link href="/signup" className="rounded-lg bg-zinc-950 px-3 py-2 font-medium text-white hover:bg-zinc-800">
            Create account
          </Link>
        </nav>
      </header>

      <main className="relative mx-auto max-w-5xl px-6">
        <section className="mx-auto max-w-2xl pb-16 pt-20 text-center">
          <p className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs text-zinc-600">
            <span className="size-1.5 rounded-full bg-zinc-950" /> PDF, Word, text and Markdown
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Ask your documents.
            <br />
            <span className="text-zinc-400">Get answers you can check.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-lg text-zinc-600 text-pretty">
            Upload contracts, manuals and reports, then ask questions in plain language. Every answer shows exactly where it
            came from.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Link
              href="/signup"
              className="group inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800"
            >
              Get started free
              <ArrowRightIcon className="transition group-hover:translate-x-0.5" />
            </Link>
            <Link href="/login" className="rounded-lg border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium hover:border-zinc-400">
              Sign in
            </Link>
          </div>
        </section>

        {/* A still of the product: one cited answer. */}
        <section className="mx-auto max-w-3xl rounded-2xl border border-zinc-200 bg-white p-2 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.18)]">
          <div className="rounded-xl border border-zinc-100 bg-zinc-50/60 p-6">
            <div className="flex justify-end">
              <p className="rounded-2xl rounded-br-md bg-zinc-950 px-4 py-2 text-sm text-white">
                How much notice do we need to give to end the lease?
              </p>
            </div>
            <div className="mt-5 flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold">
                AI
              </span>
              <div className="text-sm leading-relaxed text-zinc-800">
                <p>
                  The tenant must give <strong>90 days&apos; written notice</strong> before the end of the term
                  <Cite n={1} />. Ending early also costs a fee of <strong>9,900</strong>
                  <Cite n={2} />.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Chip n={1} label="Lease.pdf · p. 1" />
                  <Chip n={2} label="Lease.pdf · p. 2" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-px overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200 py-0 my-20 sm:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <div key={title} className="bg-white p-6">
              <span className="grid size-9 place-items-center rounded-lg border border-zinc-200">
                <Icon />
              </span>
              <h3 className="mt-4 font-medium">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">{body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="relative border-t border-zinc-200 py-6 text-center text-xs text-zinc-500">
        Answers are generated from your documents only. Always check the cited passage for anything important.
      </footer>
    </div>
  );
}

function Cite({ n }: { n: number }) {
  return (
    <span className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] bg-zinc-950 px-1 align-[2px] text-[10px] font-semibold text-white">
      {n}
    </span>
  );
}

function Chip({ n, label }: { n: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700">
      <span className="font-semibold text-zinc-950">{n}</span>
      {label}
    </span>
  );
}
