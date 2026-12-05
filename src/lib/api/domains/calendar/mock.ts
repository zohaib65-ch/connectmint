import "server-only";
import { featurePlan, featuresForPlan, type FeatureKey } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";
import { buildNav, sections } from "@/lib/permissions/sections";
import { problem } from "../../errors";
import { accessIn, delay } from "../../mock/core";
import { store } from "../../mock/store";
import type { CalendarApi } from "./contract";
import { publishedEvents } from "../events/mock";
import { noticesFor } from "./home";
import { calendarSeed } from "@/demo-data/calendar";
import { calendarKinds, type CalendarFeedItem, type ExploreSection, type ExploreTool } from "./types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 42;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const calendarMock: CalendarApi = {
  async calendar(session, campId, query) {
    await delay();
    const { person, camp, access } = accessIn(session, campId);
    if (!DATE.test(query.from) || !DATE.test(query.to) || query.to < query.from)
      throw problem(422, "validation_failed", "Check the date range", "Choose a valid start and end date.", {
        errors: [{ field: "from", code: "invalid", message: "Choose a date." }],
      });
    if (dayDiff(query.from, query.to) + 1 > MAX_DAYS)
      throw problem(422, "range_too_large", "Range too large", `Ask for ${MAX_DAYS} days or fewer at a time.`);

    const s = store();
    const tz = camp.timeZone;
    const base = `/c/${camp.slug}`;
    const features = featuresForPlan(camp.plan) as string[];
    const today = localDateInZone(new Date(), tz);
    const dateAt = (offset: number) => addDaysToLocalDate(today, offset);
    const at = (offset: number, time: string) => zonedToUtc(dateAt(offset), time, tz);
    const m = person.memberships.find((x) => x.campId === camp.id);
    const household = s.households.find((h) => h.id === m?.householdId);
    const committeeName = (id: string) => s.committees.find((c) => c.id === id)?.name ?? "";
    const myCommittees = new Set(s.committees.filter((c) => c.campId === camp.id && c.memberIds.includes(person.id)).map((c) => c.id));
    const items: CalendarFeedItem[] = [];

    if (features.includes("events")) {
      const going = new Set(calendarSeed.going[person.id] ?? []);
      // Published events come from the events domain; the calendar seed adds extra demo items.
      for (const e of publishedEvents(camp.id)) {
        const mine = Boolean(household && e.householdIds.includes(household.id));
        items.push({
          id: e.id,
          kind: mine ? "rsvp" : "event",
          title: e.title,
          startAt: e.startsAt,
          endAt: e.endsAt,
          allDay: false,
          href: `${base}/events/${e.id}`,
          status: mine ? "registered" : "published",
          location: e.venue,
          committee: { id: e.committeeId, name: e.committeeName },
          mine,
        });
      }
      const evts = calendarSeed.events.filter((e) => e.campId === camp.id);
      for (const e of evts) {
        const mine = going.has(e.id);
        items.push({
          id: e.id,
          kind: mine ? "rsvp" : "event",
          title: e.title,
          startAt: at(e.dayOffset, e.start),
          endAt: at(e.endDayOffset, e.end),
          allDay: false,
          href: `${base}/events`,
          status: mine ? "registered" : "published",
          location: e.venue,
          committee: { id: e.committeeId, name: committeeName(e.committeeId) },
          mine,
        });
      }
    }
    if (features.includes("committees.basic")) {
      for (const mt of s.meetings.filter((x) => x.campId === camp.id && x.attendeeIds.includes(person.id)))
        items.push({
          id: mt.id,
          kind: "meeting",
          title: mt.title,
          startAt: at(mt.dayOffset, mt.start),
          endAt: at(mt.dayOffset, mt.end),
          allDay: false,
          href: `${base}/committees`,
          status: "scheduled",
          committee: { id: mt.committeeId, name: committeeName(mt.committeeId) },
          mine: true,
        });
      for (const mt of calendarSeed.meetings.filter((x) => x.campId === camp.id && myCommittees.has(x.committeeId)))
        items.push({
          id: mt.id,
          kind: "meeting",
          title: mt.title,
          startAt: at(mt.dayOffset, mt.start),
          endAt: at(mt.dayOffset, mt.end),
          allDay: false,
          href: `${base}/committees`,
          status: "scheduled",
          committee: { id: mt.committeeId, name: committeeName(mt.committeeId) },
          mine: true,
        });
    }
    const resident = access.roles.some((r) => r.role === "resident" || r.role === "camp_admin");
    if (features.includes("school") && resident)
      for (const sc of calendarSeed.school.filter((x) => x.campId === camp.id))
        items.push({
          id: sc.id,
          kind: "school",
          title: sc.title,
          allDay: true,
          date: dateAt(sc.dayOffset),
          endDate: dateAt(sc.endDayOffset),
          href: `${base}/school`,
          holiday: sc.holiday,
          mine: false,
        });
    // Bus privacy (rule 3): shifts only for their volunteers and the bus coordinator.
    if (features.includes("bus")) {
      const coordinator = can(access, "bus.coordinate");
      for (const sh of [...s.shifts, ...calendarSeed.shifts]) {
        const bus = s.buses.find((b) => b.id === sh.busId && b.campId === camp.id);
        const mine = sh.volunteerIds.includes(person.id);
        if (!bus || (!mine && !coordinator)) continue;
        items.push({
          id: sh.id,
          kind: "bus_shift",
          title: `${bus.name} ${sh.direction === "am" ? "morning" : "afternoon"} duty`,
          startAt: at(sh.dayOffset, sh.start),
          endAt: at(sh.dayOffset, sh.end),
          allDay: false,
          href: `${base}/bus`,
          status: "scheduled",
          mine,
        });
      }
    }
    if (features.includes("facilities") && household)
      for (const b of calendarSeed.bookings.filter((x) => x.campId === camp.id && x.householdId === household.id))
        items.push({
          id: b.id,
          kind: "booking",
          title: b.title,
          startAt: at(b.dayOffset, b.start),
          endAt: at(b.dayOffset, b.end),
          allDay: false,
          href: `${base}/facilities`,
          status: "approved",
          mine: true,
        });
    // Household tasks: household adults only, expanded over the range from their recurrence.
    if (features.includes("home_connect") && household && can(access, "household.manage", { type: "household", id: household.id })) {
      for (const t of s.staffTasks.filter((x) => x.householdId === household.id)) {
        const days =
          t.recurrence === "One-time"
            ? [dateAt(1)]
            : Array.from({ length: dayDiff(query.from, query.to) + 1 }, (_, i) => addDaysToLocalDate(query.from, i)).filter((d) =>
                t.recurrence.includes(weekdayNames[new Date(`${d}T12:00:00Z`).getUTCDay()] ?? "-"),
              );
        for (const d of days) {
          const start = zonedToUtc(d, t.dueTime, tz);
          items.push({
            id: `${t.id}_${d}`,
            kind: "household_task",
            title: t.title,
            startAt: start,
            endAt: new Date(Date.parse(start) + 30 * 60_000).toISOString(),
            allDay: false,
            href: `${base}/home-connect`,
            status: "assigned",
            mine: true,
          });
        }
      }
    }

    const kinds = new Set(query.kinds?.length ? query.kinds : calendarKinds);
    const inRange = (i: CalendarFeedItem) => {
      const start = i.allDay ? (i.date ?? "") : localDateInZone(i.startAt ?? "", tz);
      const end = i.allDay ? (i.endDate ?? i.date ?? "") : localDateInZone(i.endAt ?? i.startAt ?? "", tz);
      return start <= query.to && end >= query.from;
    };
    const filtered = items
      .filter(inRange)
      .filter((i) => kinds.has(i.kind))
      .filter((i) => !query.committeeId || i.committee?.id === query.committeeId)
      .filter((i) => !query.mine || i.mine)
      .sort((a, b) => (a.startAt ?? `${a.date}T00:00`).localeCompare(b.startAt ?? `${b.date}T00:00`));
    return { timeZone: tz, items: filtered };
  },

  async explore(session, campId) {
    await delay();
    const { person, camp, access } = accessIn(session, campId);
    const s = store();
    const base = `/c/${camp.slug}`;
    const features = featuresForPlan(camp.plan) as string[];
    const nav = buildNav(base, access, features);
    const byHref = new Map(sections.map((x) => [`${base}/${x.id}`, x]));
    const tz = camp.timeZone;
    const today = localDateInZone(new Date(), tz);
    const m = person.memberships.find((x) => x.campId === camp.id);

    // Live counts the server would compute.
    const counts: Record<string, { value: number; label: string } | undefined> = {};
    const weekEnd = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const nowIso = new Date().toISOString();
    const eventsThisWeek = publishedEvents(camp.id).filter((e) => e.endsAt >= nowIso && e.startsAt < weekEnd).length;
    if (eventsThisWeek) counts.events = { value: eventsThisWeek, label: `${eventsThisWeek} this week` };
    const myShifts = [...s.shifts, ...calendarSeed.shifts].filter((x) => x.volunteerIds.includes(person.id) && x.dayOffset < 7).length;
    if (myShifts) counts.bus = { value: myShifts, label: `${myShifts} ${myShifts === 1 ? "shift" : "shifts"} this week` };
    const openRequests = s.maintenanceRequests.filter((r) => r.campId === camp.id && r.householdId === m?.householdId).length;
    if (openRequests) counts.maintenance = { value: openRequests, label: `${openRequests} open` };
    if (can(access, "finance.view")) counts.finance = { value: 1, label: "1 waiting" };
    const unreadNotices = noticesFor(camp, person).filter((n) => !n.readAt).length;
    if (unreadNotices) counts.home = { value: unreadNotices, label: `${unreadNotices} new notices` };
    void today;

    const toTool = (href: string): ExploreTool | null => {
      const sec = byHref.get(href);
      if (!sec) return null;
      return { key: sec.id, label: sec.label, description: sec.description, icon: sec.icon, href, count: counts[sec.id] };
    };
    const result: ExploreSection[] = [];
    const everyday = nav.primary
      .filter((i) => !i.href.endsWith("/explore"))
      .map((i) => toTool(i.href))
      .filter((t): t is ExploreTool => t !== null);
    if (everyday.length) result.push({ key: "everyday", title: "Everyday", tools: everyday });
    for (const g of nav.tools)
      result.push({
        key: g.group.toLowerCase().replaceAll(" ", "-"),
        title: g.group,
        tools: g.items.map((i) => toTool(i.href)).filter((t): t is ExploreTool => t !== null),
      });

    // Locked tools (rule 9): allowed by role but not in the plan. Bus is never listed for ineligible households.
    const groupTitle: Record<string, string> = { community: "Community", household: "Household", finance: "Finance" };
    for (const sec of sections) {
      if (!sec.feature || features.includes(sec.feature) || sec.group === "hidden" || sec.id === "bus" || !sec.allowed(access)) continue;
      const title = groupTitle[sec.group] ?? "More tools";
      let target = result.find((r) => r.title === title);
      if (!target) {
        target = { key: title.toLowerCase().replaceAll(" ", "-"), title, tools: [] };
        result.push(target);
      }
      target.tools.push({
        key: sec.id,
        label: sec.label,
        description: sec.description,
        icon: sec.icon,
        href: `${base}/${sec.id}`,
        locked: { feature: sec.feature, plan: featurePlan[sec.feature as FeatureKey] },
      });
    }
    return { sections: result, generatedAt: new Date().toISOString() };
  },
};
