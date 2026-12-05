import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { ApprovalTimeline, AuditTimeline } from "@/components/shared/data/timelines";
import { DateText } from "@/components/shared/display/DateText";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { getApproval, isPast } from "@/features/events/api";
import { ReviewDecisionPanel } from "@/features/events/components/Approval";
import { AutoRefresh, EventsOffline, EventStatusBadge } from "@/features/events/components/common";
import { BudgetReservationCard } from "@/features/events/components/Display";
import { LifecycleActions } from "@/features/events/components/Manage";
import { eventStatusBadge } from "@/features/events/labels";
import { timelineFor } from "@/features/events/timeline";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Approval" };

type Params = Promise<{ camp: string; eventId: string }>;
const holdLabel = { tentative: "Tentative hold", booked: "Booked", released: "Released" } as const;

/** EVT-05 Approval tracking. */
export default function ApprovalPage({ params, searchParams }: { params: Params; searchParams: Promise<{ history?: string }> }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const [{ eventId }, sp] = await Promise.all([params, searchParams]);
        const base = `/c/${ctx.camp.slug}`;
        const tz = ctx.camp.timeZone;
        const res = await getApproval(ctx.camp.campId, eventId, sp.history);
        if (!res.ok)
          return (
            <>
              <PageHeader title="Approval" breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: "Approval" }]} />
              {res.problem.status === 403 || res.problem.status === 404 ? (
                <PermissionDenied reason="Only the event owner and its reviewers can see the approval." backHref={`${base}/events/${eventId}`} backLabel="Back to event" />
              ) : (
                <ErrorState title="We couldn't load the approval for this event" description="Try again." requestId={res.problem.requestId} />
              )}
            </>
          );
        const { event: e, approval: a } = res.data;
        const isFinance = hasRole(ctx.access, "finance_officer");
        const isAdmin = hasRole(ctx.access, "camp_admin");
        const [current, ...earlier] = a.rounds;
        const reviewing = e.viewer.reviewableStages.length > 0;
        const featuresFinance = ctx.camp.features.includes("finance");
        return (
          <>
            <AutoRefresh />
            <EventsOffline message="You're offline. Approval needs a connection." />
            <PageHeader
              title="Approval"
              description={e.title}
              breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: e.title, href: `${base}/events/${e.id}` }, { label: "Approval" }]}
              actions={<EventStatusBadge status={e.status} />}
            />
            <p className="sr-only" aria-live="polite">
              Current status: {eventStatusBadge[e.status].label}
            </p>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
              <div className="order-2 min-w-0 flex-1 space-y-6 lg:order-1">
                <SectionCard title={current ? `Round ${current.round}` : "Approval"}>
                  <ApprovalTimeline stages={timelineFor(current, e.status, true)} timeZone={tz} />
                  {!current ? (
                    <div className="mt-4 space-y-2">
                      <p className="text-sm">This event hasn&apos;t been submitted yet. Submit it to start committee review.</p>
                      {e.viewer.canEdit ? <ButtonLink href={`${base}/events/${e.id}/edit`}>Edit event</ButtonLink> : null}
                    </div>
                  ) : null}
                </SectionCard>
                {earlier.length ? (
                  <Accordion>
                    {earlier.map((r) => (
                      <AccordionItem key={r.round} value={`r${r.round}`}>
                        <AccordionTrigger>
                          Round {r.round}
                          {r.outcome ? `, ${r.outcome.charAt(0).toLowerCase()}${r.outcome.slice(1)}` : ""}
                        </AccordionTrigger>
                        <AccordionContent>
                          <ApprovalTimeline stages={timelineFor(r, e.status, false)} timeZone={tz} />
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                ) : null}
              </div>
              <aside className="order-1 w-full space-y-4 lg:order-2 lg:w-80 lg:shrink-0">
                {reviewing ? <ReviewDecisionPanel campId={ctx.camp.campId} event={e} /> : null}
                {a.budget && featuresFinance ? (
                  <BudgetReservationCard budget={a.budget} timeZone={tz} financeHref={isFinance || isAdmin ? `${base}/finance` : undefined} />
                ) : null}
                {a.facilityHold ? (
                  <SectionCard title="Venue">
                    <p className="font-medium">{a.facilityHold.name}</p>
                    <p className="text-sm text-muted-foreground">
                      <DateText value={a.facilityHold.startsAt} format="date" timeZone={tz} />,{" "}
                      <DateText value={a.facilityHold.startsAt} end={a.facilityHold.endsAt} format="timeRange" timeZone={tz} />
                    </p>
                    <p className="text-sm">{holdLabel[a.facilityHold.state]}</p>
                    <Link className="text-sm underline" href={`${base}/facilities`}>
                      Open facility
                    </Link>
                  </SectionCard>
                ) : null}
                <LifecycleActions
                  campId={ctx.camp.campId}
                  base={base}
                  event={e}
                  ended={isPast(e.endsAt)}
                  isFinance={isFinance}
                  isAdmin={isAdmin}
                  registeredHouseholds={e.registeredHouseholds ?? 0}
                  reconcileUrl={a.closeout?.reconcileUrl}
                />
              </aside>
            </div>
            <section aria-labelledby="history" className="mt-8 space-y-3">
              <h2 id="history" className="text-lg">
                Event history
              </h2>
              {a.history.length ? (
                <AuditTimeline entries={a.history.map((h) => ({ id: h.id, actor: h.actor.name, action: h.action, at: h.occurredAt, reason: h.reason }))} timeZone={tz} />
              ) : (
                <p className="text-sm text-muted-foreground">Changes to this event show here. Nothing has happened yet.</p>
              )}
              {a.historyNextCursor ? (
                <ButtonLink variant="outline" href={`${base}/events/${e.id}/approval?history=${a.historyNextCursor}`} scroll={false}>
                  Load more
                </ButtonLink>
              ) : null}
            </section>
          </>
        );
      }}
    </SectionGate>
  );
}
