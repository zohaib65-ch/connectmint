import "server-only";
import { categoriesSeed, locationsSeed, type StoredRequest } from "@/demo-data/maintenance";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { forbidden, problem, validation } from "../../errors";
import { accessIn, delay } from "../../mock/core";
import { maintenanceDb } from "../maintenance/mock";
import type { MaintenanceReportsApi } from "./contract";
import type { CrewRow, MaintenanceReport, ReportRow } from "./types";

const DONE = ["completed", "closed", "cancelled"];
const COMPLETED = ["completed", "closed"];

function viewer(session: Session, campId: string) {
  const { camp, access } = accessIn(session, campId);
  if (!can(access, "maintenance.manage")) throw forbidden("Maintenance reports are for camp admins and maintenance coordinators.");
  return { camp, tz: camp.timeZone };
}

function checkRange(from: string, to: string) {
  if (to < from) throw validation([{ field: "to", code: "before_start", message: "Choose an end date on or after the start date." }]);
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  if (days > 731) throw problem(422, "range_too_long", "Range too long", "Choose a range of 24 months or less.", { errors: [{ field: "to", code: "range_too_long", message: "Choose a range of 24 months or less." }] });
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2);
};
const hoursToComplete = (r: StoredRequest) => (r.completedAt ? (Date.parse(r.completedAt) - Date.parse(r.createdAt)) / 3_600_000 : null);
const overdue = (r: StoredRequest, tz: string) => Boolean(r.scheduledVisit && !DONE.includes(r.status) && Date.parse(zonedToUtc(r.scheduledVisit.date, r.scheduledVisit.end, tz)) < Date.now());

function build(campId: string, tz: string, from: string, to: string): MaintenanceReport {
  const db = maintenanceDb();
  const day = (iso: string) => localDateInZone(new Date(iso), tz);
  const all = db.requests.filter((r) => r.campId === campId);
  const inRange = all.filter((r) => day(r.createdAt) >= from && day(r.createdAt) <= to);
  const completedIn = all.filter((r) => r.completedAt && COMPLETED.includes(r.status) && day(r.completedAt) >= from && day(r.completedAt) <= to);
  const reopenedIds = new Set(db.timeline.filter((t) => t.type === "reopen" && day(t.occurredAt) >= from && day(t.occurredAt) <= to).map((t) => t.requestId));
  const row = (key: string, label: string, pick: (r: StoredRequest) => boolean): ReportRow => {
    const done = completedIn.filter(pick);
    return { key, label, received: inRange.filter(pick).length, completed: done.length, medianHours: median(done.map(hoursToComplete).filter((x): x is number => x !== null)), reopened: all.filter((r) => pick(r) && reopenedIds.has(r.id)).length };
  };
  // Weeks start on Monday in camp time.
  const weekStart = (d: string) => {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    return addDaysToLocalDate(d, -((wd + 6) % 7));
  };
  const weeks: MaintenanceReport["weeks"] = [];
  for (let w = weekStart(from); w <= to; w = addDaysToLocalDate(w, 7)) {
    const end = addDaysToLocalDate(w, 6);
    weeks.push({ weekStart: w, received: inRange.filter((r) => day(r.createdAt) >= w && day(r.createdAt) <= end).length, completed: completedIn.filter((r) => day(r.completedAt!) >= w && day(r.completedAt!) <= end).length });
  }
  const cats = (categoriesSeed[campId] ?? []).map((c) => row(c.id, c.name, (r) => r.categoryId === c.id)).filter((r) => r.received || r.completed);
  const locs = [row("house", "My house (all households)", (r) => r.location.type === "house"), ...(locationsSeed[campId] ?? []).map((l) => row(l.id, l.name, (r) => r.location.type === "common" && r.location.areaId === l.id))].filter((r) => r.received || r.completed);
  const crew: CrewRow[] = db.crew
    .filter((c) => c.campId === campId)
    .map((c) => {
      const mine = all.filter((r) => r.assigneeId === c.id);
      const done = completedIn.filter((r) => r.assigneeId === c.id);
      return { key: c.id, label: c.name, assigned: mine.filter((r) => inRange.includes(r)).length, completed: done.length, medianHours: median(done.map(hoursToComplete).filter((x): x is number => x !== null)), overdue: mine.filter((r) => overdue(r, tz)).length };
    })
    .filter((r) => r.assigned || r.completed || r.overdue);
  return {
    from,
    to,
    totals: {
      received: inRange.length,
      completed: completedIn.length,
      openNow: all.filter((r) => !DONE.includes(r.status)).length,
      overdueNow: all.filter((r) => overdue(r, tz)).length,
      medianHours: median(completedIn.map(hoursToComplete).filter((x): x is number => x !== null)),
      reopened: reopenedIds.size,
    },
    weeks,
    byCategory: cats,
    byLocation: locs,
    byCrew: crew,
  };
}

const csvCell = (v: string | number | null) => {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const maintenanceReportsMock: MaintenanceReportsApi = {
  async maintenanceReports(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    checkRange(q.from, q.to);
    return build(campId, v.tz, q.from, q.to);
  },

  async maintenanceReportsExport(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    checkRange(q.from, q.to);
    const db = maintenanceDb();
    const day = (iso: string) => localDateInZone(new Date(iso), v.tz);
    const cat = (id: string) => (categoriesSeed[campId] ?? []).find((c) => c.id === id)?.name ?? "General";
    const area = (id?: string) => (locationsSeed[campId] ?? []).find((l) => l.id === id)?.name ?? "Common area";
    const rows = db.requests
      .filter((r) => r.campId === campId && day(r.createdAt) >= q.from && day(r.createdAt) <= q.to)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => {
        const h = hoursToComplete(r);
        return [r.reference, day(r.createdAt), cat(r.categoryId), r.location.type === "house" ? `House ${r.houseNumber}` : area(r.location.areaId), r.urgency, r.status, r.completedAt ? day(r.completedAt) : "", h === null ? "" : Math.round(h)];
      });
    const header = ["Reference", "Received", "Category", "Location", "Urgency", "Status", "Completed", "Hours to complete"];
    return { fileName: `maintenance-report-${q.from}-to-${q.to}.csv`, csv: [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") };
  },
};
