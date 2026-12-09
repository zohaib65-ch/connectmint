"use client";

// AI Elements, copied as project components built only from shadcn primitives (no `ai` SDK): Conversation,
// AiTurn (Message), Response, InlineCitation, Sources, Suggestion, Loader. PromptInput and Confirmation live in their
// own files. Fed by our own stream (features/ai/hooks/use-agent-stream.ts).

import { useEffect, useRef, type ReactNode } from "react";
import { BookOpenIcon, ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { DateText } from "@/components/shared/display/DateText";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Message, MessageContent, MessageFooter } from "@/components/ui/message";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export type CitationView = { id: string; title: string; revisionDate: string; href: string; excerpt: string };

/** The scrolling log of turns. Keeps the newest turn in view while an answer streams. */
export function Conversation({
  children,
  scrollKey,
  className,
  label,
}: {
  children: ReactNode;
  scrollKey: string | number;
  className?: string;
  label: string;
}) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [scrollKey]);
  return (
    <ScrollArea className={cn("min-h-0 flex-1", className)}>
      <div role="log" aria-label={label} aria-live="polite" aria-relevant="additions" className="flex flex-col gap-6 p-4">
        {children}
        <div ref={end} />
      </div>
    </ScrollArea>
  );
}

/** One turn: the user's question on the right, Connect AI's answer on the left with the "Connect AI" label. */
export function AiTurn({
  from,
  children,
  footer,
  label,
}: {
  from: "user" | "assistant";
  children: ReactNode;
  footer?: ReactNode;
  label?: string;
}) {
  if (from === "user")
    return (
      <Message align="end">
        <MessageContent>
          <Bubble variant="default" align="end">
            <BubbleContent className="rounded-card whitespace-pre-wrap">{children}</BubbleContent>
          </Bubble>
          {footer ? <MessageFooter className="justify-end text-xs text-muted-foreground">{footer}</MessageFooter> : null}
        </MessageContent>
      </Message>
    );
  return (
    <Message align="start">
      <MessageContent className="max-w-[760px]">
        <p className="text-xs font-medium text-muted-foreground">{label ?? "Connect AI"}</p>
        <div className="flex flex-col gap-3 rounded-card border bg-card p-4 text-[15px] leading-6">{children}</div>
        {footer ? <MessageFooter className="text-xs text-muted-foreground">{footer}</MessageFooter> : null}
      </MessageContent>
    </Message>
  );
}

/** Renders the answer's markdown subset: paragraphs, "- " bullets and short headings, with citation markers after it. */
export function Response({
  text,
  citations,
  campBase,
  timeZone,
}: {
  text: string;
  citations?: CitationView[];
  campBase: string;
  timeZone: string;
}) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = (key: string) => {
    if (bullets.length)
      blocks.push(
        <ul key={key} className="flex list-disc flex-col gap-1 pl-6">
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>,
      );
    bullets = [];
  };
  text.split("\n").forEach((line, i) => {
    if (line.startsWith("- ")) return void bullets.push(line.slice(2));
    flush(`l${i}`);
    if (!line.trim()) return;
    const heading = line.length < 40 && !/[.?:,]$/.test(line) && i > 0;
    blocks.push(
      heading ? (
        <p key={i} className="font-heading font-semibold">
          {line}
        </p>
      ) : (
        <p key={i} className="measure">
          {line}
        </p>
      ),
    );
  });
  flush("end");
  return (
    <div className="flex flex-col gap-2">
      {blocks}
      {citations?.length ? (
        <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <span>From</span>
          {citations.map((c, i) => (
            <InlineCitation key={c.id} index={i + 1} citation={c} campBase={campBase} timeZone={timeZone} />
          ))}
        </p>
      ) : null}
    </div>
  );
}

/** A numbered marker; a tap opens the source title, revision date and excerpt. 44px target on touch screens. */
export function InlineCitation({
  index,
  citation,
  campBase,
  timeZone,
}: {
  index: number;
  citation: CitationView;
  campBase: string;
  timeZone: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="secondary"
            size="sm"
            className="h-8 min-w-11 px-2 tabular max-md:h-11"
            aria-label={`Source ${index}: ${citation.title}`}
          >
            [{index}] {citation.title}
          </Button>
        }
      />
      <PopoverContent className="w-80">
        <PopoverHeader>
          <PopoverTitle>{citation.title}</PopoverTitle>
          <PopoverDescription>
            Revised <DateText value={citation.revisionDate} format="date" timeZone={timeZone} />
          </PopoverDescription>
        </PopoverHeader>
        <p className="text-sm">{citation.excerpt}</p>
        <Link href={`${campBase}${citation.href}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Open the source
        </Link>
      </PopoverContent>
    </Popover>
  );
}

/** The list of sources under an answer, collapsed by default on mobile. */
export function Sources({ citations, campBase, timeZone }: { citations: CitationView[]; campBase: string; timeZone: string }) {
  if (!citations.length) return null;
  return (
    <Collapsible defaultOpen>
      <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="-ml-2 gap-1" />}>
        Sources ({citations.length})
        <ChevronDownIcon aria-hidden className="size-4" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ItemGroup className="mt-2 rounded-card border">
          {citations.map((c) => (
            <Item key={c.id} size="sm" render={<Link href={`${campBase}${c.href}`} />}>
              <ItemMedia variant="icon">
                <BookOpenIcon aria-hidden />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{c.title}</ItemTitle>
                <ItemDescription>
                  Revised <DateText value={c.revisionDate} format="date" timeZone={timeZone} />
                </ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function Suggestions({ items, onPick, disabled }: { items: string[]; onPick: (text: string) => void; disabled?: boolean }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-2" aria-label="Suggested questions" role="group">
      {items.map((s) => (
        <Button
          key={s}
          type="button"
          variant="outline"
          size="sm"
          className="h-auto min-h-11 whitespace-normal py-2 text-left"
          disabled={disabled}
          onClick={() => onPick(s)}
        >
          {s}
        </Button>
      ))}
    </div>
  );
}

export function Loader({ label = "Connect AI is thinking" }: { label?: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <Spinner aria-hidden />
      {label}
    </p>
  );
}
