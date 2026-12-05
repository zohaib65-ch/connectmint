"use client";

import { DatePicker } from "@/components/forms/fields-advanced";
import { CalendarDaysIcon, ListIcon, PlusIcon, SearchIcon, SlidersHorizontalIcon, CalendarPlusIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { CalendarGrid, type CalendarItem } from "@/components/shared/data/CalendarGrid";
import { addDays } from "@/components/shared/data/calendar-utils";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useIsMobile } from "@/hooks/use-mobile";
import type { EventStatus, EventSummary } from "@/lib/api/domains/events/types";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { eventStatusBadge, placesText, registrationBadge } from "../labels";
import { EventsOffline } from "./common";
import { MetaLine } from "@/components/shared/display/MetaLine";

export type BrowserProps = {
  base: string;
  timeZone: string;
  today: string;
  tab: "upcoming" | "mine" | "managing";
  view: "list" | "calendar";
  calView: "month" | "week";
  anchor: string;
  items: EventSummary[];
  hasMore: boolean;
  canCreate: boolean;
  showManaging: boolean;
  committees: { id: string; name: string }[];
  filtered: boolean;
};

const FILTER_KEYS = ["committeeId", "from", "to", "status", "open"];
const STATUSES: EventStatus[] = ["draft", "committee_review", "parallel_review", "in_revision", "approved", "published", "completed", "financial_closeout", "archived", "cancelled"];

function useUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const push = (changes: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const href = `${pathname}?${next.toString()}`;
    if (replace) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  };
  return { params, push };
}

export function EventsBrowser(p: BrowserProps) {
  const { params, push } = useUrl();
  const mobile = useIsMobile();
  const [q, setQ] = useState(params.get("q") ?? "");
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => push({ q: q.trim() || null, more: null }, true), 300);
    return () => clearTimeout(t);
    // push changes identity each render; the debounce only follows the text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="space-y-4">
      <EventsOffline message="You're offline. Showing events from your last visit." />
      <Tabs value={p.tab} onValueChange={(v) => push({ tab: v === "upcoming" ? null : String(v), more: null, status: null })}>
        <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <TabsList>
            <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
            <TabsTrigger value="mine">My events</TabsTrigger>
            {p.showManaging ? <TabsTrigger value="managing">Managing</TabsTrigger> : null}
          </TabsList>
        </div>
      </Tabs>
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="min-w-0 flex-1 basis-60">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput type="search" aria-label="Search events" placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} />
        </InputGroup>
        <ToggleGroup
          value={[p.view]}
          onValueChange={(v: string[]) => v[0] && push({ view: v[0] === "list" ? null : v[0] })}
          variant="outline"
          aria-label="View"
        >
          <ToggleGroupItem value="list" aria-label="List" className="min-h-11">
            <ListIcon aria-hidden />
            <span className="hidden sm:inline">List</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="calendar" aria-label="Calendar" className="min-h-11">
            <CalendarDaysIcon aria-hidden />
            <span className="hidden sm:inline">Calendar</span>
          </ToggleGroupItem>
        </ToggleGroup>
        <EventFilters committees={p.committees} managing={p.tab === "managing"} compact={mobile} />
      </div>

      {p.view === "calendar" ? (
        <CalendarSection {...p} mobile={mobile} />
      ) : p.items.length === 0 ? (
        <ListEmpty {...p} />
      ) : (
        <EventList {...p} onMore={() => push({ more: String(Number(params.get("more") ?? 1) + 1) })} />
      )}
    </div>
  );
}

export function NewEventButton({ base }: { base: string }) {
  return (
    <OnlineOnly reason="Connect to create an event.">
      <NewEventLink base={base} />
    </OnlineOnly>
  );
}

function NewEventLink({ base, disabled }: { base: string; disabled?: boolean }) {
  if (disabled)
    return (
      <Button disabled>
        <PlusIcon aria-hidden />
        New event
      </Button>
    );
  return (
    <ButtonLink href={`${base}/events/new`}>
      <PlusIcon aria-hidden />
      New event
    </ButtonLink>
  );
}

