"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import type { MaintenanceRequest } from "@/lib/api/domains/maintenance/types";
import { formatInZone, formatFromNow } from "@/lib/format/date";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { cn } from "@/lib/utils";
import { statusBadge, urgencyBadge } from "../labels";

/** Status, overdue, escalated and (optionally) urgency/priority badges, with the spec's tones. */
export function RequestBadges({
  request,
  urgency = false,
  priority = false,
}: {
  request: MaintenanceRequest;
  urgency?: boolean;
  priority?: boolean;
}) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <StatusBadge {...statusBadge[request.status]} size="sm" />
      {request.overdue ? <StatusBadge status="overdue" label="Overdue" size="sm" /> : null}
      {request.escalated ? <StatusBadge status="overdue" label="Escalated" size="sm" /> : null}
      {urgency ? <StatusBadge {...urgencyBadge[request.urgency]} size="sm" /> : null}
      {priority && request.priority ? <StatusBadge status="draft" label={request.priority} size="sm" /> : null}
    </span>
  );
}

export function LocationChip({ request }: { request: MaintenanceRequest }) {
  const l = request.location;
  return l.type === "house" && l.houseNumber ? (
    <HouseChip number={l.houseNumber} />
  ) : (
    <span className="text-sm">{l.areaName ?? "Common area"}</span>
  );
}

export function visitText(v: MaintenanceRequest["scheduledVisit"], timeZone: string): string | null {
  if (!v) return null;
  return `${formatInZone(v.date, "date", timeZone)}, ${v.start}–${v.end}`;
}

/** RequestRow: reference, category, location, status, overdue, scheduled visit and last update. */
export function RequestRow({
  request,
  href,
  timeZone,
  now,
  highlight,
}: {
  request: MaintenanceRequest;
  href: string;
  timeZone: string;
  now: Date | null;
  highlight?: boolean;
}) {
  const visit = visitText(request.scheduledVisit, timeZone);
  return (
    <li>
      <Link
        href={href}
        data-request={request.reference}
        className={cn(
          "flex min-h-11 flex-col gap-1 border-l-4 border-transparent px-4 py-3 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-4",
          highlight && "border-l-[var(--mint)] bg-highlight-soft",
        )}
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium tabular">{request.reference}</span>
            <span className="font-medium">{request.category.name}</span>
            <LocationChip request={request} />
          </span>
          <RequestBadges request={request} />
          <span className="text-[13px] text-muted-foreground">
            {now
              ? `Updated ${formatFromNow(request.updatedAt, now).toLowerCase()}`
              : `Updated ${formatInZone(request.updatedAt, "datetime", timeZone)}`}
            {visit ? <span className="lg:hidden"> · Visit {visit}</span> : null}
          </span>
        </span>
        <span className="hidden text-sm text-muted-foreground lg:block">{visit ? `Visit ${visit}` : "Not scheduled"}</span>
      </Link>
    </li>
  );
}

/** Tabs that are links: the tab lives in the URL and nav state follows it. */
export function LinkTabs({
  label,
  tabs,
  current,
}: {
  label: string;
  current: string;
  tabs: { id: string; label: string; href: string; count?: number }[];
}) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="inline-flex min-w-max gap-1 rounded-control bg-muted p-1">
        {tabs.map((t) => {
          const active = t.id === current;
          return (
            <li key={t.id}>
              <Link
                href={t.href}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  active && "bg-card text-foreground shadow-sm",
                )}
              >
                {t.label}
                {t.count !== undefined ? <span className="tabular-nums text-muted-foreground">{t.count}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Refreshes the server-rendered page on maintenance real-time events (throttled). */
export function useLiveRefresh(topic: string | ((t: string) => boolean), onEvent?: (data: Record<string, unknown>) => void) {
  const router = useRouter();
  const last = useRef(0);
  useRealtime(topic, (e) => {
    onEvent?.((e.data ?? {}) as Record<string, unknown>);
    const t = performance.now();
    if (t - last.current < 1000) return;
    last.current = t;
    router.refresh();
  });
}
