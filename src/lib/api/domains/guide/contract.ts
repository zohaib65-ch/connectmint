// Guide domain contract: one method per endpoint in docs/api-contract.md § Camp Guide and map.
import type { Session } from "../../contract";
import type { EmergencyContact, GuideArticle, GuideArticlePage, GuideArticleQuery, GuideCategoryCount, GuideMapSummary } from "./types";

export interface GuideApi {
  // GET /camps/{campId}/guide/categories (counts cover published articles in the caller's audience)
  guideCategories(session: Session, campId: string): Promise<GuideCategoryCount[]>;
  // GET /camps/{campId}/guide/articles?q&category&cursor&limit (422 query_too_short)
  guideArticles(session: Session, campId: string, query?: GuideArticleQuery): Promise<GuideArticlePage>;
  // GET /camps/{campId}/guide/articles/{slug} (403 audience mismatch; 404 unpublished, missing or another camp's)
  guideArticle(session: Session, campId: string, slug: string): Promise<GuideArticle>;
  // GET /camps/{campId}/guide/emergency-contacts → { items: EmergencyContact[] } (may be empty)
  emergencyContacts(session: Session, campId: string): Promise<EmergencyContact[]>;
  // GET /camps/{campId}/map, reduced to what the guide's map entry shows (the map domain owns the full record)
  guideMapEntry(session: Session, campId: string): Promise<GuideMapSummary>;
}
