"use client";

import { cloneElement, type ReactElement } from "react";
import { useOnline } from "@/hooks/use-online";

/**
 * Wraps actions that must never be queued offline (approvals, claims, bookings, payments, publishing,
 * live bus alerts, boarding). Offline, the control is disabled and the reason is shown.
 */
export function OnlineOnly({ children, reason }: { children: ReactElement<{ disabled?: boolean }>; reason: string }) {
  const online = useOnline();
  if (online) return children;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      {cloneElement(children, { disabled: true })}
      <span className="text-[13px] text-muted-foreground">You&apos;re offline. {reason}</span>
    </span>
  );
}
