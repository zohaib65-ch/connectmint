"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { SearchIcon, SearchXIcon } from "lucide-react";
import { useState } from "react";
import { navIcons } from "@/components/layout/nav";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { ExploreFeed, ExploreTool } from "@/lib/api/domains/calendar/types";
import { planLabel } from "@/lib/entitlements/plans";
import { formatFromNow } from "@/lib/format/date";
import { useOnline } from "@/hooks/use-online";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { MetaLine } from "@/components/shared/display/MetaLine";

function ToolItem({ tool }: { tool: ExploreTool }) {
  const Icon = navIcons[tool.icon];
  return (
    <Item variant="outline" className="min-h-14 bg-card" render={<Link href={tool.href} />}>
      <ItemMedia variant="icon">
        <Icon aria-hidden />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{tool.label}</ItemTitle>
        <ItemDescription>{tool.description}</ItemDescription>
      </ItemContent>
      {tool.locked ? (
        <ItemActions>
          <Badge variant="outline">Included in {planLabel[tool.locked.plan]}</Badge>
        </ItemActions>
      ) : tool.count ? (
        <ItemActions>
          <Badge variant="secondary" className="tabular">
            {tool.count.label}
          </Badge>
        </ItemActions>
      ) : null}
    </Item>
  );
}

/** EXP-01 list: client-side search; user:access refreshes so revoked tools disappear (test 34). */
export function ExploreTools({ feed }: { feed: ExploreFeed }) {
  const router = useRouter();
  const online = useOnline();
  const [query, setQuery] = useState("");
  useRealtime(
    (t) => t.startsWith("user:") || t === "user:access",
    (e) => {
      if (e.type.startsWith("access")) router.refresh();
    },
  );
  const q = query.trim().toLowerCase();
  const sections = feed.sections
    .map((s) => ({ ...s, tools: s.tools.filter((t) => !q || `${t.label} ${t.description}`.toLowerCase().includes(q)) }))
    .filter((s) => s.tools.length);
  return (
    <div className="space-y-6">
      <InputGroup className="h-11 max-w-md">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Find a tool"
          placeholder="Find a tool"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        />
      </InputGroup>
      {!online ? <p className="text-sm text-muted-foreground">Counts from {formatFromNow(feed.generatedAt).toLowerCase()}</p> : null}
      {sections.length === 0 ? (
        <EmptyState
          icon={SearchXIcon}
          title="No matching tools"
          description={`No tools match '${query}'. Check the spelling or clear the search.`}
          action={
            <Button variant="outline" onClick={() => setQuery("")}>
              Clear search
            </Button>
          }
        />
      ) : (
        sections.map((s) => (
          <section key={s.key} aria-labelledby={`tools-${s.key}`} className="space-y-3">
            <h2 id={`tools-${s.key}`} className="text-lg">
              <MetaLine>
                {s.title}
                {s.scopeLabel ? <span className="text-muted-foreground">{s.scopeLabel}</span> : null}
              </MetaLine>
            </h2>
            <ItemGroup className="grid gap-2 lg:grid-cols-2">
              {s.tools.map((t) => (
                <ToolItem key={t.key} tool={t} />
              ))}
            </ItemGroup>
          </section>
        ))
      )}
    </div>
  );
}
