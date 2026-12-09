import "server-only";
import { api } from "@/lib/api";
import type { NoticeFilter } from "@/lib/api/domains/school/types";
import { load } from "../common/server";

// Server Component loaders for SCH-01 and SCH-02.

export type SchoolTab = "notices" | "calendar" | "activities" | "documents";
export type HubQuery = { filter: NoticeFilter; page: number; from: string; to: string; q?: string; grade?: string; weekday?: number };

export const PAGE_SIZE = 10;

/** The overview plus only the data the open tab needs. */
export const getSchoolHub = (campId: string, tab: SchoolTab, q: HubQuery) =>
  load(async (s) => {
    const overview = await api.school(s, campId);
    if (!overview.school) return { overview, notices: null, calendar: null, activities: null, documents: null };
    const [notices, calendar, activities, documents] = await Promise.all([
      api.schoolNotices(s, campId, { filter: tab === "notices" ? q.filter : "all", page: tab === "notices" ? q.page : 1, limit: PAGE_SIZE }),
      tab === "calendar" ? api.schoolCalendar(s, campId, q.from, q.to) : null,
      tab === "activities" ? api.schoolActivities(s, campId, { q: q.q, grade: q.grade, weekday: q.weekday, page: q.page, limit: PAGE_SIZE }) : null,
      tab === "documents" ? api.schoolDocuments(s, campId, { page: q.page, limit: PAGE_SIZE }) : null,
    ]);
    return { overview, notices, calendar, activities, documents };
  });

export const getSchoolNotice = (campId: string, noticeId: string) => load((s) => api.schoolNotice(s, campId, noticeId));
