import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import type { GuideArticleSummary } from "@/lib/api/domains/guide/types";
import { categoryLabel, formatLocalDate, usesRevisedDate } from "../labels";
import { highlight } from "./highlight";

export function articleDateLine(a: Pick<GuideArticleSummary, "category" | "revisedOn" | "updatedAt">) {
  return usesRevisedDate(a.category) && a.revisedOn ? `Revised ${formatLocalDate(a.revisedOn)}` : `Updated ${formatLocalDate(a.updatedAt)}`;
}

export function GuideArticleRow({ article, base }: { article: GuideArticleSummary; base: string }) {
  return (
    <Item render={<Link href={`${base}/guide/${article.slug}`} />} className="min-h-14 rounded-none">
      <ItemContent className="min-w-0">
        <ItemTitle className="text-base">{highlight(article.title, article.highlights?.title)}</ItemTitle>
        <ItemDescription className="measure line-clamp-1">{highlight(article.summary, article.highlights?.summary)}</ItemDescription>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <Badge variant="secondary" className="h-5 rounded-full text-xs">
            {categoryLabel(article.category)}
          </Badge>
          <span>{articleDateLine(article)}</span>
        </div>
      </ItemContent>
      <ItemActions>
        <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
}

/** One bordered group of rows (spec: GDE-01 list, GDE-02 related). */
export function GuideArticleList({ articles, base, label }: { articles: GuideArticleSummary[]; base: string; label: string }) {
  return (
    <ul aria-label={label} className="divide-y overflow-hidden rounded-card border bg-card shadow-card">
      {articles.map((a) => (
        <li key={a.id}>
          <GuideArticleRow article={a} base={base} />
        </li>
      ))}
    </ul>
  );
}
