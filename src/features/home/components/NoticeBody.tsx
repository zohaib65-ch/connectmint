import type { ReactNode } from "react";

const URL_RE = /(https?:\/\/[^\s)]+)/g;

/** Plain text with paragraphs and auto-linked URLs, max 72ch (HOME-02). */
export function NoticeBody({ body }: { body: string }) {
  return (
    <div className="max-w-[72ch] space-y-3 leading-relaxed">
      {body.split(/\n{2,}/).map((para, i) => (
        <p key={i}>{linkify(para)}</p>
      ))}
    </div>
  );
}

export function linkify(text: string): ReactNode[] {
  return text.split(URL_RE).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="font-medium text-info underline underline-offset-4">
        {part}
      </a>
    ) : (
      part
    ),
  );
}
