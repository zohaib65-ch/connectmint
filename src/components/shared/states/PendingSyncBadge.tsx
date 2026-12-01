"use client";

import { RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "../display/StatusBadge";

export type PendingSyncBadgeProps = { state: "queued" | "syncing" | "failed"; onRetry?: () => void };

export function PendingSyncBadge({ state, onRetry }: PendingSyncBadgeProps) {
  if (state === "failed") {
    return (
      <span className="inline-flex items-center gap-1">
        <StatusBadge status="sync_failed" size="sm" />
        {onRetry ? (
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={onRetry}>
            <RotateCcwIcon aria-hidden className="size-3" />
            Retry
          </Button>
        ) : null}
      </span>
    );
  }
  return <StatusBadge status={state} size="sm" />;
}
