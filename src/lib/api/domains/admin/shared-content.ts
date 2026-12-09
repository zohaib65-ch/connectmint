// D-078: School items and staff listings managed in admin (ADM-08, ADM-16) are the same mock data the School Hub
// (SCH-01/02) and Marketplace (MKT-01…03) read. Only published school items and verified listings leave admin; an
// archive, unpublish or rejection removes them from those screens on the next request.

import "server-only";
import type { ListingSeed, StaffSeed } from "@/demo-data/marketplace";
import type { NoticeSeed, SchoolAudience } from "@/demo-data/school";
import { adminDb } from "./mock-shared";

const DAY = 86_400_000;
const dayOffset = (iso: string) => Math.round((Date.parse(iso) - Date.now()) / DAY);
const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Admin audiences are schools or grade bands; the School Hub knows "all", "guardians" and one grade. */
const audienceOf = (ids: string[]): SchoolAudience =>
  ids.some((a) => a.startsWith("grade_")) && !ids.includes("all") ? { kind: "guardians" } : { kind: "all" };

const published = (campId: string, kind: string) =>
  adminDb().school.filter((x) => x.campId === campId && x.kind === kind && x.status === "published");

export function adminSchoolNotices(): NoticeSeed[] {
  return adminDb()
    .school.filter((x) => x.kind === "notice" && x.status === "published")
    .map((x) => ({
      id: x.id,
      campId: x.campId,
      title: x.title,
      body: `<p>${escape(x.details ?? "")}</p>`,
      official: true,
      audience: audienceOf(x.audience),
      publishedDay: 0,
      publishedHour: -Math.max(1, Math.round((Date.now() - Date.parse(x.updatedAt)) / 3_600_000)),
      author: { name: "Camp office", roleLabel: "Camp admin" },
      state: "published" as const,
    }));
}

export function adminSchoolCalendar(campId: string) {
  return published(campId, "calendar")
    .filter((x) => x.start)
    .map((x) => ({
      id: x.id,
      holiday: !!x.holiday,
      title: x.title,
      startDate: x.start!,
      endDate: x.end ?? x.start!,
      description: x.details,
    }));
}

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
/** Admin activities are free text ("Wednesdays, 3:30pm, in the hall"); read the days and start time from it. */
function schedule(details: string, start?: string) {
  const lower = details.toLowerCase();
  let weekdays = WEEKDAYS.map((d, i) => (lower.includes(d) ? i + 1 : 0)).filter(Boolean);
  if (!weekdays.length) weekdays = [start ? ((new Date(`${start}T00:00:00Z`).getUTCDay() + 6) % 7) + 1 : 1];
  const t = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
  let h = t ? (Number(t[1]) % 12) + (t[3] === "pm" ? 12 : 0) : 15;
  const m = t?.[2] ?? (t ? "00" : "30");
  const startTime = `${String(h).padStart(2, "0")}:${m}`;
  h = Math.min(h + 1, 23);
  return { weekdays, startTime, endTime: `${String(h).padStart(2, "0")}:${m}` };
}

export function adminSchoolActivities(campId: string) {
  return published(campId, "activity").map((x) => ({
    campId,
    id: x.id,
    name: x.title,
    description: x.details ?? "",
    provider: "Camp office",
    grades: [] as string[],
    ...schedule(x.details ?? "", x.start),
  }));
}

export function adminSchoolDocuments(campId: string) {
  return published(campId, "document").map((x) => ({
    campId,
    id: x.id,
    name: x.attachmentName ?? `${x.title}.pdf`,
    contentType: "application/pdf",
    size: 640,
    file: "/mock/school/term-calendar.pdf",
    updatedDay: dayOffset(x.updatedAt),
  }));
}

/** Verified admin listings as marketplace staff and listings (ids prefixed so they never clash with the seed). */
export function adminMarketplace(): { staff: StaffSeed[]; listings: ListingSeed[] } {
  const verified = adminDb().listings.filter((l) => l.status === "verified");
  return {
    staff: verified.map((l) => ({
      id: `adm_stf_${l.id}`,
      campId: l.campId,
      displayName: l.name,
      roles: [],
      languages: l.languages,
      verified: true,
      verifiedD: dayOffset(l.history.find((h) => h.action === "Verified")?.at ?? l.submittedAt),
      checks: ["id_check"],
    })),
    listings: verified.map((l) => ({
      id: `adm_${l.id}`,
      staffId: `adm_stf_${l.id}`,
      headline: l.services.join(", "),
      about: [l.experience, l.availability ? `Available: ${l.availability}.` : ""].filter(Boolean).join(" "),
      services: l.services,
      weekdays: [],
      timesOfDay: [],
      listedD: dayOffset(l.submittedAt),
      active: true,
    })),
  };
}
