// HOME-01 sections. Each is an async Server Component rendered in its own Suspense boundary with its own
// skeleton and inline error, so one failing request never blanks the page.

import Image from "next/image";
import Link from "next/link";
import { CalendarDaysIcon, MapIcon, MegaphoneIcon } from "lucide-react";
import { navIcons } from "@/components/layout/nav";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EventCard } from "@/components/shared/feeds/EventCard";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { formatInZone } from "@/lib/format/date";
import { getHomeNotices, getHomeSummary, getUpcoming, getWelcomeChecklist } from "../api";
import { HeadcountCard } from "./HeadcountCard";
import { LiveTodayStrip } from "./LiveTodayStrip";
import { NoticeList, NoticeRow } from "./NoticeList";
import { NoticesLive } from "./NoticesLive";
import { RetryError } from "./RetryError";
import { WelcomeChecklistCard } from "./WelcomeChecklistCard";

type Ctx = { campId: string; base: string; timeZone: string; campName: string };

const urgentKinds = new Set(["emergency", "urgent"]);

export async function UrgentNoticeBanner({ campId, timeZone }: Ctx) {
  const result = await getHomeNotices(campId);
  const urgent = result.ok ? result.data.filter((n) => urgentKinds.has(n.kind)) : [];
  return (
    <>
      <NoticesLive />
      {urgent.length ? (
        <section aria-label="Urgent notices" className="space-y-2">
          {urgent.map((n) => (
            <NoticeRow key={n.id} notice={n} timeZone={timeZone} banner />
          ))}
        </section>
      ) : null}
    </>
  );
}

export async function TodaySection({ campId, base, timeZone }: Ctx) {
  const result = await getHomeSummary(campId);
  if (!result.ok)
    return (
      <section aria-labelledby="today-error" className="space-y-2">
        <h2 id="today-error" className="text-lg">
          Today
        </h2>
        <RetryError title="We couldn't load today. Try again." requestId={result.problem.requestId} />
      </section>
    );
  return <LiveTodayStrip items={result.data.today} timeZone={timeZone} now={result.data.now} base={base} />;
}

export async function NoticesSection({ campId, base, timeZone }: Ctx) {
  const result = await getHomeNotices(campId);
  return (
    <SectionCard
      title="Notices"
      action={
        <Link href={`${base}/messages`} className="text-sm font-medium underline-offset-4 hover:underline">
          All announcements
        </Link>
      }
    >
      {!result.ok ? (
        <RetryError title="We couldn't load notices. Try again." requestId={result.problem.requestId} />
      ) : (
        (() => {
          const rest = result.data.filter((n) => !urgentKinds.has(n.kind)).slice(0, 5);
          return rest.length ? (
            <NoticeList notices={rest} timeZone={timeZone} />
          ) : (
            <EmptyState
              icon={MegaphoneIcon}
              title="No new notices"
              description="Notices from your camp show here. There's nothing new right now."
            />
          );
        })()
      )}
    </SectionCard>
  );
}

