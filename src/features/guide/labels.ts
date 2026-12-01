import type { GuideCategory } from "@/lib/api/domains/guide/types";

export const GUIDE_CATEGORIES: { key: GuideCategory; label: string }[] = [
  { key: "about", label: "About" },
  { key: "policies", label: "Policies" },
  { key: "contacts", label: "Contacts" },
  { key: "faqs", label: "FAQs" },
  { key: "rules", label: "Rules" },
  { key: "maps", label: "Maps" },
  { key: "local_resources", label: "Local resources" },
];

export const categoryLabel = (key: GuideCategory) => GUIDE_CATEGORIES.find((c) => c.key === key)?.label ?? key;

export const isGuideCategory = (value: unknown): value is GuideCategory =>
  typeof value === "string" && GUIDE_CATEGORIES.some((c) => c.key === value);

/** Policies and rules show "Revised"; other categories "Updated" (business rule 3). */
export const usesRevisedDate = (key: GuideCategory) => key === "policies" || key === "rules";

/** Hrefs a block may link to: https, mailto, tel and in-app paths (GUIDE-MAP-1). */
export function safeHref(href: string | undefined): string | null {
  if (!href) return null;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  if (/^(https:|mailto:|tel:)/i.test(href)) return href;
  return null;
}

/** Formats a local YYYY-MM-DD date without shifting it through a time zone. */
export function formatLocalDate(value: string): string {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y!, m! - 1, d!)),
  );
}

export function guideIndexHref(base: string, params: { q?: string; category?: string; page?: number }) {
  const p = new URLSearchParams();
  if (params.q) p.set("q", params.q);
  if (params.category) p.set("category", params.category);
  if (params.page && params.page > 1) p.set("page", String(params.page));
  const s = p.toString();
  return `${base}/guide${s ? `?${s}` : ""}`;
}
