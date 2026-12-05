import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { addDays } from "@/components/shared/data/calendar-utils";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { getEvents } from "@/features/events/api";
import { EventsBrowser, NewEventButton } from "@/features/events/components/EventsBrowser";
import type { EventStatus } from "@/lib/api/domains/events/types";
import { localDateInZone } from "@/lib/format/date";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("events").title };

type SP = Promise<Record<string, string | undefined>>;
const PAGE = 20;

/** EVT-01 Events list and calendar. */
export default function EventsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: SP }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const tz = ctx.camp.timeZone;
        const today = localDateInZone(new Date(), tz);
        const tab = sp.tab === "mine" || sp.tab === "managing" ? sp.tab : "upcoming";
        const view = sp.view === "calendar" ? "calendar" : "list";
        const calView = sp.cal === "week" ? "week" : "month";
        const anchor = sp.anchor && /^\d{4}-\d{2}-\d{2}$/.test(sp.anchor) ? sp.anchor : today;
        const more = Math.min(Math.max(1, Number(sp.more ?? 1) || 1), 10);
        const filters = {
          q: sp.q || undefined,
          committeeId: sp.committeeId || undefined,
          status: tab === "managing" && sp.status ? (sp.status as EventStatus) : undefined,
          registrationOpen: sp.open === "1" ? true : undefined,
        };
        const validRange = !(sp.from && sp.to && sp.to < sp.from);
        const range =
          view === "calendar"
            ? { from: addDays(`${anchor.slice(0, 7)}-01`, -7), to: addDays(`${anchor.slice(0, 7)}-01`, 45) }
            : { from: validRange ? sp.from || undefined : undefined, to: validRange ? sp.to || undefined : undefined };
        const res = await getEvents(ctx.camp.campId, { scope: tab, ...filters, ...range, limit: view === "calendar" ? 100 : PAGE * more });
        const header = (canCreate: boolean) => (
          <PageHeader title="Events" description={sectionById("events").description} actions={canCreate ? <NewEventButton base={base} /> : undefined} />
        );
        if (!res.ok)
          return (
            <>
              {header(false)}
              <ErrorState title="We couldn't load events" description="Check your connection and try again." requestId={res.problem.requestId} />
            </>
          );
        const page = res.data;
        return (
          <>
            {header(page.viewer.canCreate)}
            <EventsBrowser
              base={base}
              timeZone={tz}
              today={today}
              tab={tab === "managing" && !page.viewer.showManaging ? "upcoming" : tab}
              view={view}
              calView={calView}
              anchor={anchor}
              items={page.items}
              hasMore={Boolean(page.nextCursor)}
              canCreate={page.viewer.canCreate}
              showManaging={page.viewer.showManaging}
              committees={page.committees}
              filtered={Boolean(filters.q || filters.committeeId || filters.status || filters.registrationOpen || sp.from || sp.to)}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
