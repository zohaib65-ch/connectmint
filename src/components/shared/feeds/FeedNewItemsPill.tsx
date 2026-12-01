"use client";

import { ArrowDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FeedNewItemsPillProps = {
  count: number;
  label: "messages" | "posts";
  onReveal: () => void;
  className?: string;
};

/** Floating pill shown when new items arrive while the reader is scrolled away. */
export function FeedNewItemsPill({ count, label, onReveal, className }: FeedNewItemsPillProps) {
  const noun = label === "messages" ? (count === 1 ? "message" : "messages") : count === 1 ? "post" : "posts";
  const text = `${count} new ${noun}`;
  return (
    <div aria-live="polite" className={cn("pointer-events-none flex justify-center", className)}>
      {count > 0 ? (
        <Button onClick={onReveal} className="pointer-events-auto h-11 rounded-full px-4 shadow-toast">
          <ArrowDownIcon aria-hidden />
          <span className="tabular">{text}</span>
        </Button>
      ) : null}
    </div>
  );
}
