import { mainSideGrid } from "@/components/shared/layout-classes";
import { Share2Icon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getEventDetail, isPast } from "@/features/events/api";
import { AutoRefresh, EventsOffline, EventStatusBadge, MountToast } from "@/features/events/components/common";
import { BudgetReservationCard, EventStatusBanner, OfficialLabel } from "@/features/events/components/Display";
import { LifecycleActions, ManagerMenu, VolunteerRoleList } from "@/features/events/components/Manage";
import { RegistrationPanel } from "@/features/events/components/RegistrationPanel";
import { placesText, statusWords } from "@/features/events/labels";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Event" };

type Params = Promise<{ camp: string; eventId: string }>;
const DENIED = "You can't open this event. It may be for a different group, or it may have been removed.";

/** EVT-03 Event detail and registration. */
export default function EventPage({ params, searchParams }: { params: Params; searchParams: Promise<{ notice?: string }> }) {
  return (
    <SectionGate params={params} section="events">
      {async (ctx) => {
        const [{ eventId }, sp] = await Promise.all([params, searchParams]);
        const base = `/c/${ctx.camp.slug}`;
        const tz = ctx.camp.timeZone;
        const res = await getEventDetail(ctx.camp.campId, eventId);
        if (!res.ok)
          return (
            <>
              <PageHeader title="Event" breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: "Event" }]} />
              {res.problem.status === 403 || res.problem.status === 404 ? (
                <PermissionDenied reason={DENIED} backHref={`${base}/events`} backLabel="Back to events" />
              ) : (
                <ErrorState title="We couldn't load this event" description="Try again in a moment." requestId={res.problem.requestId} />
              )}
            </>
          );
        const { event: e, mine, children } = res.data;
        const manager = e.viewer.canManage || e.viewer.canViewApproval;
        const showStatus = manager || e.status === "cancelled" || e.status === "completed" || e.status === "archived";
        const isFinance = hasRole(ctx.access, "finance_officer");
        const isAdmin = hasRole(ctx.access, "camp_admin");
        const ended = isPast(e.endsAt);
        const places = placesText(e.capacity, e.placesLeft);
        return (
          <>
            <AutoRefresh />
            {sp.notice === "locked" ? <MountToast title={`This event can't be edited while it's ${statusWords[e.status]}.`} /> : null}
            <EventsOffline message="You're offline. Connect to change your registration." />
            <PageHeader
              title={e.title}
              breadcrumbs={[{ label: "Events", href: `${base}/events` }, { label: e.title }]}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  {showStatus ? <EventStatusBadge status={e.status} /> : null}
                  {e.official ? <OfficialLabel /> : null}
                  <ManagerMenu base={base} campId={ctx.camp.campId} event={e} registeredHouseholds={e.registeredHouseholds ?? 0} />
                </div>
              }
            />
            <EventStatusBanner event={e} base={base} />
            {e.status === "cancelled" ? (
              <Alert variant="destructive" className="mb-6">
                <AlertTitle>This event was cancelled</AlertTitle>
                {e.cancelReason ? <AlertDescription>{e.cancelReason}</AlertDescription> : null}
              </Alert>
            ) : null}
            <div className={`${mainSideGrid} pb-24 lg:pb-0`}>
              <div className="min-w-0 space-y-6">
                <MetaList
                  items={[
                    { label: "When", value: <DateText value={e.startsAt} end={e.endsAt} format="timeRange" timeZone={tz} /> },
                    { label: "Date", value: <DateText value={e.startsAt} format="dateLong" timeZone={tz} /> },
                    { label: "Where", value: e.venue.name || "To be confirmed" },
                    {
                      label: "Hosted by",
                      value: e.hostedBy.type === "committee" && e.hostedBy.id ? <Link className="underline" href={`${base}/committees/${e.hostedBy.id}`}>{e.hostedBy.name}</Link> : e.hostedBy.name,
                    },
                    ...(places ? [{ label: "Capacity", value: <span className="tabular">{places}</span> }] : []),
                    ...(e.registrationRequired
                      ? [{ label: "Registration", value: <>Closes <DateText value={e.registrationClosesAt ?? e.startsAt} format="datetime" timeZone={tz} /></> }]
                      : []),
                  ]}
                />
                <div className="max-w-[72ch] whitespace-pre-line">{e.description || "No description yet."}</div>
                {e.status === "published" && e.viewer.isResident ? (
                  <ButtonLink variant="outline" href={`${base}/wall?shareEvent=${e.id}`}>
                    <Share2Icon aria-hidden />
                    Share on wall
                  </ButtonLink>
                ) : null}
              </div>
              <aside className="space-y-4">
                <RegistrationPanel campId={ctx.camp.campId} base={base} timeZone={tz} event={e} mine={mine} childNames={children} />
                <VolunteerRoleList campId={ctx.camp.campId} event={e} />
                {manager ? (
                  <>
                    <LifecycleActions
                      campId={ctx.camp.campId}
                      base={base}
                      event={e}
                      ended={ended}
                      isFinance={isFinance}
                      isAdmin={isAdmin}
                      registeredHouseholds={e.registeredHouseholds ?? 0}
                      reconcileUrl={`${base}/finance/reports?tab=closeout&scope=event&scopeId=${e.id}`}
                    />
                    {e.budget && ctx.camp.features.includes("finance") ? (
                      <BudgetReservationCard budget={e.budget} timeZone={tz} financeHref={isFinance || isAdmin ? `${base}/finance` : undefined} />
                    ) : null}
                    <nav aria-label="Event management" className="flex flex-wrap gap-2">
                      {e.viewer.canViewApproval ? <ButtonLink variant="outline" size="sm" href={`${base}/events/${e.id}/approval`}>Approval</ButtonLink> : null}
                      {e.viewer.canCheckIn ? <ButtonLink variant="outline" size="sm" href={`${base}/events/${e.id}/attendees`}>Attendees</ButtonLink> : null}
                      {e.viewer.canCheckIn ? <ButtonLink variant="outline" size="sm" href={`${base}/events/${e.id}/check-in`}>Check-in</ButtonLink> : null}
                    </nav>
                  </>
                ) : e.viewer.canCheckIn ? (
                  <nav aria-label="Event staff" className="flex flex-wrap gap-2">
                    <ButtonLink variant="outline" size="sm" href={`${base}/events/${e.id}/attendees`}>Attendees</ButtonLink>
                    <ButtonLink variant="outline" size="sm" href={`${base}/events/${e.id}/check-in`}>Check-in</ButtonLink>
                  </nav>
                ) : null}
              </aside>
            </div>
          </>
        );
      }}
    </SectionGate>
  );
}