export async function ComingUpSection({ campId, base, timeZone }: Ctx) {
  const result = await getUpcoming(campId);
  const footer = (
    <ButtonLink href={`${base}/calendar`} variant="outline" size="sm" className="h-11">
      Open calendar
    </ButtonLink>
  );
  if (!result.ok)
    return (
      <SectionCard title="Coming up">
        <RetryError title="We couldn't load what's coming up. Try again." requestId={result.problem.requestId} />
      </SectionCard>
    );
  const { obligations, events } = result.data;
  return (
    <SectionCard title="Coming up" action={footer}>
      {obligations.length + events.length === 0 ? (
        <EmptyState
          icon={CalendarDaysIcon}
          title="Nothing coming up"
          description="Your shifts, meetings and events show here. Nothing is coming up in the next 14 days."
          action={
            <ButtonLink href={`${base}/events`} variant="outline">
              Browse events
            </ButtonLink>
          }
        />
      ) : (
        <div className="space-y-4">
          {obligations.length ? (
            <ItemGroup className="gap-2">
              {obligations.map((o) => (
                <Item key={o.id} variant="outline" size="sm" render={<Link href={o.href} />}>
                  <ItemContent>
                    <ItemTitle>{o.title}</ItemTitle>
                    <ItemDescription>
                      <DateText value={o.at} format="relative" timeZone={timeZone} />
                    </ItemDescription>
                  </ItemContent>
                  {o.status ? (
                    <ItemActions>
                      <StatusBadge status={o.status} size="sm" />
                    </ItemActions>
                  ) : null}
                </Item>
              ))}
            </ItemGroup>
          ) : null}
          {events.length ? (
            <ul className="space-y-2" aria-label="Next events">
              {events.map((e) => (
                <li key={e.id}>
                  <EventCard
                    variant="compact"
                    timeZone={timeZone}
                    href={e.href}
                    event={{
                      id: e.id,
                      title: e.title,
                      startsAt: e.startAt,
                      endsAt: e.endAt,
                      venue: e.venue ?? "",
                      going: e.going,
                      capacity: e.capacity,
                      status: "published",
                      official: e.official,
                      rsvp: e.myRsvp === "registered" ? "going" : null,
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </SectionCard>
  );
}

/** HOME-01 item 5: shown while the checklist is neither complete nor hidden. */
export async function WelcomeSection({ campId, base }: Ctx) {
  const checklist = await getWelcomeChecklist(campId);
  if (!checklist || checklist.dismissed || checklist.doneCount >= checklist.total) return null;
  return <WelcomeChecklistCard campId={campId} base={base} doneCount={checklist.doneCount} total={checklist.total} />;
}

export async function QuickLinksSection({ campId }: Ctx) {
  const result = await getHomeSummary(campId);
  if (!result.ok) return <RetryError title="We couldn't load your quick links. Try again." requestId={result.problem.requestId} />;
  if (!result.data.quickLinks.length) return null;
  return (
    <section aria-labelledby="quick-links-title" className="space-y-3">
      <h2 id="quick-links-title" className="text-base">
        Quick links
      </h2>
      <ul className="grid grid-cols-4 gap-2">
        {result.data.quickLinks.map((l) => {
          const Icon = navIcons[l.icon];
          return (
            <li key={l.key}>
              <Link
                href={l.href}
                className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-card border bg-card p-2 text-center text-xs font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <Icon aria-hidden className="size-5 text-brand" />
                <span className="line-clamp-2">{l.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export async function HeadcountSection({ campId, base, isAdmin }: Ctx & { isAdmin: boolean }) {
  const result = await getHomeSummary(campId);
  if (!result.ok) return <RetryError title="We couldn't load the headcount. Try again." requestId={result.problem.requestId} />;
  if (!result.data.headcount) return null;
  return <HeadcountCard initial={result.data.headcount} base={base} isAdmin={isAdmin} />;
}

export async function MapSection({ campId, base, timeZone, campName }: Ctx) {
  const result = await getHomeSummary(campId);
  if (!result.ok) return <RetryError title="We couldn't load the camp map. Try again." requestId={result.problem.requestId} />;
  const map = result.data.map;
  return (
    <SectionCard
      title="Camp map"
      action={
        map ? (
          <ButtonLink href={`${base}/map`} variant="outline" size="sm" className="h-11">
            Open map
          </ButtonLink>
        ) : undefined
      }
    >
      {map ? (
        <>
          <Image
            src={map.previewImageUrl}
            alt={`Map of ${campName}`}
            width={640}
            height={400}
            unoptimized
            className="h-auto w-full rounded-control border bg-muted"
          />
          <p className="mt-2 text-[13px] text-muted-foreground">Version of {formatInZone(map.versionDate, "dayMonth", timeZone)}</p>
        </>
      ) : (
        <EmptyState icon={MapIcon} title="No map yet" description="Your camp map shows here once your camp admin publishes one." />
      )}
    </SectionCard>
  );
}

// ---- Skeletons, shaped like each section (spec: Loading) ----

export const BannerSkeleton = () => <Skeleton className="h-16 w-full" />;
export const StripSkeleton = () => (
  <div className="space-y-2">
    <Skeleton className="h-6 w-24" />
    <div className="grid grid-cols-3 gap-2">
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
  </div>
);
export const RowsSkeleton = ({ rows = 5, title }: { rows?: number; title: string }) => (
  <div className="space-y-2 rounded-card border bg-card p-4" role="status" aria-label={`Loading ${title}`}>
    <Skeleton className="h-5 w-32" />
    {Array.from({ length: rows }, (_, i) => (
      <Skeleton key={i} className="h-14 w-full" />
    ))}
  </div>
);
export const GridSkeleton = () => (
  <div className="grid grid-cols-4 gap-2">
    {Array.from({ length: 8 }, (_, i) => (
      <Skeleton key={i} className="h-20" />
    ))}
  </div>
);
export const StatsSkeleton = () => (
  <div className="grid grid-cols-2 gap-2">
    {Array.from({ length: 4 }, (_, i) => (
      <Skeleton key={i} className="h-20" />
    ))}
  </div>
);
export const MapSkeleton = () => <Skeleton className="aspect-[8/5] w-full" />;
