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
  // gpt-oss sometimes writes its native reference style, e.g. [2†L1-L4]; show it as [2].
  const blocks = text
    .replace(/\[(\d+)†[^\]\n]*\]/g, "[$1]")
    .trim()
    .split(/\n{2,}/);
  return (
    <div className="space-y-3">
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((l) => l.trim());
        const heading = lines.length === 1 && lines[0]!.match(/^\s*#{1,6}\s+(.*)$/);
        if (heading) {
          return (
            <p key={i} className="pt-1 font-semibold text-zinc-950">
              <Inline text={heading[1]!.replace(/\*\*/g, "")} sourceCount={sourceCount} onCite={onCite} />
            </p>
          );
        }
        if (lines.length >= 2 && lines.every((l) => l.trim().startsWith("|"))) {
          return <Table key={i} lines={lines} sourceCount={sourceCount} onCite={onCite} />;
        }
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

const splitRow = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

/** Markdown tables, rendered as real tables. Cells may contain <br> line breaks; nothing else is HTML. */
function Table({ lines, sourceCount, onCite }: { lines: string[]; sourceCount: number; onCite: (n: number) => void }) {
  const rows = lines.filter((l) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(l)).map(splitRow);
  const [head, ...body] = rows;
  const cell = (c: string) =>
    c.split(/<br\s*\/?>/i).map((part, k) => (
      <Fragment key={k}>
        {k > 0 && <br />}
        <Inline text={part} sourceCount={sourceCount} onCite={onCite} />
      </Fragment>
    ));
  return (
    <div className="scroll-thin overflow-x-auto rounded-lg border border-zinc-200">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead className="bg-zinc-50">
          <tr>
            {head!.map((c, j) => (
              <th key={j} className="border-b border-zinc-200 px-3 py-2 font-medium text-zinc-900">
                {cell(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, j) => (
            <tr key={j} className="border-b border-zinc-100 last:border-0">
              {r.map((c, k) => (
                <td key={k} className="px-3 py-2 align-top">
                  {cell(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Inline({ text, sourceCount, onCite }: { text: string; sourceCount: number; onCite: (n: number) => void }) {
  // **bold**, *italic* (asterisks only: underscores appear in file names) and [n] citations.
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|\[\d+(?:\s*,\s*\d+)*\])/g);
  return (
    <>
      {parts.map((part, i) => {
        if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
        if (/^\*[^*\s](?:[^*]*[^*\s])?\*$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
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
                    className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] bg-zinc-200 px-1 align-[2px] text-[10px] font-semibold text-zinc-800 transition hover:bg-zinc-950 hover:text-white"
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
