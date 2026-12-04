"use client";

import { useOptimistic, useState, useTransition } from "react";
import { SmilePlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ReactionCount, WallReaction } from "@/lib/api/domains/wall/types";
import { reactAction } from "../actions";
import type { WallCtx } from "../context";
import { REACTIONS, reactionByKey } from "../reactions";

type Props = {
  ctx: WallCtx;
  target: "post" | "comment";
  targetId: string;
  reactions: ReactionCount[];
  /** Why reacting is unavailable (offline, not verified). */
  disabledReason?: string;
  onChange: (reactions: ReactionCount[]) => void;
};

function toggled(list: ReactionCount[], key: WallReaction): ReactionCount[] {
  const found = list.find((r) => r.reaction === key);
  if (!found) return [...list, { reaction: key, count: 1, mine: true }];
  const next = { ...found, mine: !found.mine, count: found.count + (found.mine ? -1 : 1) };
  return list.map((r) => (r.reaction === key ? next : r)).filter((r) => r.count > 0);
}

/** The fixed reaction set as toggle buttons with counts, plus a picker. Optimistic, reconciled with the server (rule 9). */
export function ReactionBar({ ctx, target, targetId, reactions, disabledReason, onChange }: Props) {
  const [optimistic, apply] = useOptimistic(reactions, toggled);
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const disabled = Boolean(disabledReason);
  const ordered = REACTIONS.map((r) => optimistic.find((x) => x.reaction === r.key)).filter((r): r is ReactionCount => Boolean(r));

  const react = (key: WallReaction) => {
    const on = !optimistic.find((r) => r.reaction === key)?.mine;
    startTransition(async () => {
      apply(key);
      const result = await reactAction({ campId: ctx.campId, target, targetId, reaction: key, on });
      if (result.ok) onChange(result.data.reactions);
      else toast.add({ title: "Reaction not saved", description: result.problem.detail ?? "Try again in a moment.", type: "error" });
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-1">
      <ul className="flex flex-wrap gap-1" aria-label="Reactions">
        {ordered.map((r) => {
          const meta = reactionByKey[r.reaction];
          return (
            <li key={r.reaction}>
              <Button
                variant="outline"
                size="sm"
                aria-pressed={r.mine}
                disabled={disabled}
                title={disabledReason}
                className="h-11 min-w-11 rounded-full aria-pressed:border-primary aria-pressed:bg-highlight-soft"
                onClick={() => react(r.reaction)}
              >
                <span aria-hidden>{meta.emoji}</span>
                <span className="tabular">{r.count}</span>
                <span className="sr-only">
                  {meta.label}
                  {r.mine ? ", including you" : ""}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
      <Popover open={open} onOpenChange={setOpen}>
        <Tooltip>
          <TooltipTrigger
            render={
              <PopoverTrigger
                render={
                  <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Add reaction" disabled={disabled} />
                }
              />
            }
          >
            <SmilePlusIcon aria-hidden />
          </TooltipTrigger>
          <TooltipContent>{disabledReason ?? "Add reaction"}</TooltipContent>
        </Tooltip>
        <PopoverContent className="w-auto p-2">
          <div role="group" aria-label="Reactions to add" className="flex gap-1">
            {REACTIONS.map((r) => (
              <Button
                key={r.key}
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 text-xl"
                aria-pressed={Boolean(optimistic.find((x) => x.reaction === r.key)?.mine)}
                aria-label={r.label}
                onClick={() => {
                  setOpen(false);
                  react(r.key);
                }}
              >
                <span aria-hidden>{r.emoji}</span>
              </Button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
