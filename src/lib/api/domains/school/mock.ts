import "server-only";
import { activitySeeds, noticeSeeds, schoolDocumentSeeds, schoolEvents, schoolHolidays, schoolProfiles, schoolTerms, type NoticeSeed } from "@/demo-data/school";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { hasRole } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { adminSchoolActivities, adminSchoolCalendar, adminSchoolDocuments, adminSchoolNotices } from "../admin/shared-content";
import { store } from "../../mock/store";
import type { SchoolApi } from "./contract";
import type { SchoolCalendarItem, SchoolNotice, SchoolNoticeSummary } from "./types";

// Read receipts per person; `expired` remembers attachments whose first signed link was already stale.
/** Seed notices plus notices published from admin (ADM-08, D-078). */
const notices = (): NoticeSeed[] => [...noticeSeeds, ...adminSchoolNotices()];
const documents = (campId: string) => [...schoolDocumentSeeds.filter((x) => x.campId === campId), ...adminSchoolDocuments(campId)];

const db = defineDomainStore("school", () => ({ read: new Map<string, Set<string>>(), expiredServed: new Set<string>() }));

function viewer(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  if (!(featuresForPlan(camp.plan) as readonly string[]).includes("school"))
    throw problem(423, "plan_locked", "Plus feature", "The School hub is part of the Plus plan.", { feature: "school" } as never);
  const m = person.memberships.find((x) => x.campId === campId)!;
  const resident = m.roles.includes("resident");
  if (!resident && !hasRole(access, "camp_admin") && !hasRole(access, "coordinator")) throw forbidden("The School hub is for camp residents. Ask your camp admin if you need access.");
  const household = m.householdId ? store().households.find((h) => h.id === m.householdId) : undefined;
  const guardian = m.roles.includes("guardian");
  const grades = guardian ? new Set((household?.children ?? []).map((c) => c.grade)) : new Set<string>();
  return { person, camp, tz: camp.timeZone, today: localDateInZone(new Date(), camp.timeZone), guardian, grades };
}
type Viewer = ReturnType<typeof viewer>;

/** Audience filter on the server: drafts and withdrawn notices never leave it. */
const visible = (n: NoticeSeed, v: Viewer) =>
  n.campId === v.camp.id &&
  n.state === "published" &&
  (n.audience.kind === "all" || (n.audience.kind === "guardians" && v.guardian) || (n.audience.kind === "grade" && v.grades.has(n.audience.grade)));

const audienceLabel = (n: NoticeSeed) => (n.audience.kind === "all" ? "All families" : n.audience.kind === "guardians" ? "Parents and guardians" : `${n.audience.grade} families`);
/** 09:00 camp time on that day; a negative `hoursAgo` on day 0 means "that many hours before now". */
const at = (v: Viewer, day: number, hoursAgo?: number) =>
  day === 0 && hoursAgo !== undefined ? new Date(Date.now() + hoursAgo * 3_600_000).toISOString() : zonedToUtc(addDaysToLocalDate(v.today, day), "09:00", v.tz);
const readSet = (personId: string) => {
  const r = db().read;
  if (!r.has(personId)) r.set(personId, new Set(["sn_library"]));
  return r.get(personId)!;
};
const strip = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

function summary(n: NoticeSeed, v: Viewer): SchoolNoticeSummary {
  const text = strip(n.body);
  return {
    id: n.id,
    title: n.title,
    excerpt: text.length > 140 ? `${text.slice(0, 137)}…` : text,
    urgent: Boolean(n.urgent),
    official: Boolean(n.official),
    audienceLabel: audienceLabel(n),
    publishedAt: at(v, n.publishedDay, n.publishedHour),
    updatedAt: n.updatedDay !== undefined ? at(v, n.updatedDay) : undefined,
    read: readSet(v.person.id).has(n.id),
    attachmentCount: n.attachments?.length ?? 0,
  };
}

const unread = (v: Viewer) => notices().filter((n) => visible(n, v) && !readSet(v.person.id).has(n.id)).length;

