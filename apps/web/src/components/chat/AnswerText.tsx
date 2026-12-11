"use client";

import { Fragment } from "react";

/**
 * Minimal, safe renderer for model output: paragraphs, "- " bullets, **bold** and [n]
 * citations (rendered as buttons). No HTML from the model is ever injected.
 */
export function AnswerText({
  text,
  sourceCount,
  onCite,
}: {
  text: string;
  sourceCount: number;
  onCite: (n: number) => void;
}) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="space-y-2">
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((l) => l.trim());
        const isList = lines.length > 0 && lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l));
        if (isList) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => (
                <li key={j}>
                  <Inline text={l.replace(/^\s*([-*•]|\d+\.)\s+/, "")} sourceCount={sourceCount} onCite={onCite} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Inline text={l} sourceCount={sourceCount} onCite={onCite} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function Inline({ text, sourceCount, onCite }: { text: string; sourceCount: number; onCite: (n: number) => void }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[\d+(?:\s*,\s*\d+)*\])/g);
  return (
    <>
      {parts.map((part, i) => {
        if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
        const cite = part.match(/^\[(\d+(?:\s*,\s*\d+)*)\]$/);
        if (cite) {
          return (
            <Fragment key={i}>
              {cite[1]!.split(",").map((s) => {
                const n = Number(s.trim());
                if (n < 1 || n > sourceCount) return null; // drop citations to sources that don't exist
                return (
                  <button
                    key={n}
                    onClick={() => onCite(n)}
                    className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-zinc-200 px-1 align-text-top text-[11px] font-semibold text-zinc-700 hover:bg-zinc-900 hover:text-white"
                    title={`Show source ${n}`}
                  >
                    {n}
                  </button>
                );
              })}
            </Fragment>
          );
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}
