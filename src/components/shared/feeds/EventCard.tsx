import { MapPinIcon, MegaphoneIcon, UsersIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { ButtonLink } from "../ButtonLink";
import { StatusBadge } from "../display/StatusBadge";
import type { FeedEvent } from "./types";

export type EventCardProps = { event: FeedEvent; timeZone: string; href: string; variant?: "compact" | "full" };

function datePart(value: string, timeZone: string, part: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-GB", { ...part, timeZone }).format(new Date(value));
}

export function EventCard({ event, timeZone, href, variant = "full" }: EventCardProps) {
  const full = variant === "full";
  const time = `${formatInZone(event.startsAt, "time", timeZone)} to ${formatInZone(event.endsAt, "time", timeZone)}`;
  return (
    <article
      aria-labelledby={`event-${event.id}`}
      className={cn("flex gap-4 rounded-card border border-border bg-card", full ? "p-4" : "items-center p-3")}
    >
      <time
        dateTime={event.startsAt}
        className="flex size-14 shrink-0 flex-col items-center justify-center rounded-control bg-info-soft text-info"
      >
        <span className="tabular text-xl leading-none font-semibold">{datePart(event.startsAt, timeZone, { day: "numeric" })}</span>
        <span className="text-xs font-medium uppercase">{datePart(event.startsAt, timeZone, { month: "short" })}</span>
      </time>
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
