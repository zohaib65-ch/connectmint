import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { DateText } from "@/components/shared/display/DateText";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getBuilderOptions, getEvent, getEvents } from "@/features/events/api";
import { EventsOffline, EventStatusBadge } from "@/features/events/components/common";
import { EventBuilderForm } from "@/features/events/components/EventBuilderForm";
import { stageName } from "@/features/events/labels";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Edit event" };

type Params = Promise<{ camp: string; eventId: string }>;

/** EVT-04 Event builder (edit draft / revision). */
export default function EditEventPage({ params }: { params: Params }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const { eventId } = await params;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "Events", href: `${base}/events` }, { label: "Edit event" }];
        const res = await getEvent(ctx.camp.campId, eventId);
        if (!res.ok)
          return (
            <>
              <PageHeader title="Edit event" breadcrumbs={crumbs} />
              {res.problem.status === 403 || res.problem.status === 404 ? (
                <PermissionDenied reason="You can't open this event. It may be for a different group, or it may have been removed." backHref={`${base}/events`} backLabel="Back to events" />
              ) : (
                <ErrorState title="We couldn't load this event for editing" description="Try again." requestId={res.problem.requestId} />
              )}
            </>
          );
        const e = res.data;
        if (!e.viewer.canManage)
          return (
            <>
              <PageHeader title="Edit event" breadcrumbs={crumbs} />
              <PermissionDenied reason="Only the event owner, committee chairs, coordinators and camp admins can edit this event." backHref={`${base}/events/${e.id}`} backLabel="Back to event" />
            </>
          );
        if (e.status !== "draft" && e.status !== "in_revision") redirect(`${base}/events/${e.id}?notice=locked`);
        const [opts, list] = await Promise.all([
          getBuilderOptions(ctx.camp.campId, ctx.camp.features.includes("facilities")),
          getEvents(ctx.camp.campId, { scope: "upcoming", limit: 1 }),
        ]);
        if (!opts.ok)
          return (
            <>
              <PageHeader title="Edit event" breadcrumbs={crumbs} />
              <ErrorState title="We couldn't load this event for editing" description="Try again." requestId={opts.problem.requestId} />
            </>
          );
        // The current host stays selectable even if the editor (an admin or chair) couldn't create for it.
        const hosts = opts.data.hosts.some((h) => (h.type === "camp" ? e.hostedBy.type === "camp" : h.id === e.hostedBy.id))
          ? opts.data.hosts
          : [{ type: e.hostedBy.type, id: e.hostedBy.id, name: e.hostedBy.name, canPublish: false, linkedCommitteeIds: [] }, ...opts.data.hosts];
        const names = Object.fromEntries((list.ok ? list.data.committees : []).map((c) => [c.id, c.name]));
        const ret = e.latestReturn;
        return (
          <>
            <PageHeader
              title="Edit event"
              breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: e.title || "Event", href: `${base}/events/${e.id}` }, { label: "Edit" }]}
              actions={<EventStatusBadge status={e.status} />}
            />
            {e.status === "in_revision" && ret ? (
              <Alert className="mb-6 border-attention bg-attention-soft">
                <AlertTitle>
                  Returned by {stageName[ret.stage]} review on <DateText value={ret.decidedAt} format="date" timeZone={ctx.camp.timeZone} />
                </AlertTitle>
                <AlertDescription className="space-y-1">
                  <p>{ret.comment}</p>
                  <Link className="underline" href={`${base}/events/${e.id}/approval`}>
                    See all comments
                  </Link>
                </AlertDescription>
              </Alert>
            ) : null}
            <EventsOffline message="You're offline. You can keep editing, but you need a connection to save or submit." />
            <EventBuilderForm
              key={e.id}
              campId={ctx.camp.campId}
              base={base}
              timeZone={ctx.camp.timeZone}
              currency={ctx.camp.currency}
              features={ctx.camp.features}
              isAdmin={hasRole(ctx.access, "camp_admin")}
              hosts={hosts}
              facilities={opts.data.facilities}
              committeeNames={names}
              event={e}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