export const schoolMock: SchoolApi = {
  async school(session, campId) {
    await delay();
    const v = viewer(session, campId);
    const profile = schoolProfiles[campId] ?? null;
    if (!profile) return { school: null };
    const d = (n: number) => addDaysToLocalDate(v.today, n);
    const term = schoolTerms.find((t) => t.campId === campId && t.startDay <= 0 && t.endDay >= 0);
    const holiday = schoolHolidays.filter((h) => h.campId === campId && h.dayOffset >= 0).sort((a, b) => a.dayOffset - b.dayOffset)[0];
    return {
      school: profile,
      currentTerm: term ? { name: term.name, startDate: d(term.startDay), endDate: d(term.endDay) } : undefined,
      nextHoliday: holiday ? { name: holiday.name, startDate: d(holiday.dayOffset), endDate: d(holiday.dayOffset) } : undefined,
    };
  },

  async schoolNotices(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const read = readSet(v.person.id);
    const all = notices()
      .filter((n) => visible(n, v))
      .filter((n) => (q.filter === "unread" ? !read.has(n.id) : q.filter === "urgent" ? n.urgent : true))
      .map((n) => summary(n, v))
      .sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.publishedAt.localeCompare(a.publishedAt));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit), total: all.length, unreadCount: unread(v) };
  },

  async schoolNotice(session, campId, noticeId) {
    await delay();
    const v = viewer(session, campId);
    const n = notices().find((x) => x.id === noticeId);
    // Outside the audience, withdrawn, draft or another camp: the same 404.
    if (!n || !visible(n, v)) throw notFound();
    const expires = new Date(Date.now() + 5 * 60_000).toISOString();
    const notice: SchoolNotice = {
      ...summary(n, v),
      body: n.body,
      author: n.author,
      attachments: (n.attachments ?? []).map((a) => {
        // The first link for this attachment is already stale, so SCH-02 refetches and retries once.
        const stale = a.expiredOnce && !db().expiredServed.has(`${v.person.id}:${a.id}`);
        if (stale) db().expiredServed.add(`${v.person.id}:${a.id}`);
        return { id: a.id, name: a.name, contentType: a.contentType, size: a.size, url: a.file, urlExpiresAt: stale ? new Date(Date.now() - 60_000).toISOString() : expires };
      }),
    };
    return notice;
  },

  async markSchoolNoticeRead(session, campId, noticeId) {
    await delay();
    const v = viewer(session, campId);
    const n = notices().find((x) => x.id === noticeId);
    if (!n || !visible(n, v)) throw notFound();
    readSet(v.person.id).add(noticeId);
    return { unreadCount: unread(v) };
  },

  async schoolCalendar(session, campId, from, to) {
    await delay();
    const v = viewer(session, campId);
    const span = (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000;
    if (span > 92 || span < 0) throw validation([{ field: "to", code: "range_too_long", message: "Pick a range of up to 92 days." }]);
    if (!schoolProfiles[campId]) return { items: [] };
    const d = (n: number) => addDaysToLocalDate(v.today, n);
    const items: SchoolCalendarItem[] = [];
    for (const t of schoolTerms.filter((x) => x.campId === campId)) {
      items.push({ id: `${t.id}_start`, kind: "term", title: `${t.name} starts`, startDate: d(t.startDay), endDate: d(t.startDay), allDay: true });
      items.push({ id: `${t.id}_end`, kind: "term", title: `${t.name} ends`, startDate: d(t.endDay), endDate: d(t.endDay), allDay: true });
    }
    for (const h of schoolHolidays.filter((x) => x.campId === campId))
      items.push({ id: `hol_${h.dayOffset}`, kind: "holiday", title: h.name, startDate: d(h.dayOffset), endDate: d(h.dayOffset), allDay: true, description: "No school. Bus duty doesn't run on this day." });
    for (const e of schoolEvents.filter((x) => x.campId === campId)) {
      const date = d(e.day);
      items.push({ id: e.id, kind: "school_event", title: e.title, startDate: date, endDate: date, allDay: false, startsAt: zonedToUtc(date, e.start, v.tz), endsAt: zonedToUtc(date, e.end, v.tz), location: e.location, description: e.description });
    }
    for (const a of adminSchoolCalendar(campId))
      items.push({ id: a.id, kind: a.holiday ? "holiday" : "school_event", title: a.title, startDate: a.startDate, endDate: a.endDate, allDay: true, description: a.description });
    return { items: items.filter((i) => i.endDate >= from && i.startDate <= to).sort((a, b) => a.startDate.localeCompare(b.startDate)) };
  },

  async schoolActivities(session, campId, q) {
    await delay();
    viewer(session, campId);
    const term = schoolTerms.find((t) => t.campId === campId && t.startDay <= 0 && t.endDay >= 0);
    const needle = q.q?.trim().toLowerCase();
    const all = [...activitySeeds.filter((a) => a.campId === campId), ...adminSchoolActivities(campId)]
      .filter((a) => !needle || `${a.name} ${a.provider} ${a.description}`.toLowerCase().includes(needle))
      .filter((a) => !q.grade || a.grades.includes(q.grade))
      .filter((a) => !q.weekday || a.weekdays.includes(q.weekday))
      .map(({ campId: _c, ...a }) => (void _c, { ...a, termName: term?.name }));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit), total: all.length };
  },

  async schoolDocuments(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const all = documents(campId).map((x) => ({ id: x.id, name: x.name, contentType: x.contentType, size: x.size, updatedAt: at(v, x.updatedDay) }));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit), total: all.length };
  },

  async schoolDocumentDownload(session, campId, documentId) {
    await delay();
    viewer(session, campId);
    const doc = documents(campId).find((x) => x.id === documentId);
    if (!doc) throw notFound();
    return { url: doc.file, fileName: doc.name, expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() };
  },
};
