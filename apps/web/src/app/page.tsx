import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 p-8">
      <h1 className="text-3xl font-semibold">Chat with your documents</h1>
      <p className="text-zinc-600">
        Upload your documents and ask questions. Every answer cites where it came from.
      </p>
      <div className="flex gap-3">
        <Link href="/signup" className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white">Get started</Link>
        <Link href="/login" className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium">Sign in</Link>
      </div>
    </main>
  );
}
