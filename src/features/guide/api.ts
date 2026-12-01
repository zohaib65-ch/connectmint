import "server-only";
import { api, ApiError } from "@/lib/api";
import type { GuideArticleQuery } from "@/lib/api/domains/guide/types";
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

export const PAGE_SIZE = 25;

/** GDE-01: categories, one page of articles and the map entry, loaded together. */
export async function getGuideIndex(campId: string, query: GuideArticleQuery) {
  const session = await getSession();
  return result(async () => {
    const [categories, articles, map] = await Promise.all([
      api.guideCategories(session, campId),
      api.guideArticles(session, campId, { ...query, limit: PAGE_SIZE }),
      api.guideMapEntry(session, campId),
    ]);
    return { categories, articles, map };
  });
}

/** GDE-02: one article plus the map entry when the article links to the map. */
export async function getGuideArticle(campId: string, slug: string) {
  const session = await getSession();
  return result(async () => {
    const article = await api.guideArticle(session, campId, slug);
    const map = article.showMapLink ? await api.guideMapEntry(session, campId) : null;
    return { article, map };
  });
}

/** Camp emergency contacts for safety notes (ReportDialog callers, guide). Empty on any error: the note falls back to neutral wording. */
export async function getEmergencyContacts(campId: string) {
  try {
    return await api.emergencyContacts(await getSession(), campId);
  } catch {
    return [];
  }
}
