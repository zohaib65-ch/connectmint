"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon, SearchXIcon, XIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { useOnline } from "@/hooks/use-online";
import type { GuideArticleSummary } from "@/lib/api/domains/guide/types";
import { guideIndexHref } from "../labels";
import { GuideArticleList } from "./GuideArticleRow";

const MAX = 100;

/**
 * GuideSearchBar plus the article list. Online, the term is debounced 300ms into `?q=` and the server re-renders.
 * Offline, the loaded (cached) list is filtered by title on the device (GUIDE-MAP-5).
 */
export function GuideSearch({
  base,
  q,
  category,
  total,
  articles,
  pagination,
}: {
  base: string;
  q: string;
  category?: string;
  total: number;
  articles: GuideArticleSummary[];
  pagination?: React.ReactNode;
}) {
  const router = useRouter();
  const online = useOnline();
  const [term, setTerm] = useState(q);
  const lastPushed = useRef(q);

  useEffect(() => {
    if (!online) return;
    const trimmed = term.trim();
    const next = trimmed.length >= 2 ? trimmed : "";
    if (next === lastPushed.current) return;
    const timer = setTimeout(() => {
      lastPushed.current = next;
      router.replace(guideIndexHref(base, { q: next || undefined, category }), { scroll: false });
    }, 300);
    return () => clearTimeout(timer);
  }, [term, online, base, category, router]);

  const clear = () => {
    setTerm("");
    lastPushed.current = "";
    router.replace(guideIndexHref(base, { category }), { scroll: false });
  };

  const offlineTerm = !online ? term.trim().toLowerCase() : "";
  const shown = offlineTerm ? articles.filter((a) => a.title.toLowerCase().includes(offlineTerm)) : articles;
  const searching = online ? q.length >= 2 : offlineTerm.length > 0;
  const shownQuery = online ? q : term.trim();

  return (
    <div className="flex flex-col gap-4">
      <InputGroup className="h-11">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          aria-label="Search the guide"
          placeholder="Search the guide"
          value={term}
          maxLength={MAX}
          onChange={(e) => setTerm(e.target.value.slice(0, MAX))}
        />
        {term ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton aria-label="Clear search" size="icon-sm" className="size-9" onClick={clear}>
              <XIcon aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>

      <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
        {!online && term.trim()
          ? "Searching saved articles only while you're offline."
          : searching
            ? `${total} ${total === 1 ? "result" : "results"} for '${q}'`
            : ""}
      </p>

      {shown.length ? (
        <>
          <GuideArticleList articles={shown} base={base} label={searching ? "Search results" : "Guide articles"} />
          {online ? pagination : null}
        </>
      ) : (
        <EmptyState
          icon={SearchXIcon}
          title={searching ? `No articles match '${shownQuery}'` : "No articles here"}
          description={
            searching
              ? "Check the spelling or try a shorter word. You can also browse by category."
              : "This category has no articles you can read. Browse all categories instead."
          }
          action={
            <Button variant="outline" className="h-11" onClick={searching ? clear : () => router.push(guideIndexHref(base, {}))}>
              {searching ? "Clear search" : "Show all articles"}
            </Button>
          }
        />
      )}
    </div>
  );
}
