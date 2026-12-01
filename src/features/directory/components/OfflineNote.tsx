"use client";

import { useOnline } from "@/hooks/use-online";

/** Muted note shown only while offline. */
export function OfflineNote({ children }: { children: string }) {
  const online = useOnline();
  if (online) return null;
  return <p className="mb-3 text-[13px] text-muted-foreground">{children}</p>;
}
