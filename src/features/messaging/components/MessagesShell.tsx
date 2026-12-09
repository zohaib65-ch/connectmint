"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * MSG-01 layout: on desktop (≥ 1024) the inbox is a 360px left column and the selected conversation, the new
 * message form or the channels view render on the right, so the URL still changes per conversation. On mobile
 * only one pane shows: the inbox at /messages, otherwise the page.
 */
export function MessagesShell({ base, inbox, children }: { base: string; inbox: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const atInbox = path === base || path === `${base}/`;
  return (
    <div className="grid min-h-[calc(100svh-10rem)] gap-0 overflow-hidden rounded-card border bg-card lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className={cn("min-w-0 border-border lg:block lg:border-e", atInbox ? "block" : "hidden")}>{inbox}</div>
      <div className={cn("min-w-0 lg:block", atInbox ? "hidden" : "block")}>{children}</div>
    </div>
  );
}
