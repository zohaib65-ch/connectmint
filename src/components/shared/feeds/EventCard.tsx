import Link from "next/link";
import { ChevronRightIcon, MapPinIcon, MegaphoneIcon, UsersIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { ButtonLink } from "../ButtonLink";
import { StatusBadge } from "../display/StatusBadge";
import { DateBlock } from "./DateBlock";
import type { FeedEvent } from "./types";

export type EventCardProps = {
  event: FeedEvent;
  timeZone: string;
  href: string;
  variant?: "compact" | "full";
  /** Today or a highlighted event: the date block uses the gold tint. */
  highlight?: boolean;
};

/**
 * Compact (client "Coming up" card): the whole card is one link with a date block, the title, day, time and place
 * on one line, a status badge and a chevron. Full: the same date block with venue, places and a View event button.
 */
export function EventCard({ event, timeZone, href, variant = "full", highlight }: EventCardProps) {
  const full = variant === "full";
  if (!full) return <CompactEventCard event={event} timeZone={timeZone} href={href} highlight={highlight} />;
  const time = `${formatInZone(event.startsAt, "time", timeZone)} to ${formatInZone(event.endsAt, "time", timeZone)}`;
  return (
    <article
      aria-labelledby={`event-${event.id}`}
      className={cn("flex gap-4 rounded-card border border-border bg-card shadow-card", full ? "p-4" : "items-center p-3")}
    >
      <DateBlock value={event.startsAt} timeZone={timeZone} highlight={highlight} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {event.official ? (
            <Badge variant="secondary" className="gap-1 rounded-control bg-info-soft text-info">
              <MegaphoneIcon aria-hidden className="size-3" />
              Official
            </Badge>
          ) : null}
          {full ? <StatusBadge status={event.status} size="sm" /> : null}
          {event.rsvp === "going" ? <StatusBadge status="registered" label="You're going" size="sm" /> : null}
          {event.rsvp === "waitlisted" ? <StatusBadge status="waitlisted" label="You're on the waitlist" size="sm" /> : null}
        </div>
        <h3 id={`event-${event.id}`} className="truncate font-heading text-base font-semibold">
          {event.title}
        </h3>
        <p className="tabular text-[13px] text-muted-foreground">
          {formatInZone(event.startsAt, "date", timeZone)}, {time}
        </p>
        <p className="flex items-center gap-1 text-[13px] text-muted-foreground">
          <MapPinIcon aria-hidden className="size-3.5" />
          {event.venue}
        </p>
        {full ? (
          <p className="flex items-center gap-1 text-[13px] text-muted-foreground">
            <UsersIcon aria-hidden className="size-3.5" />
            <span className="tabular">{event.capacity ? `${event.going} going of ${event.capacity} places` : `${event.going} going`}</span>
          </p>
        ) : null}
        {full ? (
          <ButtonLink href={href} variant="outline" className="mt-1 h-11 self-start">
            View event
          </ButtonLink>
        ) : null}
      </div>
      {full ? null : (
        <ButtonLink href={href} variant="ghost" className="h-11 shrink-0" aria-label={`View event: ${event.title}`}>
          View event
        </ButtonLink>
      )}
    </article>
  );
}

function CompactEventCard({ event, timeZone, href, highlight }: Omit<EventCardProps, "variant">) {
  const status =
    event.rsvp === "going" ? (
      <StatusBadge status="registered" label="Going" size="sm" />
    ) : event.rsvp === "waitlisted" ? (
      <StatusBadge status="waitlisted" label="Waitlist" size="sm" />
    ) : event.official ? (
      <Badge variant="secondary" className="h-5 gap-1 rounded-control bg-info-soft px-1.5 text-xs text-info">
        <MegaphoneIcon aria-hidden className="size-3" />
        Official
      </Badge>
    ) : null;
  return (
    <article aria-labelledby={`event-${event.id}`}>
      <Link
        href={href}
        className="group flex items-center gap-3 rounded-card border border-border bg-card p-3 shadow-card transition-colors duration-[var(--motion-fast)] hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <DateBlock value={event.startsAt} timeZone={timeZone} highlight={highlight} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span id={`event-${event.id}`} className="truncate font-heading text-base font-semibold">
            {event.title}
          </span>
          <span className="truncate tabular text-[13px] text-muted-foreground">
            {formatInZone(event.startsAt, "weekday", timeZone).slice(0, 3)} · {formatInZone(event.startsAt, "time", timeZone)}
            {event.venue ? ` · ${event.venue}` : ""}
          </span>
          {status ? <span className="flex">{status}</span> : null}
        </span>
        <ChevronRightIcon aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    </article>
  );
}
