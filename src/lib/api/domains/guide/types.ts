// Camp Guide shapes (docs/api-contract.md § Camp Guide and map).

export type GuideCategory = "about" | "policies" | "contacts" | "faqs" | "rules" | "maps" | "local_resources";

/** A highlighted run of characters in a title or summary: start offset and length. */
export type Range = { start: number; length: number };

export type GuideArticleSummary = {
  id: string;
  slug: string;
  title: string;
  category: GuideCategory;
  summary: string;
  revisedOn?: string;
  updatedAt: string;
  effectiveFrom?: string;
  highlights?: { title?: Range[]; summary?: Range[] };
};

export type Span = { text: string; bold?: boolean; italic?: boolean; href?: string };

export type Block =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "paragraph"; spans: Span[] }
  | { type: "list"; ordered: boolean; items: Span[][] }
  | { type: "callout"; tone: "info" | "attention"; spans: Span[] }
  | { type: "image"; uploadId: string; url: string; alt: string; width: number; height: number }
  | { type: "document"; documentId: string; name: string };

export type GuideContact = { id: string; name: string; role: string; phone?: string; email?: string; hours?: string };
export type GuideFaq = { id: string; question: string; answer: Block[] };

export type GuideArticle = {
  id: string;
  slug: string;
  title: string;
  category: GuideCategory;
  revisedOn?: string;
  effectiveFrom?: string;
  revision?: number;
  updatedAt: string;
  blocks: Block[];
  contacts?: GuideContact[];
  faqs?: GuideFaq[];
  related: GuideArticleSummary[];
  showMapLink: boolean;
  etag?: string;
};

export type GuideCategoryCount = { key: GuideCategory; label: string; count: number };

export type GuideArticleQuery = { q?: string; category?: GuideCategory; cursor?: string; limit?: number };
export type GuideArticlePage = { items: GuideArticleSummary[]; nextCursor: string | null; total: number };

/** Camp-configured emergency contact (closes D-039: the app never hardcodes a phone number). */
export type EmergencyContact = { label: string; phone: string; note?: string };

/** The part of GET /camps/{campId}/map the guide needs for its map entry. */
export type GuideMapSummary = { versionId: string; versionDate: string } | null;
