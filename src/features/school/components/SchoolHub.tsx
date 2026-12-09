"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BellIcon, CalendarIcon, ChevronLeftIcon, ChevronRightIcon, FileTextIcon, PaletteIcon, SchoolIcon } from "lucide-react";
import { formatBytes } from "@/components/forms/file-validation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { CalendarGrid, calendarKindStyle, type CalendarItem } from "@/components/shared/data/CalendarGrid";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { Pager } from "@/components/shared/data/Pager";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { MediaViewer } from "@/components/shared/feeds/MediaViewer";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PlainSelect } from "@/features/bus/components/BusClient";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import type {
  NoticeFilter,
  SchoolActivity,
  SchoolCalendarItem,
  SchoolDocument,
  SchoolNoticeSummary,
  SchoolOverview,
} from "@/lib/api/domains/school/types";
import { formatInZone, zonedToUtc } from "@/lib/format/date";
import { FocusRefresh, openFile } from "../../common/client";
import { schoolDownloadAction } from "../actions";
import { calendarKind, fileKind, gradeOptions, gradesText, weekdayOptions, weekdaysText } from "../labels";

type Tab = "notices" | "calendar" | "activities" | "documents";
type Ctx = { campId: string; base: string; timeZone: string; today: string; canManageContent: boolean };
type List<T> = { items: T[]; total: number };