function ListEmpty(p: BrowserProps) {
  const { push } = useUrl();
  if (p.filtered)
    return (
      <EmptyState
        icon={SearchXIcon}
        title="No events match these filters"
        description="Change or clear the filters to see more."
        action={
          <Button variant="outline" onClick={() => push(Object.fromEntries([...FILTER_KEYS, "q"].map((k) => [k, null])))}>
            Clear filters
          </Button>
        }
      />
    );
  if (p.tab === "mine")
    return (
      <EmptyState
        icon={CalendarDaysIcon}
        title="Events you register for show here"
        description="You haven't registered for any upcoming event."
        action={<ButtonLink variant="outline" href={`${p.base}/events`}>Browse upcoming events</ButtonLink>}
      />
    );
  if (p.tab === "managing")
    return (
      <EmptyState
        icon={CalendarPlusIcon}
        title="Events you plan or review show here"
        description="You have nothing in progress."
        action={p.canCreate ? <NewEventButton base={p.base} /> : undefined}
      />
    );
  return (
    <EmptyState
      icon={CalendarDaysIcon}
      title="Upcoming events show here"
      description="Nothing is scheduled yet for your camp. Check back soon or look at the calendar."
      action={<ButtonLink variant="outline" href={`${p.base}/calendar`}>Open calendar</ButtonLink>}
    />
  );
}

