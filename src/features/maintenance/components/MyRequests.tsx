"use client";

import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { useOnline } from "@/hooks/use-online";
import type { MaintenanceRequest, RequestQueue } from "@/lib/api/domains/maintenance/types";
import { WrenchIcon } from "lucide-react";
import { RequestRow, useLiveRefresh } from "./common";

const empty: Record<string, { title: string; description: string }> = {
  open: { title: "Your open requests show here", description: "Nothing in your household needs fixing right now." },
  completed: { title: "Fixed requests show here", description: "None of your requests have been completed yet." },
  cancelled: { title: "Requests you withdraw show here", description: "You haven't cancelled any." },
};

export const HIGHLIGHT_KEY = "cm-maintenance-new";

/** MNT-01 list body: rows, Load more (URL limit), real-time refresh and the one-time highlight of a new request. */
export function MyRequestsList({
  items,
  queue,
  base,
  timeZone,
  moreHref,
}: {
  items: MaintenanceRequest[];
  queue: RequestQueue;
  base: string;
  timeZone: string;
  moreHref: string | null;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const online = useOnline();
  useLiveRefresh("maintenance:queue");
  useEffect(() => {
    // Clock and storage are read after mount (never during render).
    const id = window.setTimeout(() => {
      setNow(new Date());
      try {
        const ref = sessionStorage.getItem(HIGHLIGHT_KEY);
        if (ref) {
          setHighlight(ref);
          sessionStorage.removeItem(HIGHLIGHT_KEY);
        }
      } catch {
        // storage unavailable
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  if (items.length === 0) {
    const e = empty[queue] ?? empty.open!;
    return (
      <EmptyState
        icon={WrenchIcon}
        title={e.title}
        description={e.description}
        action={
          queue === "open" && online ? (
            <ButtonLink href={`${base}/maintenance/new`} className="h-11">
              New request
            </ButtonLink>
          ) : undefined
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ul aria-label="Maintenance requests" className="divide-y overflow-hidden rounded-card border bg-card shadow-card">
        {items.map((r) => (
          <RequestRow
            key={r.id}
            request={r}
            href={`${base}/maintenance/${r.id}`}
            timeZone={timeZone}
            now={now}
            highlight={highlight === r.reference}
          />
        ))}
      </ul>
      {moreHref ? (
        <ButtonLink href={moreHref} variant="outline" scroll={false} className="h-11 self-center">
          Load more
        </ButtonLink>
      ) : null}
    </div>
  );
}

/** New request: a link online; offline a disabled button with the reason (never queued). */
export function NewRequestButton({ base, className }: { base: string; className?: string }) {
  const online = useOnline();
  if (online)
    return (
      <ButtonLink href={`${base}/maintenance/new`} className={className ?? "h-11"}>
        New request
      </ButtonLink>
    );
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button disabled className={className ?? "h-11"}>
        New request
      </Button>
      <span className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to send a request.</span>
    </span>
  );
}