/** SCH-01: contacts card beside tabbed notices, calendar, activities and documents. */
export function SchoolHub({
  ctx,
  tab,
  overview,
  notices,
  calendar,
  activities,
  documents,
  query,
}: {
  ctx: Ctx;
  tab: Tab;
  overview: SchoolOverview;
  notices: (List<SchoolNoticeSummary> & { unreadCount: number }) | null;
  calendar: { items: SchoolCalendarItem[] } | null;
  activities: List<SchoolActivity> | null;
  documents: List<SchoolDocument> | null;
  query: { filter: NoticeFilter; page: number; month: string; filtered: boolean; pageSize: number };
}) {
  const href = (t: Tab) => `${ctx.base}/school${t === "notices" ? "" : `?tab=${t}`}`;
  const school = overview.school;
  if (!school)
    return (
      <EmptyState
        icon={SchoolIcon}
        title="Nothing published yet"
        description="The School hub shows here once your camp adds school information. Nothing has been published yet."
        action={ctx.canManageContent ? <ButtonLink href={`${ctx.base}/admin/content`}>Add school content</ButtonLink> : undefined}
      />
    );
  return (
    <div className="flex flex-col gap-4">
      <FocusRefresh />
      <OfflineBanner message="You're offline. Showing what was last loaded. Downloads are off until you reconnect." />
      <SchoolHero overview={overview} />
      <div className={mainSideGrid}>
        <div className="flex min-w-0 flex-col gap-4">
          <NavTabs
            label="School"
            scroll
            active={tab}
            tabs={[
              { id: "notices", label: "Notices", href: href("notices"), count: notices?.unreadCount || undefined },
              { id: "calendar", label: "Calendar", href: href("calendar") },
              { id: "activities", label: "Activities", href: href("activities") },
              { id: "documents", label: "Documents", href: href("documents") },
            ]}
          />
          {tab === "notices" && notices ? (
            <NoticesTab ctx={ctx} data={notices} filter={query.filter} page={query.page} pageSize={query.pageSize} />
          ) : null}
          {tab === "calendar" && calendar ? <CalendarTab ctx={ctx} items={calendar.items} month={query.month} /> : null}
          {tab === "activities" && activities ? (
            <ActivitiesTab data={activities} filtered={query.filtered} page={query.page} pageSize={query.pageSize} />
          ) : null}
          {tab === "documents" && documents ? (
            <DocumentsTab ctx={ctx} data={documents} page={query.page} pageSize={query.pageSize} />
          ) : null}
        </div>
        <aside className="hidden lg:block">
          <ContactsCard overview={overview} />
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- contacts

const range = (a: string, b: string) =>
  a === b ? formatInZone(a, "dayMonth", "UTC") : `${formatInZone(a, "dayMonth", "UTC")} to ${formatInZone(b, "dayMonth", "UTC")}`;

function ContactsCard({ overview }: { overview: SchoolOverview }) {
  const s = overview.school!;
  return (
    <section className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
      <h2 className="text-base font-semibold text-primary">Contacts</h2>
      <p className="sr-only">{s.name}</p>
      <ul className="flex flex-col divide-y text-sm">
        {s.contacts.map((c) => (
          <li key={c.label} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <InitialsAvatar name={c.name ?? c.label} size={40} />
            <div className="min-w-0">
              <p className="font-semibold">{c.label}</p>
              {c.name ? <p className="text-muted-foreground">{c.name}</p> : null}
              {c.email ? (
                <a href={`mailto:${c.email}`} className="text-primary underline-offset-4 hover:underline">
                  {c.email}
                </a>
              ) : null}
              {c.phone ? (
                <a href={`tel:${c.phone}`} className="block text-primary underline-offset-4 hover:underline">
                  {c.phone}
                </a>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Purple hero: school name, about, current term and next holiday. Phones get contacts in a drawer. */
function SchoolHero({ overview }: { overview: SchoolOverview }) {
  const s = overview.school!;
  const t = overview.currentTerm;
  const h = overview.nextHoliday;
  return (
    <section className="flex flex-col gap-4 rounded-card bg-primary p-5 text-primary-foreground shadow-card sm:p-6 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-card bg-primary-foreground/15">
          <SchoolIcon aria-hidden className="size-7" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">{s.name}</h2>
          {s.about ? <p className="line-clamp-2 text-sm text-primary-foreground/80">{s.about}</p> : null}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:w-[460px]">
        <div className="rounded-card bg-primary-foreground/10 px-4 py-3">
          <p className="text-xs font-medium tracking-wider text-primary-foreground/75 uppercase">Current term</p>
          <p className="font-semibold">{t ? t.name : "Between terms"}</p>
          {t ? <p className="text-sm text-primary-foreground/80">Ends {formatInZone(t.endDate, "dayMonth", "UTC")}</p> : null}
        </div>
        <div className="rounded-card bg-highlight px-4 py-3 text-foreground">
          <p className="text-xs font-medium tracking-wider uppercase opacity-75">Next holiday</p>
          <p className="font-semibold">{h ? h.name : "None scheduled"}</p>
          {h ? <p className="text-sm opacity-80">{range(h.startDate, h.endDate)}</p> : null}
        </div>
      </div>
      <Drawer>
        <DrawerTrigger render={<Button variant="secondary" className="min-h-11 lg:hidden" />}>View contacts</DrawerTrigger>
        <DrawerContent className="rounded-t-overlay">
          <DrawerHeader className="text-left">
            <DrawerTitle>School contacts</DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-6">
            <ContactsCard overview={overview} />
          </div>
        </DrawerContent>
      </Drawer>
    </section>
  );
}

// ---------------------------------------------------------------- notices

function NoticesTab({
  ctx,
  data,
  filter,
  page,
  pageSize,
}: {
  ctx: Ctx;
  data: List<SchoolNoticeSummary>;
  filter: NoticeFilter;
  page: number;
  pageSize: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const setFilter = (f: string) => router.push(hrefWith(pathname, params, { filter: f === "all" ? null : f, page: null }));
  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup value={[filter]} onValueChange={(v) => v[0] && setFilter(v[0] as string)} aria-label="Show notices" className="w-max">
        <ToggleGroupItem value="all" className="min-h-11 px-4">
          All
        </ToggleGroupItem>
        <ToggleGroupItem value="unread" className="min-h-11 px-4">
          Unread
        </ToggleGroupItem>
        <ToggleGroupItem value="urgent" className="min-h-11 px-4">
          Urgent
        </ToggleGroupItem>
      </ToggleGroup>
      {data.items.length === 0 ? (
        filter === "unread" ? (
          <EmptyState
            icon={BellIcon}
            title="You're all caught up"
            description="You're all caught up. You've read every school notice."
            action={
              <Button variant="outline" onClick={() => setFilter("all")}>
                Show all
              </Button>
            }
          />
        ) : filter === "urgent" ? (
          <EmptyState
            icon={BellIcon}
            title="No urgent notices"
            description="There are no urgent school notices right now."
            action={
              <Button variant="outline" onClick={() => setFilter("all")}>
                Show all
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={BellIcon}
            title="No notices yet"
            description="School notices show here. There are no notices for you right now."
          />
        )
      ) : (
        <ItemGroup className="gap-2">
          {data.items.map((n) => (
            <Item
              key={n.id}
              variant="outline"
              className={`bg-card shadow-card ${n.urgent ? "border-s-4 border-s-destructive" : !n.read ? "border-s-4 border-s-primary" : ""}`}
              render={<Link href={`${ctx.base}/school/notices/${n.id}`} />}
            >
              <ItemMedia>
                <span
                  className={`flex size-10 items-center justify-center rounded-full ${n.urgent ? "bg-destructive-soft text-destructive" : "bg-accent text-accent-foreground"}`}
                >
                  <BellIcon aria-hidden className="size-5" />
                </span>
              </ItemMedia>
              <ItemContent className="min-w-0 gap-1">
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  {!n.read ? <span aria-hidden className="size-2 rounded-full bg-primary" /> : null}
                  <span className={n.read ? "font-normal" : undefined}>{n.title}</span>
                  {!n.read ? <span className="sr-only">Unread.</span> : null}
                  {n.urgent ? <Badge variant="destructive">Urgent</Badge> : null}
                  {n.official ? (
                    <Badge variant="outline" className="border-brand text-brand">
                      Official
                    </Badge>
                  ) : null}
                </ItemTitle>
                <ItemDescription>{n.excerpt}</ItemDescription>
                <p className="text-[13px] text-muted-foreground">
                  {n.audienceLabel} · <DateText value={n.publishedAt} format="date" timeZone={ctx.timeZone} />
                  {n.updatedAt ? " · Updated" : ""}
                  {n.attachmentCount ? ` · ${n.attachmentCount} ${n.attachmentCount === 1 ? "attachment" : "attachments"}` : ""}
                </p>
              </ItemContent>
              <ItemActions>
                <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
      <Pager page={page} pageSize={pageSize} total={data.total} />
    </div>
  );
}

// ---------------------------------------------------------------- calendar

const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`));
const shiftMonth = (month: string, n: number) => {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

function CalendarTab({ ctx, items, month }: { ctx: Ctx; items: SchoolCalendarItem[]; month: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedId = params.get("item");
  const selected = items.find((i) => i.id === selectedId);
  const link = (changes: Record<string, string | null>) => hrefWith(pathname, params, changes);
  const toCal = (i: SchoolCalendarItem): CalendarItem => ({
    id: i.id,
    title: i.title,
    start: i.startsAt ?? zonedToUtc(i.startDate, "00:00", ctx.timeZone),
    end: i.endsAt ?? zonedToUtc(i.endDate, "23:59", ctx.timeZone),
    kind: calendarKind[i.kind].kind,
    href: link({ item: i.id }),
  });
  const cal = items.map(toCal);
  const anchor = `${month}-01`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <ButtonLink href={link({ month: shiftMonth(month, -1), item: null })} variant="outline" size="icon" aria-label="Previous month">
            <ChevronLeftIcon aria-hidden />
          </ButtonLink>
          <h2 className="min-w-36 text-center font-semibold">{monthLabel(month)}</h2>
          <ButtonLink href={link({ month: shiftMonth(month, 1), item: null })} variant="outline" size="icon" aria-label="Next month">
            <ChevronRightIcon aria-hidden />
          </ButtonLink>
        </div>
        <ul className="flex flex-wrap gap-3 text-[13px]" aria-label="Legend">
          {Object.values(calendarKind).map((k) => (
            <li key={k.label} className="flex items-center gap-1.5">
              <span aria-hidden className={`relative h-3 w-1 rounded-full ${calendarKindStyle[k.kind].stripe.replace("before:", "")}`} />
              {k.label}
            </li>
          ))}
        </ul>
      </div>
      {cal.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="No school dates this month"
          description="No school dates this month. Check the next month."
          action={
            <ButtonLink href={link({ month: shiftMonth(month, 1) })} variant="outline">
              Next month
            </ButtonLink>
          }
        />
      ) : (
        <>
          <div className="hidden lg:block">
            <CalendarGrid
              view="month"
              items={cal}
              anchorDate={anchor}
              timeZone={ctx.timeZone}
              today={ctx.today}
              weekStartsOn={1}
              dayHref={() => link({})}
            />
          </div>
          <div className="lg:hidden">
            <CalendarGrid view="agenda" items={cal} anchorDate={anchor} timeZone={ctx.timeZone} today={ctx.today} />
          </div>
        </>
      )}
      <ResponsiveDialog
        open={Boolean(selected)}
        onOpenChange={(o) => !o && router.push(link({ item: null }), { scroll: false })}
        title={selected?.title ?? ""}
        description={selected ? calendarKind[selected.kind].label : undefined}
      >
        {selected ? (
          <MetaList
            className="pb-4"
            items={[
              {
                label: "Date",
                value:
                  selected.startDate === selected.endDate
                    ? formatInZone(selected.startDate, "dateLong", "UTC")
                    : `${formatInZone(selected.startDate, "date", "UTC")} to ${formatInZone(selected.endDate, "date", "UTC")}`,
              },
              {
                label: "Time",
                value:
                  selected.allDay || !selected.startsAt || !selected.endsAt
                    ? "All day"
                    : `${formatInZone(selected.startsAt, "time", ctx.timeZone)} to ${formatInZone(selected.endsAt, "time", ctx.timeZone)}`,
              },
              ...(selected.location ? [{ label: "Where", value: selected.location }] : []),
              ...(selected.description ? [{ label: "Details", value: selected.description }] : []),
            ]}
          />
        ) : null}
      </ResponsiveDialog>
    </div>
  );
}

// ---------------------------------------------------------------- activities

function ActivitiesTab({
  data,
  filtered,
  page,
  pageSize,
}: {
  data: List<SchoolActivity>;
  filtered: boolean;
  page: number;
  pageSize: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const open = data.items.find((a) => a.id === params.get("activity")) ?? null;
  return (
    <div className="flex flex-col gap-3">
      <DirectorySearch placeholder="Search activities" label="Search activities">
        <FilterSheet keys={["grade", "weekday"]} title="Filter activities">
          {(d, set) => (
            <>
              <PlainSelect
                id="sa-grade"
                label="Grade"
                value={d.grade ?? ""}
                onChange={(v) => set("grade", v)}
                options={gradeOptions}
                placeholder="Any grade"
              />
              <div className="grid gap-1.5">
                <span className="text-sm font-medium" id="sa-weekday">
                  Day
                </span>
                <ToggleGroup
                  aria-labelledby="sa-weekday"
                  value={d.weekday ? [d.weekday] : []}
                  onValueChange={(v) => set("weekday", (v[0] as string) ?? "")}
                  className="flex-wrap"
                >
                  {weekdayOptions.slice(0, 5).map((o) => (
                    <ToggleGroupItem key={o.value} value={o.value} className="min-h-11 px-3">
                      {o.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </>
          )}
        </FilterSheet>
      </DirectorySearch>
      {data.items.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={PaletteIcon}
            title="No matches"
            description="No activities match these filters."
            action={
              <ButtonLink href={hrefWith(pathname, params, { q: null, grade: null, weekday: null, page: null })} variant="outline">
                Clear filters
              </ButtonLink>
            }
          />
        ) : (
          <EmptyState
            icon={PaletteIcon}
            title="No activities yet"
            description="Activities show here. The school hasn't published any yet."
          />
        )
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {data.items.map((a) => (
            <li key={a.id}>
              <Link
                href={hrefWith(pathname, params, { activity: a.id })}
                scroll={false}
                className="flex h-full flex-col gap-3 rounded-card border bg-card p-4 shadow-card transition-colors hover:border-primary/40"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <PaletteIcon aria-hidden className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{a.name}</p>
                    <p className="text-sm text-muted-foreground">{a.provider}</p>
                  </div>
                </div>
                <div className="mt-auto flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{gradesText(a.grades)}</Badge>
                  <Badge variant="outline" className="tabular-nums">
                    {weekdaysText(a.weekdays)}, {a.startTime} to {a.endTime}
                  </Badge>
                  {a.location ? <Badge variant="outline">{a.location}</Badge> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} pageSize={pageSize} total={data.total} />
      <ResponsiveDialog
        open={Boolean(open)}
        onOpenChange={(o) => !o && router.push(hrefWith(pathname, params, { activity: null }), { scroll: false })}
        title={open?.name ?? ""}
        description={open?.provider}
      >
        {open ? (
          <div className="flex flex-col gap-3 pb-4 text-sm">
            <p>{open.description}</p>
            <MetaList
              items={[
                { label: "Grades", value: gradesText(open.grades) },
                { label: "When", value: `${weekdaysText(open.weekdays)}, ${open.startTime} to ${open.endTime}` },
                ...(open.location ? [{ label: "Where", value: open.location }] : []),
                ...(open.termName ? [{ label: "Term", value: open.termName }] : []),
                ...(open.contact
                  ? [
                      {
                        label: "Contact",
                        value: (
                          <span>
                            {open.contact.name}
                            {open.contact.email ? (
                              <>
                                {" · "}
                                <a href={`mailto:${open.contact.email}`} className="text-primary underline-offset-4 hover:underline">
                                  {open.contact.email}
                                </a>
                              </>
                            ) : null}
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        ) : null}
      </ResponsiveDialog>
    </div>
  );
}

// ---------------------------------------------------------------- documents

function DocumentsTab({ ctx, data, page, pageSize }: { ctx: Ctx; data: List<SchoolDocument>; page: number; pageSize: number }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [image, setImage] = useState<{ src: string; name: string } | null>(null);
  const download = async (d: SchoolDocument) => {
    setBusy(d.id);
    try {
      const r = await schoolDownloadAction({ campId: ctx.campId, documentId: d.id });
      if (!r.ok) throw new Error();
      if (d.contentType.startsWith("image/")) setImage({ src: r.data.url, name: d.name });
      else openFile(r.data.url);
    } catch {
      toast.add({ title: `We couldn't download ${d.name}. Try again.`, type: "error" });
    } finally {
      setBusy(null);
    }
  };
  if (!data.items.length)
    return (
      <EmptyState icon={FileTextIcon} title="No documents yet" description="School documents show here. None have been published yet." />
    );
  return (
    <div className="flex flex-col gap-3">
      <ItemGroup className="gap-2">
        {data.items.map((d) => (
          <Item key={d.id} variant="outline" className="bg-card shadow-card">
            <ItemMedia>
              <span className="flex size-10 items-center justify-center rounded-control bg-accent text-accent-foreground">
                <FileTextIcon aria-hidden className="size-5" />
              </span>
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="break-all">{d.name}</ItemTitle>
              <ItemDescription className="tabular-nums">
                {fileKind(d.contentType)} · {formatBytes(d.size)} · Updated{" "}
                <DateText value={d.updatedAt} format="date" timeZone={ctx.timeZone} />
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <OnlineOnly reason="Connect to download documents.">
                <Button variant="outline" size="sm" onClick={() => download(d)} disabled={busy === d.id}>
                  {busy === d.id ? "Opening…" : "Download"}
                </Button>
              </OnlineOnly>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      <Pager page={page} pageSize={pageSize} total={data.total} />
      <MediaViewer
        items={image ? [{ id: "doc", kind: "image", src: image.src, alt: image.name }] : []}
        open={Boolean(image)}
        onOpenChange={(o) => !o && setImage(null)}
        index={0}
        onIndexChange={() => {}}
        downloadable
      />
    </div>
  );
}
