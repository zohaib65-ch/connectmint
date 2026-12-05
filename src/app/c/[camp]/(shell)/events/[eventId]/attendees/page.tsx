import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getEvent, getRegistrations, isPast } from "@/features/events/api";
import { AttendeeTable, type AttendeeTab } from "@/features/events/components/Attendees";
import { AutoRefresh, EventsOffline } from "@/features/events/components/common";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Attendees" };

type Params = Promise<{ camp: string; eventId: string }>;
type SP = Promise<Record<string, string | undefined>>;
const PAGE = 20;
const TABS: AttendeeTab[] = ["confirmed", "waitlist", "cancelled", "attendance"];

/** EVT-07 Registrations, waitlist, attendance. */
export default function AttendeesPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const [{ eventId }, sp] = await Promise.all([params, searchParams]);
        const base = `/c/${ctx.camp.slug}`;
        const back = `${base}/events/${eventId}`;
        const crumbs = [{ label: "Events", href: `${base}/events` }, { label: "Event", href: back }, { label: "Attendees" }];
        const ev = await getEvent(ctx.camp.campId, eventId);
        if (!ev.ok || !ev.data.viewer.canCheckIn)
          return (
            <>
              <PageHeader title="Attendees" breadcrumbs={crumbs} />
              {ev.ok || ev.problem.status === 403 || ev.problem.status === 404 ? (
                <PermissionDenied reason="Only event staff can see registrations." backHref={ev.ok ? back : `${base}/events`} backLabel={ev.ok ? "Back to event" : "Back to events"} />
              ) : (
                <ErrorState title="We couldn't load registrations" description="Try again." requestId={ev.problem.requestId} />
              )}
            </>
          );
        const tab = TABS.includes(sp.tab as AttendeeTab) ? (sp.tab as AttendeeTab) : "confirmed";
        const page = Math.max(1, Number(sp.page ?? 1) || 1);
        const res = await getRegistrations(ctx.camp.campId, eventId, {
          status: tab === "waitlist" ? "waitlisted" : tab === "cancelled" ? "cancelled" : "confirmed",
          checkedIn: tab === "attendance" ? true : sp.notIn === "1" ? false : undefined,
          q: sp.q && sp.q.length >= 2 ? sp.q : undefined,
          consent: sp.consent === "missing" ? "missing" : undefined,
          hasChildren: sp.children === "1" ? true : undefined,
          sort: sp.sort,
          page,
          limit: PAGE,
        });
        if (!res.ok)
          return (
            <>
              <PageHeader title="Attendees" breadcrumbs={crumbs} />
              <ErrorState title="We couldn't load registrations" description="Try again." requestId={res.problem.requestId} />
            </>
          );
        const { event: e, page: data } = res.data;
        const c = data.counts;
        const href = (t: string) => `${base}/events/${e.id}/attendees?tab=${t}`;
        const inProgress = isPast(e.startsAt) && !isPast(e.endsAt);
        const canCancel = hasRole(ctx.access, "camp_admin") || hasRole(ctx.access, "coordinator") || (e.viewer.canManage && !e.viewer.isOwner);
        return (
          <>
            {inProgress ? <AutoRefresh intervalMs={30_000} /> : null}
            <EventsOffline message="You're offline. Attendee lists need a connection." />
            <PageHeader
              title="Attendees"
              description={e.title}
              breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: e.title, href: back }, { label: "Attendees" }]}
              actions={<ButtonLink href={`${base}/events/${e.id}/check-in`}>Check-in</ButtonLink>}
            />
            <div className="-mx-4 mb-6 overflow-x-auto px-4 lg:mx-0 lg:px-0">
              <StatGroup
                label="Registrations"
                stats={[
                  { label: "Confirmed people", value: c.confirmedPeople, href: href("confirmed") },
                  { label: "Confirmed households", value: c.confirmedHouseholds, href: href("confirmed") },
                  { label: "Waitlisted people", value: c.waitlistedPeople, href: href("waitlist") },
                  { label: "Checked in", value: c.checkedInPeople, href: href("attendance") },
                  { label: "Places left", value: c.placesLeft ?? "No limit", href: href("confirmed") },
                ]}
              />
            </div>
            <AttendeeTable
              campId={ctx.camp.campId}
              eventId={e.id}
              timeZone={ctx.camp.timeZone}
              tab={tab}
              rows={data.items}
              page={data.page}
              pageSize={PAGE}
              total={data.total}
              sort={sp.sort}
              canCancel={canCancel}
              filtered={Boolean(sp.q || sp.consent || sp.notIn || sp.children)}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
