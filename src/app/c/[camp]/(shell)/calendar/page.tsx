import type { Metadata } from "next";
import { CalendarDaysIcon, FilterXIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { CalendarGrid } from "@/components/shared/data/CalendarGrid";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { getCalendar } from "@/features/calendar/api";
import { hrefFor, parseCalendarParams, rangeFor, toGridItems } from "@/features/calendar/calendar-params";
import { CalendarFilters } from "@/features/calendar/components/CalendarFilters";
import { CalendarItemDialog } from "@/features/calendar/components/CalendarItemDialog";
import { CalendarLegend } from "@/features/calendar/components/CalendarLegend";
import { CalendarToolbar } from "@/features/calendar/components/CalendarToolbar";
import { RetryError } from "@/features/home/components/RetryError";
import { calendarKinds, type CalendarKind } from "@/lib/api/domains/calendar/types";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Calendar" };

type SP = Promise<Record<string, string | string[] | undefined>>;

/** CAL-01 — unified calendar. View, date and filters live in the URL; times in the camp zone. */
export default function CalendarPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: SP }) {
  return (
    <SectionGate params={params} section="calendar">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const tz = camp.timeZone;
        const today = localDateInZone(new Date(), tz);
        const p = parseCalendarParams(await searchParams, today);
        const range = rangeFor(p);
        const filtered = p.kinds.length > 0 || !!p.committeeId || p.mine;
        const [result, all] = await Promise.all([
          getCalendar(camp.campId, { ...range, kinds: p.kinds, committeeId: p.committeeId, mine: p.mine }),
          filtered ? getCalendar(camp.campId, range) : null,
        ]);
        const anchor = new Date(`${p.date}T12:00:00Z`);
        const rangeLabel =
          p.view === "week"
            ? `${formatInZone(range.from, "dayMonth", tz)} to ${formatInZone(rangeFor({ ...p, view: "week" }).to, "dayMonth", tz)} ${p.date.slice(0, 4)}`
            : new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(anchor);
        const source = all?.ok ? all.data.items : result.ok ? result.data.items : [];
        const presentKinds = calendarKinds.filter((k) => source.some((i) => i.kind === k)) as CalendarKind[];
        const committees = [...new Map(source.flatMap((i) => (i.committee ? [[i.committee.id, i.committee] as const] : []))).values()];
        return (
          <>
            <OfflineBanner />
            <PageHeader
              title="Calendar"
              description="Events, meetings, school days, bus shifts, bookings and household tasks in one place."
              actions={
                can(access, "event.create") ? (
                  <ButtonLink href={`${base}/events/new`} className="h-11">
                    New event
                  </ButtonLink>
                ) : undefined
              }
            />
            <div className="space-y-4">
              <CalendarToolbar
                params={p}
                today={today}
                rangeLabel={rangeLabel}
                filters={<CalendarFilters kinds={presentKinds.length ? presentKinds : [...calendarKinds]} committees={committees} />}
              />
              {!result.ok && result.problem.status >= 500 ? (
                <RetryError title="We couldn't load your calendar. Try again." requestId={result.problem.requestId} />
              ) : (
                <PageState result={result}>
                  {(feed) => {
                    const items = toGridItems(feed.items, p, tz);
                    const selected = p.item ? feed.items.find((i) => i.id === p.item) : undefined;
                    if (!items.length)
                      return filtered ? (
                        <EmptyState
                          icon={FilterXIcon}
                          title="Nothing matches"
                          description={`Nothing matches your filters for ${rangeLabel}.`}
                          action={
                            <ButtonLink
                              href={hrefFor(p, { kinds: [], committeeId: undefined, mine: false, item: undefined })}
                              variant="outline"
                            >
                              Clear filters
                            </ButtonLink>
                          }
                        />
                      ) : (
                        <EmptyState
                          icon={CalendarDaysIcon}
                          title="Nothing scheduled"
                          description={`Your calendar shows events, meetings, school dates, shifts, bookings and household tasks. Nothing is scheduled for ${rangeLabel}.`}
                          action={
                            <ButtonLink href={`${base}/events`} variant="outline">
                              Browse events
                            </ButtonLink>
                          }
                        />
                      );
                    const dayHref = (d: string) => hrefFor(p, { view: "week", date: d, item: undefined });
                    return (
                      <>
                        <CalendarLegend items={items} />
                        <div className="hidden lg:block">
                          <CalendarGrid view={p.view} items={items} anchorDate={p.date} timeZone={tz} today={today} dayHref={dayHref} />
                        </div>
                        <div className="lg:hidden">
                          <CalendarGrid view="agenda" items={items} anchorDate={p.date} timeZone={tz} today={today} />
                        </div>
                        {selected ? <CalendarItemDialog key={selected.id} item={selected} timeZone={tz} /> : null}
                      </>
                    );
                  }}
                </PageState>
              )}
            </div>
          </>
        );
      }}
    </SectionGate>
  );
}
