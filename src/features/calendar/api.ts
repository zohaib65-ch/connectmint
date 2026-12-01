import "server-only";
import { api, ApiError } from "@/lib/api";
import type { CalendarFeed, CalendarQuery } from "@/lib/api/domains/calendar/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

/** GET /camps/{campId}/calendar */
export async function getCalendar(campId: string, query: CalendarQuery): Promise<Result<CalendarFeed>> {
  try {
    return { ok: true, data: await api.calendar(await getSession(), campId, query) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}
