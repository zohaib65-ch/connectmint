"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { MoreHorizontalIcon, SearchIcon } from "lucide-react";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { WallCtx } from "../context";
import { BlockedPeopleDialog } from "./BlockedPeopleDialog";

const kinds = [
  { value: "", label: "All" },
  { value: "post", label: "Posts" },
  { value: "question", label: "Questions" },
  { value: "poll", label: "Polls" },
  { value: "announcement", label: "Announcements" },
  { value: "mine", label: "My posts" },
];

/** WAL-01 header actions: search (?q=), Filters (?kind=), and More (Blocked people, Moderation queue). */
export function WallToolbar({ ctx }: { ctx: WallCtx }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [blocksOpen, setBlocksOpen] = useState(false);

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    next.delete("cursor");
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    router.push(`${pathname}${next.size ? `?${next}` : ""}`);
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <form role="search" noValidate onSubmit={search} className="min-w-0 flex-1 sm:w-64 sm:flex-none">
        <Label htmlFor="wall-search" className="sr-only">
          Search the wall
        </Label>
        <InputGroup className="h-11">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput id="wall-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the wall" />
        </InputGroup>
      </form>
      <FilterSheet keys={["kind"]} description="Show one kind of post.">
        {(draft, set) => (
          <div className="flex flex-col gap-2">
            <p id="wall-kind-label" className="text-sm font-medium">
              Kind
            </p>
            <ToggleGroup
              variant="outline"
              aria-labelledby="wall-kind-label"
              value={[draft.kind ?? ""]}
              onValueChange={(next: string[]) => set("kind", next[0] ?? "")}
              className="flex-wrap"
            >
              {kinds.map((k) => (
                <ToggleGroupItem key={k.label} value={k.value} className="min-h-11">
                  {k.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        )}
      </FilterSheet>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-11" aria-label="More wall options" />}>
          <MoreHorizontalIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setBlocksOpen(true)}>Blocked people</DropdownMenuItem>
          {ctx.moderator ? (
            <DropdownMenuItem onClick={() => router.push(`/c/${ctx.slug}/admin/moderation`)}>Moderation queue</DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <BlockedPeopleDialog campId={ctx.campId} open={blocksOpen} onOpenChange={setBlocksOpen} />
    </div>
  );
}
