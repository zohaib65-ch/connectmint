import "server-only";
import { cache } from "react";
import { api, ApiError } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import type { HomeSummary, Notice, NoticeDetail, Upcoming } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";

async function toResult<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** GET /camps/{campId}/home/summary (cached per request: several Home sections read it). */
export const getHomeSummary = cache(async (campId: string): Promise<Result<HomeSummary>> =>
  toResult(async () => api.homeSummary(await getSession(), campId)),
);

/** GET /camps/{campId}/notices?placement=home */
export const getHomeNotices = cache(async (campId: string): Promise<Result<Notice[]>> =>
  toResult(async () => (await api.notices(await getSession(), campId, { placement: "home" })).items),
);

/** GET /camps/{campId}/me/upcoming?days=14 */
export const getUpcoming = cache(async (campId: string): Promise<Result<Upcoming>> =>
  toResult(async () => api.upcoming(await getSession(), campId, 14)),
);

/** GET /camps/{campId}/notices/{noticeId} */
export async function getNotice(campId: string, noticeId: string): Promise<Result<NoticeDetail>> {
  return toResult(async () => api.noticeById(await getSession(), campId, noticeId));
}

/** GET …/me/welcome-checklist. Null for members without one (no household) or on error: the card is optional. */
export async function getWelcomeChecklist(campId: string) {
  try {
    return await api.welcomeChecklist(await getSession(), campId);
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}
