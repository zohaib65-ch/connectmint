import "server-only";
import { get } from "../../http/core";
import type { GuideApi } from "./contract";
import type { EmergencyContact, GuideArticleQuery, GuideCategoryCount } from "./types";

const qs = (query: GuideArticleQuery = {}) => {
  const p = new URLSearchParams();
  if (query.q) p.set("q", query.q);
  if (query.category) p.set("category", query.category);
  if (query.cursor) p.set("cursor", query.cursor);
  if (query.limit) p.set("limit", String(query.limit));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const guideHttp: GuideApi = {
  guideCategories: async (s, campId) => (await get<{ items: GuideCategoryCount[] }>(s, `/camps/${campId}/guide/categories`)).items,
  guideArticles: (s, campId, query) => get(s, `/camps/${campId}/guide/articles${qs(query)}`),
  guideArticle: (s, campId, slug) => get(s, `/camps/${campId}/guide/articles/${encodeURIComponent(slug)}`),
  emergencyContacts: async (s, campId) => (await get<{ items: EmergencyContact[] }>(s, `/camps/${campId}/guide/emergency-contacts`)).items,
  guideMapEntry: async (s, campId) => {
    const { map } = await get<{ map: { versionId: string; versionDate: string } | null }>(s, `/camps/${campId}/map`);
    return map ? { versionId: map.versionId, versionDate: map.versionDate } : null;
  },
};
