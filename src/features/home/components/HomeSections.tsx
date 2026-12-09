// HOME-01 sections. Each is an async Server Component rendered in its own Suspense boundary with its own
// skeleton and inline error, so one failing request never blanks the page.

import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, CalendarDaysIcon, ChevronRightIcon, MapIcon, MegaphoneIcon } from "lucide-react";
import { navIcons } from "@/components/layout/nav";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { DateBlock } from "@/components/shared/feeds/DateBlock";
import { EventCard } from "@/components/shared/feeds/EventCard";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { getHomeNotices, getHomeSummary, getUpcoming, getWelcomeChecklist } from "../api";
import { HeadcountCard } from "./HeadcountCard";
import { LiveTodayStrip } from "./LiveTodayStrip";
import { NoticeList, NoticeRow } from "./NoticeList";
import { NoticesLive } from "./NoticesLive";
import { RetryError } from "./RetryError";
import { WelcomeChecklistCard } from "./WelcomeChecklistCard";

type Ctx = { campId: string; base: string; timeZone: string; campName: string };

/**
 * The lower half of the royal purple welcome band (client design). The TopBar above it is the band's top row
 * on Home. It bleeds over the shell's page padding so the band spans the whole content area.
 */
/** The welcome ("Welcome home, [name]!") lives in the purple top bar; the page keeps its h1 for screen readers. */
export function HomeHeading() {
  return <h1 className="sr-only">Home</h1>;
}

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
    <section aria-labelledby="notices-title" className="space-y-3">
      <SectionHeader id="notices-title" title="Notices" href={`${base}/messages`} linkLabel="All announcements" />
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
    </section>
  );
}

/** Section header (client design): purple semibold heading with an optional "View … →" link. */
function SectionHeader({ id, title, href, linkLabel }: { id: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold text-primary">
        {title}
      </h2>
      {href && linkLabel ? (
        <Link
          href={href}
          className="group inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline [&>svg]:transition-transform hover:[&>svg]:translate-x-0.5"
        >
          {linkLabel}
          <ArrowRightIcon aria-hidden className="ms-1 size-4" />
        </Link>
      ) : null}
    </div>
  );
}

export async function ComingUpSection({ campId, base, timeZone }: Ctx) {
  const result = await getUpcoming(campId);
  const header = <SectionHeader id="coming-up-title" title="Coming up" href={`${base}/calendar`} linkLabel="View calendar" />;
  if (!result.ok)
    return (
      <section aria-labelledby="coming-up-title" className="space-y-3">
        {header}
        <RetryError title="We couldn't load what's coming up. Try again." requestId={result.problem.requestId} />
      </section>
    );
  const { obligations, events } = result.data;
  const today = localDateInZone(new Date(), timeZone);
  const isToday = (iso: string) => localDateInZone(iso, timeZone) === today;
  return (
    <section aria-labelledby="coming-up-title" className="space-y-3">
      {header}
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
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3" aria-label="Coming up">
          {obligations.map((o) => (
            <li key={o.id}>
              <Link
                href={o.href}
                className="group flex items-center gap-3 rounded-card border bg-card p-3 shadow-card transition-colors duration-[var(--motion-fast)] hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <DateBlock value={o.at} timeZone={timeZone} highlight={isToday(o.at)} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate font-heading text-base font-semibold">{o.title}</span>
                  <span className="truncate tabular text-[13px] text-muted-foreground">
                    <DateText value={o.at} format="relative" timeZone={timeZone} />
                  </span>
                  {o.status ? (
                    <span className="flex">
                      <StatusBadge status={o.status} size="sm" />
                    </span>
                  ) : null}
                </span>
                <ChevronRightIcon
                  aria-hidden
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
          {events.map((e) => (
            <li key={e.id}>
              <EventCard
                variant="compact"
                timeZone={timeZone}
                href={e.href}
                highlight={isToday(e.startAt) || e.official}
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
                  rsvp: e.myRsvp === "registered" ? "going" : e.myRsvp === "waitlisted" ? "waitlisted" : null,
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** HOME-01 item 5: shown while the checklist is neither complete nor hidden. */
export async function WelcomeSection({ campId, base }: Ctx) {
  const checklist = await getWelcomeChecklist(campId);
  if (!checklist || checklist.dismissed || checklist.doneCount >= checklist.total) return null;
  return <WelcomeChecklistCard campId={campId} base={base} doneCount={checklist.doneCount} total={checklist.total} />;
}

/** Quick access (client design): icon tiles, 4 per row on mobile and more on wider screens. Bus duty uses the gold tint. */
export async function QuickLinksSection({ campId, base }: Ctx) {
  const result = await getHomeSummary(campId);
  if (!result.ok) return <RetryError title="We couldn't load your quick links. Try again." requestId={result.problem.requestId} />;
  if (!result.data.quickLinks.length) return null;
  return (
    <section aria-labelledby="quick-links-title" className="space-y-3">
      <SectionHeader id="quick-links-title" title="Quick access" href={`${base}/explore`} linkLabel="View all" />
      <ul className="grid grid-cols-4 gap-2 sm:gap-3 md:grid-cols-8">
        {result.data.quickLinks.map((l) => {
          const Icon = navIcons[l.icon];
          return (
            <li key={l.key}>
              <Link
                href={l.href}
                className="flex h-full min-h-24 flex-col items-center justify-start gap-2 rounded-card border bg-card px-1 py-3 text-center text-xs font-medium shadow-card transition-colors duration-[var(--motion-fast)] hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:text-sm"
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex size-11 items-center justify-center rounded-tile",
                    l.key === "bus" ? "bg-highlight-soft" : "bg-secondary",
                  )}
                >
                  <Icon className="size-5 text-primary" />
                </span>
                <span className="line-clamp-2 leading-tight">{l.label}</span>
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
    <section aria-labelledby="camp-map-title" className="space-y-3">
      <SectionHeader id="camp-map-title" title="Camp map" href={map ? `${base}/map` : undefined} linkLabel="Open map" />
      {map ? (
        <Link
          href={`${base}/map`}
          className="block overflow-hidden rounded-card border bg-card shadow-card transition-colors hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Image
            src={map.previewImageUrl}
            alt={`Map of ${campName}`}
            width={640}
            height={400}
            unoptimized
            className="h-auto w-full bg-muted"
          />
          <p className="border-t px-4 py-3 text-[13px] text-muted-foreground">
            Version of {formatInZone(map.versionDate, "dayMonth", timeZone)}
          </p>
        </Link>
      ) : (
        <EmptyState icon={MapIcon} title="No map yet" description="Your camp map shows here once your camp admin publishes one." />
      )}
    </section>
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
  <div className="space-y-2 rounded-card border bg-card p-4 shadow-card" role="status" aria-label={`Loading ${title}`}>
    <Skeleton className="h-5 w-32" />
    {Array.from({ length: rows }, (_, i) => (
      <Skeleton key={i} className="h-14 w-full" />
    ))}
  </div>
);
export const CardsSkeleton = ({ rows = 4, title }: { rows?: number; title: string }) => (
  <div className="space-y-3" role="status" aria-label={`Loading ${title}`}>
    <Skeleton className="h-6 w-32" />
    <div className="grid gap-2 xl:grid-cols-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full rounded-card" />
      ))}
    </div>
  </div>
);
export const GridSkeleton = () => (
  <div className="space-y-3" role="status" aria-label="Loading quick access">
    <Skeleton className="h-6 w-32" />
    <div className="grid grid-cols-4 gap-2 sm:gap-3 md:grid-cols-8">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-24 rounded-card" />
      ))}
    </div>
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
