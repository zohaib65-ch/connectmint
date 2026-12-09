"use client";

import { WifiOffIcon } from "lucide-react";
import { useOnline } from "@/hooks/use-online";

export type OfflineBannerProps = { pendingCount?: number; /** Screen-specific copy, for example "You're offline. Showing messages from 9:40." */ message?: string };

export function OfflineBanner({ pendingCount = 0, message }: OfflineBannerProps) {
  const online = useOnline();
  if (online) return null;
  const waiting =
    pendingCount === 0 ? "" : pendingCount === 1 ? " 1 change is waiting to sync." : ` ${pendingCount} changes are waiting to sync.`;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-attention bg-attention-soft px-4 py-2 text-sm text-foreground">
      <WifiOffIcon aria-hidden className="size-4 shrink-0" />
      <span>
        {message ?? "You're offline. Saved pages still open."}
        {waiting}
      </span>
    </div>
  );
}
