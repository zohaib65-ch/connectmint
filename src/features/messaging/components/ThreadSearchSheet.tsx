"use client";

import { useEffect, useState } from "react";
import { SearchIcon } from "lucide-react";
import { DateText } from "@/components/shared/display/DateText";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ThreadMessage } from "@/lib/api/domains/messaging/types";
import type { Problem } from "@/lib/api/problem";
import { searchAction } from "../actions";

type SearchResult = { ok: true; data: { items: ThreadMessage[] } } | { ok: false; problem: Problem };

/** Search inside one thread; tapping a result loads `around` and highlights it. Shared by MSG-02 and GRP-03. */
export function ThreadSearchSheet({
  open,
  onOpenChange,
  timeZone,
  onPick,
  search,
  campId,
  conversationId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timeZone: string;
  onPick: (m: ThreadMessage) => void;
  search?: (q: string) => Promise<SearchResult>;
  campId?: string;
  conversationId?: string;
}) {
  const mobile = useIsMobile();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ThreadMessage[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!q.trim()) return;
    let live = true;
    const t = setTimeout(async () => {
      setLoading(true);
      const run = search ?? ((text: string) => searchAction({ campId, conversationId, q: text }));
      const r = await run(q).catch(() => null);
      if (!live) return;
      setLoading(false);
      setItems(r?.ok ? r.data.items : []);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, search, campId, conversationId]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={mobile ? "bottom" : "right"} className="w-full sm:max-w-[360px]">
        <SheetHeader>
          <SheetTitle>Search messages</SheetTitle>
          <SheetDescription>Find a message in this conversation.</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search messages" className="text-base md:text-sm" />
          </InputGroup>
          <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={loading}>
            {loading ? (
              <div className="space-y-3" role="status" aria-label="Searching">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : !q.trim() ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Type a word to search.</p>
            ) : items && items.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No messages match &lsquo;{q}&rsquo;.</p>
            ) : (
              <ul className="divide-y" aria-label="Search results">
                {(items ?? []).map((m) => (
                  <li key={m.id}>
                    <Button variant="ghost" className="h-auto w-full flex-col items-stretch gap-1 rounded-none p-3 text-start font-normal" onClick={() => onPick(m)}>
                      <span className="flex w-full items-center gap-2 text-sm font-medium">
                        <span className="truncate">{m.author.name}</span>
                        <span className="ms-auto text-xs font-normal text-muted-foreground">
                          <DateText value={m.sentAt} format="relative" timeZone={timeZone} />
                        </span>
                      </span>
                      <span className="line-clamp-2 text-sm whitespace-normal text-muted-foreground">{m.body}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