function EventList(p: BrowserProps & { onMore: () => void }) {
  const groups = new Map<string, EventSummary[]>();
  for (const e of p.items) {
    const day = localDateInZone(e.startsAt, p.timeZone);
    groups.set(day, [...(groups.get(day) ?? []), e]);
  }
  return (
    <div className="w-full space-y-6">
      {[...groups.entries()].map(([day, items]) => (
        <section key={day} aria-labelledby={`d-${day}`} className="space-y-2">
          <h2 id={`d-${day}`} className="text-base">
            <DateText value={day} format="dateLong" timeZone={p.timeZone} />
          </h2>
          <ul className="divide-y rounded-card border bg-card shadow-card">
            {items.map((e) => (
              <li key={e.id}>
                <EventListItem event={e} base={p.base} timeZone={p.timeZone} managing={p.tab === "managing"} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {p.hasMore ? (
        <Button variant="outline" onClick={p.onMore}>
          Load more
        </Button>
      ) : null}
    </div>
  );
}

export function EventListItem({ event: e, base, timeZone, managing }: { event: EventSummary; base: string; timeZone: string; managing: boolean }) {
  const places = placesText(e.capacity, e.placesLeft);
  const reg = e.viewerRegistration;
  const badge = managing || e.status === "cancelled" ? eventStatusBadge[e.status] : reg ? registrationBadge[reg.status] : null;
  return (
    <Link
      href={`${base}/events/${e.id}`}
      className="flex min-h-11 gap-3 p-3 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div aria-hidden className="flex size-12 shrink-0 flex-col items-center justify-center rounded-control border bg-background text-center leading-tight">
        <span className="text-[11px] font-medium uppercase text-muted-foreground">{formatInZone(e.startsAt, "weekday", timeZone).slice(0, 3)}</span>
        <span className="text-lg font-semibold tabular">{formatInZone(e.startsAt, "dayMonth", timeZone).split(" ")[0]}</span>
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="truncate font-medium">{e.title}</p>
        <p className="text-sm text-muted-foreground">
          <MetaLine>
            <DateText value={e.startsAt} end={e.endsAt} format="timeRange" timeZone={timeZone} />
            {e.venue.name ? e.venue.name : null}
          </MetaLine>
        </p>
        <p className="text-sm text-muted-foreground">
          <MetaLine>
            {e.hostedBy.name}
            {places ? <span className="tabular">{places}</span> : null}
          </MetaLine>
        </p>
      </div>
      {badge ? (
        <StatusBadge
          className="self-start"
          size="sm"
          status={badge.status}
          label={reg?.status === "waitlisted" && !managing && reg.waitlistPosition ? `Waitlisted, position ${reg.waitlistPosition}` : badge.label}
        />
      ) : null}
    </Link>
  );
}

function CalendarSection(p: BrowserProps & { mobile: boolean }) {
  const { push } = useUrl();
  const view = p.mobile ? "agenda" : p.calView;
  const items: CalendarItem[] = p.items.map((e) => ({ id: e.id, title: e.title, start: e.startsAt, end: e.endsAt, kind: "event", href: `${p.base}/events/${e.id}` }));
  const step = view === "month" ? 30 : 7;
  const label = formatInZone(p.anchor, view === "month" ? "dateLong" : "date", "UTC");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => push({ anchor: addDays(p.anchor, -step) })}>
          Previous
        </Button>
        <Button variant="ghost" onClick={() => push({ anchor: null })}>
          Today
        </Button>
        <Button variant="outline" onClick={() => push({ anchor: addDays(p.anchor, step) })}>
          Next
        </Button>
        <span className="text-sm text-muted-foreground">{label}</span>
        {!p.mobile ? (
          <ToggleGroup className="ml-auto" value={[p.calView]} onValueChange={(v: string[]) => v[0] && push({ cal: v[0] === "month" ? null : v[0] })} variant="outline" aria-label="Calendar view">
            <ToggleGroupItem value="month">Month</ToggleGroupItem>
            <ToggleGroupItem value="week">Week</ToggleGroupItem>
          </ToggleGroup>
        ) : null}
      </div>
      {items.length === 0 && p.filtered ? <ListEmpty {...p} /> : null}
      <CalendarGrid view={view} items={items} anchorDate={p.anchor} timeZone={p.timeZone} today={p.today} weekStartsOn={1} dayHref={(d) => `${p.base}/events?view=calendar&cal=week&anchor=${d}`} />
    </div>
  );
}

function EventFilters({ committees, managing, compact }: { committees: { id: string; name: string }[]; managing: boolean; compact: boolean }) {
  const { params, push } = useUrl();
  const [open, setOpen] = useState(false);
  const current = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""]));
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const active = FILTER_KEYS.filter((k) => params.get(k) && (k !== "status" || managing)).length;
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const apply = (values: Record<string, string>) => {
    if (values.from && values.to && values.to < values.from) {
      setError("End date must be on or after the start date.");
      return;
    }
    push({ ...Object.fromEntries(FILTER_KEYS.map((k) => [k, values[k] || null])), more: null });
    setOpen(false);
  };
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(current);
          setError(null);
        }
        setOpen(next);
      }}
    >
      <Button variant="outline" className="min-h-11" onClick={() => setOpen(true)} aria-label={compact ? `Filters${active ? `, ${active} active` : ""}` : undefined}>
        <SlidersHorizontalIcon aria-hidden />
        {compact ? null : "Filters"}
        {active ? <Badge className="ml-1 h-5 rounded-control px-1.5 tabular">{active}</Badge> : null}
      </Button>
      <SheetContent side={compact ? "bottom" : "right"} className={compact ? "rounded-t-overlay" : ""}>
        <SheetHeader>
          <SheetTitle className="font-heading">Filters</SheetTitle>
          <SheetDescription>Narrow the events list.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4">
          <Field>
            <FieldLabel htmlFor="f-host">Hosted by</FieldLabel>
            <Select value={draft.committeeId || "any"} onValueChange={(v) => set("committeeId", v === "any" ? "" : String(v))}>
              <SelectTrigger id="f-host" className="w-full">
                <SelectValue>{(v: string) => (v === "any" ? "Any committee" : (committees.find((c) => c.id === v)?.name ?? v))}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any committee</SelectItem>
                {committees.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Dates</legend>
            <div className="grid grid-cols-2 gap-2">
              <Field>
                <FieldLabel htmlFor="f-from">From</FieldLabel>
                <DatePicker id="f-from" value={draft.from} onChange={(v) => set("from", v)} clearable />
              </Field>
              <Field data-invalid={Boolean(error)}>
                <FieldLabel htmlFor="f-to">To</FieldLabel>
                <DatePicker id="f-to" value={draft.to} invalid={Boolean(error)} onChange={(v) => set("to", v)} clearable />
              </Field>
            </div>
            {error ? <FieldError>{error}</FieldError> : null}
          </fieldset>
          {managing ? (
            <Field>
              <FieldLabel htmlFor="f-status">Status</FieldLabel>
              <Select value={draft.status || "any"} onValueChange={(v) => set("status", v === "any" ? "" : String(v))}>
                <SelectTrigger id="f-status" className="w-full">
                  <SelectValue>{(v: string) => (v === "any" ? "Any status" : eventStatusBadge[v as EventStatus]?.label)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any status</SelectItem>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {eventStatusBadge[s].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <Field orientation="horizontal">
            <Switch id="f-open" checked={draft.open === "1"} onCheckedChange={(v) => set("open", v ? "1" : "")} aria-labelledby="f-open-label" />
            <FieldContent>
              <FieldLabel id="f-open-label" htmlFor="f-open">
                Registration open
              </FieldLabel>
            </FieldContent>
          </Field>
        </div>
        <SheetFooter className="flex-row gap-2">
          <Button variant="ghost" onClick={() => apply({})}>
            Clear filters
          </Button>
          <Button className="flex-1" onClick={() => apply(draft)}>
            Show results
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
