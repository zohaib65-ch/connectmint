import "server-only";
import { api, ApiError } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export const PAST_PAGE_SIZE = 10;

/** COM-08: the active tab's meetings (with schedule and viewer) and the open action items. */
export async function getMeetingCenter(campId: string, committeeId: string, tab: "upcoming" | "past", page: number) {
  const session = await getSession();
  return result(async () => {
    const [meetings, actions] = await Promise.all([
      api.committeeMeetings(session, campId, committeeId, {
        range: tab,
        cursor: tab === "past" ? String((page - 1) * PAST_PAGE_SIZE) : undefined,
        limit: tab === "past" ? PAST_PAGE_SIZE : 50,
      }),
      api.committeeActionItems(session, campId, committeeId, "open"),
    ]);
    return { meetings, actionItems: actions.items };
  });
}

/** COM-09: the meeting with agenda, attendance, minutes and action items. */
export async function getMeeting(campId: string, committeeId: string, meetingId: string) {
  const session = await getSession();
  return result(() => api.committeeMeeting(session, campId, committeeId, meetingId));
}

/** COM-10: opportunities for the range, the volunteers table, and event volunteer roles (upcoming only). */
export async function getVolunteers(campId: string, committeeId: string, range: "upcoming" | "past", fiscalYear?: string, q?: string) {
  const session = await getSession();
  return result(async () => {
    const [opportunities, volunteers, events] = await Promise.all([
      api.volunteerOpportunities(session, campId, committeeId, range),
      api.committeeVolunteers(session, campId, committeeId, { fiscalYear, q }),
      range === "upcoming" ? api.committeeEventVolunteerRoles(session, campId, committeeId) : Promise.resolve([]),
    ]);
    return { opportunities, volunteers, events };
  });
}

/** COM-11: the report for a fiscal year. */
export async function getReport(campId: string, committeeId: string, fiscalYear?: string) {
  const session = await getSession();
  return result(() => api.committeeReport(session, campId, committeeId, fiscalYear));
}

/** COM-12: the committee's folder (root by default). */
export async function getDocuments(campId: string, committeeId: string, folderId?: string) {
  const session = await getSession();
  return result(() => api.committeeDocuments(session, campId, committeeId, folderId));
}
