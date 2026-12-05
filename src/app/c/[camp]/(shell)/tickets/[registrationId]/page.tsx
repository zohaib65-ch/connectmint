import { TicketIcon } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getTicket } from "@/features/events/api";
import { EventsOffline } from "@/features/events/components/common";
import { TicketView } from "@/features/events/components/TicketView";

export const metadata: Metadata = { title: "Your ticket" };

type Params = Promise<{ camp: string; registrationId: string }>;

/** EVT-08 My ticket (QR). */
export default function TicketPage({ params }: { params: Params }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const { registrationId } = await params;
        const base = `/c/${ctx.camp.slug}`;
        const res = await getTicket(ctx.camp.campId, registrationId);
        if (!res.ok)
          return (
            <>
              <PageHeader title="Your ticket" breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: "Ticket" }]} />
              {res.problem.status === 403 || res.problem.status === 404 ? (
                <PermissionDenied reason="This ticket belongs to another household." backHref={`${base}/events`} backLabel="Back to events" />
              ) : (
                <ErrorState title="We couldn't load your ticket" description="Try again, or open it again when you're online." requestId={res.problem.requestId} />
              )}
            </>
          );
        const t = res.data;
        const eventHref = `${base}/events/${t.event.id}`;
        return (
          <>
            <EventsOffline message="You're offline. Your ticket still works." />
            <PageHeader
              title="Your ticket"
              breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: t.event.title, href: eventHref }, { label: "Ticket" }]}
              actions={<ButtonLink variant="outline" href={eventHref}>Event details</ButtonLink>}
            />
            {t.status === "waitlisted" ? (
              <EmptyState
                icon={TicketIcon}
                title="Tickets show here once your place is confirmed"
                description={`You're number ${t.waitlistPosition ?? "?"} on the waitlist. We'll notify you if a place opens.`}
                action={<ButtonLink href={eventHref}>Event details</ButtonLink>}
              />
            ) : (
              <TicketView ticket={t} timeZone={ctx.camp.timeZone} />
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
