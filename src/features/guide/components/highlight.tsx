import type { ReactNode } from "react";
import type { Range } from "@/lib/api/domains/guide/types";

/** Bolds the matched ranges the server returned; plain text otherwise. */
export function highlight(text: string, ranges: Range[] = []): ReactNode {
  if (!ranges.length) return text;
  const out: ReactNode[] = [];
  let at = 0;
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    if (r.start < at) continue;
    if (r.start > at) out.push(text.slice(at, r.start));
    out.push(<strong key={r.start}>{text.slice(r.start, r.start + r.length)}</strong>);
    at = r.start + r.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
