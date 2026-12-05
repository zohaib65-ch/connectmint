import { UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { DateText } from "@/components/shared/display/DateText";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getEvent, getRegistrations } from "@/features/events/api";
import { CheckInView } from "@/features/events/components/CheckIn";
import { AutoRefresh, EventsOffline } from "@/features/events/components/common";

export const metadata: Metadata = { title: "Check-in" };

type Params = Promise<{ camp: string; eventId: string }>;

/** EVT-06 Check-in. */
export default function CheckInPage({ params }: { params: Params }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const { eventId } = await params;
        const base = `/c/${ctx.camp.slug}`;
        const back = `${base}/events/${eventId}`;
        const crumbs = [{ label: "Events", href: `${base}/events` }, { label: "Event", href: back }, { label: "Check-in" }];
        const ev = await getEvent(ctx.camp.campId, eventId);
        if (!ev.ok)
          return (
            <>
              <PageHeader title="Check-in" breadcrumbs={crumbs} />
              {ev.problem.status === 403 || ev.problem.status === 404 ? (
                <PermissionDenied reason="Only event staff can check people in." backHref={`${base}/events`} backLabel="Back to events" />
              ) : (
                <ErrorState title="We couldn't load check-in" description="Try again." requestId={ev.problem.requestId} />
              )}
            </>
          );
        if (!ev.data.viewer.canCheckIn)
          return (
            <>
              <PageHeader title="Check-in" breadcrumbs={crumbs} />
              <PermissionDenied reason="Only event staff can check people in." backHref={back} backLabel="Back to event" />
            </>
          );
        const res = await getRegistrations(ctx.camp.campId, eventId, { status: "confirmed", limit: 30 });
        if (!res.ok)
          return (
            <>
              <PageHeader title="Check-in" breadcrumbs={crumbs} />
              <ErrorState title="We couldn't load check-in" description="Try again." requestId={res.problem.requestId} />
            </>
          );
        const { event: e, page } = res.data;
        const c = page.counts;
        const tz = ctx.camp.timeZone;
        const att = `${base}/events/${e.id}/attendees`;
        return (
          <>
            <AutoRefresh intervalMs={15_000} />
            <EventsOffline message="You're offline. Check-in needs a connection so nobody is checked in twice." />
            <PageHeader
              title="Check-in"
              description={e.title}
              breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: e.title, href: back }, { label: "Check-in" }]}
              actions={<ButtonLink variant="outline" href={att}>Open attendees</ButtonLink>}
            />
            <p className="-mt-4 mb-4 text-sm text-muted-foreground">
              <DateText value={e.startsAt} format="date" timeZone={tz} />, <DateText value={e.startsAt} end={e.endsAt} format="timeRange" timeZone={tz} />
            </p>
            <div className="mb-6">
              <StatGroup
                label="Attendance"
                stats={[
                  { label: "Checked in", value: `${c.checkedInPeople} of ${c.confirmedPeople}`, href: `${att}?tab=attendance` },
                  { label: "Households", value: `${c.checkedInHouseholds} of ${c.confirmedHouseholds}`, href: `${att}?tab=confirmed` },
                  { label: "Waitlisted", value: c.waitlistedPeople, href: `${att}?tab=waitlist` },
                ]}
              />
            </div>
            {c.confirmedHouseholds === 0 ? (
              <EmptyState
                icon={UsersIcon}
                title="Check-in lists registered households"
                description="Nobody has registered for this event yet. Share the event to get registrations."
                action={<ButtonLink href={back}>Back to event</ButtonLink>}
              />
            ) : (
              <CheckInView campId={ctx.camp.campId} eventId={e.id} timeZone={tz} initial={page.items} />
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
