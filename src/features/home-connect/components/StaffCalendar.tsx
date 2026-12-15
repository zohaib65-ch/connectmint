"use client";

// STF-02 Work calendar: working hours, leave (approved and requested), tasks and shopping for every household the
// staff member works for, by month, week or agenda (agenda by default on phones).

import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { CalendarGrid, calendarKindStyle } from "@/components/shared/data/CalendarGrid";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { useOnline } from "@/hooks/use-online";
import type { StaffCalendarItem } from "@/lib/api/domains/home-connect/types";
import { cn } from "@/lib/utils";
import { addDays, fmtDate, houseLabel } from "../labels";
import { HcLiveRefresh } from "./HcClient";

type View = "month" | "week" | "agenda";

export function StaffCalendar({
  ctx,
  view,
  anchor,
  range,
  items,
  multiHousehold,
}: {
  /** `workBase`: standalone Staff workspace (M3), household id → /homeconnect/work/[slug]. */
  ctx: { base: string; staffBase: string; timeZone: string; today: string; householdIds: string[]; q: string; workBase?: Record<string, string>; calendarHref?: string };
  view: View;
  anchor: string;
  range: { from: string; to: string };
  items: StaffCalendarItem[];
  multiHousehold: boolean;
}) {
  const online = useOnline();
  const sep = ctx.q ? "&" : "?";
  const href = (v: View, d: string) => `${ctx.calendarHref ?? `${ctx.staffBase}/calendar`}${ctx.q}${sep}view=${v}&date=${d}`;
  const step = view === "month" ? 31 : 7;
  const prev = view === "month" ? `${addDays(`${anchor.slice(0, 7)}-01`, -1).slice(0, 7)}-01` : addDays(anchor, -step);
  const next = view === "month" ? `${addDays(`${anchor.slice(0, 7)}-01`, 32).slice(0, 7)}-01` : addDays(anchor, step);
  const grid = items.map((i) => ({
    id: i.id,
    title: multiHousehold ? `${i.title} · ${houseLabel(i.houseNumber)}` : i.title,
    start: i.start,
    end: i.end,
    kind: i.kind,
    href: ctx.workBase?.[i.householdId]
      ? i.ref.type === "task"
        ? `${ctx.workBase[i.householdId]}/tasks/${i.ref.id}${i.ref.occurrenceId ? `?occurrence=${i.ref.occurrenceId}` : ""}`
        : i.ref.type === "list"
          ? `${ctx.workBase[i.householdId]}/groceries?list=${i.ref.id}`
          : i.ref.type === "leave"
            ? `${ctx.workBase[i.householdId]}/requests`
            : ctx.workBase[i.householdId]!
      : i.ref.type === "task"
        ? `${ctx.base}/home-connect/tasks/${i.ref.id}${i.ref.occurrenceId ? `?occurrence=${i.ref.occurrenceId}` : ""}`
        : i.ref.type === "list"
          ? `${ctx.staffBase}/groceries?household=${i.householdId}&list=${i.ref.id}`
          : i.ref.type === "leave"
            ? `${ctx.staffBase}/leave?household=${i.householdId}`
            : `${ctx.staffBase}?household=${i.householdId}`,
  }));
  const kinds = ["work", "leave", "leave_pending", "task", "shopping"] as const;
  return (
    <div className="grid gap-4">
      <HcLiveRefresh householdIds={ctx.householdIds} />
      {!online ? <OfflineBanner message="You’re offline. Showing your calendar as it was when you last loaded it." /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ButtonLink href={href(view, prev)} variant="outline" size="icon" className="size-11" aria-label="Earlier">
            <ChevronLeftIcon aria-hidden />
          </ButtonLink>
          <p className="font-medium">{view === "month" ? new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${anchor.slice(0, 7)}-15T12:00:00Z`)) : `${fmtDate(range.from, "dayMonth")} to ${fmtDate(range.to, "dayMonth")}`}</p>
          <ButtonLink href={href(view, next)} variant="outline" size="icon" className="size-11" aria-label="Later">
            <ChevronRightIcon aria-hidden />
          </ButtonLink>
          <ButtonLink href={href(view, ctx.today)} variant="ghost" className="min-h-11">
            Today
          </ButtonLink>
        </div>
        <NavTabs
          label="Calendar view"
          active={view}
          scroll
          tabs={[
            { id: "agenda", label: "Agenda", href: href("agenda", anchor) },
            { id: "week", label: "Week", href: href("week", anchor) },
            { id: "month", label: "Month", href: href("month", anchor) },
          ]}
        />
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Legend">
        {kinds.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2.5 rounded-full", calendarKindStyle[k].stripe.replace("before:", ""))} />
            {calendarKindStyle[k].label}
          </li>
        ))}
      </ul>
      {items.length || view !== "agenda" ? (
        <CalendarGrid view={view} items={grid} anchorDate={anchor} timeZone={ctx.timeZone} today={ctx.today} weekStartsOn={1} dayHref={(d) => href("agenda", d)} />
      ) : (
        <EmptyState icon={CalendarIcon} title="Nothing scheduled" description="Your working days, leave, tasks and shopping show here." />
      )}
    </div>
  );
}
