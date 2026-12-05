import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getBuilderOptions, getEvents } from "@/features/events/api";
import { EventsOffline, MountToast } from "@/features/events/components/common";
import { EventBuilderForm } from "@/features/events/components/EventBuilderForm";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "New event" };

/** EVT-02 Event builder (create). */
export default function NewEventPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ committeeId?: string }> }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "Events", href: `${base}/events` }, { label: "New event" }];
        const [opts, list] = await Promise.all([
          getBuilderOptions(ctx.camp.campId, ctx.camp.features.includes("facilities")),
          getEvents(ctx.camp.campId, { scope: "upcoming", limit: 1 }),
        ]);
        if (!opts.ok)
          return (
            <>
              <PageHeader title="New event" breadcrumbs={crumbs} />
              <ErrorState title="We couldn't load the event builder" description="Try again in a moment." requestId={opts.problem.requestId} />
            </>
          );
        // No "Hosted by" option and no event.create grant anywhere: the role can't create events at all.
        if (!opts.data.hosts.length && !ctx.access.permissions.some((g) => g.key === "event.create"))
          return (
            <>
              <PageHeader title="New event" breadcrumbs={crumbs} />
              <PermissionDenied reason="You can't create events. Only committee planners, coordinators and camp admins can." backHref={`${base}/events`} backLabel="Go to Events" />
            </>
          );
        const hostKeys = opts.data.hosts.map((h) => (h.type === "camp" ? "camp" : h.id));
        const outOfScope = Boolean(sp.committeeId && !hostKeys.includes(sp.committeeId));
        const names = Object.fromEntries((list.ok ? list.data.committees : []).map((c) => [c.id, c.name]));
        return (
          <>
            <PageHeader title="New event" breadcrumbs={crumbs} />
            {outOfScope ? <MountToast title="You can't create events for that committee." /> : null}
            <EventsOffline message="You're offline. You can keep editing, but you need a connection to save or submit." />
            <EventBuilderForm
              campId={ctx.camp.campId}
              base={base}
              timeZone={ctx.camp.timeZone}
              currency={ctx.camp.currency}
              features={ctx.camp.features}
              isAdmin={hasRole(ctx.access, "camp_admin")}
              hosts={opts.data.hosts}
              facilities={opts.data.facilities}
              committeeNames={names}
              initialHost={sp.committeeId && !outOfScope ? sp.committeeId : undefined}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
