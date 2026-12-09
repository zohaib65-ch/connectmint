import { createElement, type ReactNode } from "react";

// Renders the notice body from an allowlist of tags into React elements. Anything else becomes plain text, so no
// raw HTML reaches the page even if the server's sanitiser missed something.

const ALLOWED = new Set(["p", "strong", "em", "ul", "ol", "li", "br"]);
const STYLE: Record<string, string> = { p: "leading-relaxed", ul: "list-disc pl-5", ol: "list-decimal pl-5", li: "leading-relaxed" };
const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };
const decode = (t: string) => t.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);

type Node = { tag: string; children: (Node | string)[] };

function parse(html: string): Node {
  const root: Node = { tag: "root", children: [] };
  const stack = [root];
  for (const token of html.split(/(<\/?[a-zA-Z][^>]*>)/)) {
    if (!token) continue;
    const m = /^<(\/?)([a-zA-Z]+)[^>]*>$/.exec(token);
    const top = stack.at(-1)!;
    if (!m) {
      top.children.push(decode(token));
      continue;
    }
    const [, close, raw] = m;
    const tag = raw!.toLowerCase();
    if (!ALLOWED.has(tag)) continue;
    if (tag === "br") top.children.push({ tag, children: [] });
    else if (close) {
      if (stack.length > 1 && top.tag === tag) stack.pop();
    } else {
      const node: Node = { tag, children: [] };
      top.children.push(node);
      stack.push(node);
    }
  }
  return root;
}

function render(n: Node | string, key: number): ReactNode {
  if (typeof n === "string") return n;
  return createElement(n.tag, { key, className: STYLE[n.tag] }, ...n.children.map(render));
}

export function NoticeBody({ html }: { html: string }) {
  return <div className="flex flex-col gap-3 text-[15px]">{parse(html).children.map(render)}</div>;
}
