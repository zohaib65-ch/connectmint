"use client";

import { useOnline } from "@/hooks/use-online";

/** The screen-specific offline line ("You're offline. Connect to …"). The shell shows the OfflineBanner. */
export function OfflineNote({ message }: { message: string }) {
  const online = useOnline();
  if (online) return null;
  return (
    <p role="status" className="rounded-control border border-attention bg-attention-soft px-3 py-2 text-sm text-foreground">
      {message}
    </p>
  );
}
