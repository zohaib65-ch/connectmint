"use client";

import { Button } from "@/components/ui/button";
import type { FeedReaction } from "./types";

export type ReactionListProps = { reactions: FeedReaction[]; onReact: (emoji: string) => void };

/** Reaction chips; pressing one toggles the current user's reaction. */
export function ReactionList({ reactions, onReact }: ReactionListProps) {
  return (
    <ul className="flex flex-wrap gap-1 group-data-[align=end]/message:justify-end" aria-label="Reactions">
      {reactions.map((reaction) => (
        <li key={reaction.emoji}>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={reaction.mine}
            aria-label={`${reaction.emoji} ${reaction.count}${reaction.mine ? ", including you" : ""}`}
            className="h-11 min-w-11 rounded-full aria-pressed:border-primary aria-pressed:bg-highlight-soft"
            onClick={() => onReact(reaction.emoji)}
          >
            <span aria-hidden>{reaction.emoji}</span>
            <span aria-hidden className="tabular">
              {reaction.count}
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
