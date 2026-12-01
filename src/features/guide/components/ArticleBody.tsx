import Image from "next/image";
import Link from "next/link";
import { FileTextIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { Block, Span } from "@/lib/api/domains/guide/types";
import { cn } from "@/lib/utils";
import { safeHref } from "../labels";

function Spans({ spans }: { spans: Span[] }) {
  return (
    <>
      {spans.map((s, i) => {
        let node: React.ReactNode = s.text;
        if (s.bold) node = <strong>{node}</strong>;
        if (s.italic) node = <em>{node}</em>;
        const href = safeHref(s.href);
        if (href) {
          node = href.startsWith("/") ? (
            <Link href={href} className="font-medium text-primary underline underline-offset-3">
              {node}
            </Link>
          ) : (
            <a
              href={href}
              className="font-medium text-primary underline underline-offset-3"
              {...(href.startsWith("https:") ? { rel: "noreferrer", target: "_blank" } : {})}
            >
              {node}
            </a>
          );
        }
        return <span key={i}>{node}</span>;
      })}
    </>
  );
}

/** Renders structured article blocks with project components. Raw HTML is never injected (business rule 4). */
export function ArticleBody({ blocks, base }: { blocks: Block[]; base: string }) {
  return (
    <div className="flex max-w-[72ch] flex-col gap-4 leading-relaxed">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            return block.level === 2 ? (
              <h2 key={i} className="mt-2 text-lg">
                {block.text}
              </h2>
            ) : (
              <h3 key={i} className="text-base">
                {block.text}
              </h3>
            );
          case "paragraph":
            return (
              <p key={i}>
                <Spans spans={block.spans} />
              </p>
            );
          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            return (
              <ListTag key={i} className={cn("flex flex-col gap-1.5 pl-6", block.ordered ? "list-decimal" : "list-disc")}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Spans spans={item} />
                  </li>
                ))}
              </ListTag>
            );
          }
          case "callout":
            return (
              <Alert key={i} role="note" className={block.tone === "attention" ? "bg-attention-soft" : "bg-info-soft"}>
                {block.tone === "attention" ? <TriangleAlertIcon aria-hidden /> : <InfoIcon aria-hidden />}
                <AlertDescription className="text-foreground">
                  <Spans spans={block.spans} />
                </AlertDescription>
              </Alert>
            );
          case "image":
            return (
              <Image
                unoptimized
                key={i}
                src={block.url}
                alt={block.alt}
                width={block.width}
                height={block.height}
                className="h-auto w-full rounded-control border"
              />
            );
          case "document":
            return (
              <Link
                key={i}
                href={`${base}/documents/${block.documentId}`}
                className="flex min-h-11 items-center gap-2 rounded-control border px-3 font-medium hover:bg-muted"
              >
                <FileTextIcon aria-hidden className="size-4" />
                {block.name}
              </Link>
            );
        }
      })}
    </div>
  );
}
