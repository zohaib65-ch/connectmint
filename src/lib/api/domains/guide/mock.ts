import "server-only";
import { forbidden, notFound, problem } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { publishedMapOf } from "../map/mock";
import type { GuideApi } from "./contract";
import { emergencyContactsSeed, guideSeed, type SeedArticle } from "@/demo-data/guide";
import type { GuideArticleSummary, GuideCategory, GuideCategoryCount, Range } from "./types";

export const CATEGORY_ORDER: GuideCategory[] = ["about", "policies", "contacts", "faqs", "rules", "maps", "local_resources"];
const LABELS: Record<GuideCategory, string> = {
  about: "About",
  policies: "Policies",
  contacts: "Contacts",
  faqs: "FAQs",
  rules: "Rules",
  maps: "Maps",
  local_resources: "Local resources",
};

/** Exported so tests (and a future ADM-08 mock) can change content; rebuilt by Reset demo data. */
export const guideDb = defineDomainStore("guide", () => ({
  articles: structuredClone(guideSeed),
  emergency: structuredClone(emergencyContactsSeed),
}));

/** Published articles in the caller's camp and audience: the only set any read can reach. */
function visible(session: Parameters<typeof accessIn>[0], campId: string) {
  const { camp, access } = accessIn(session, campId);
  const roles = new Set<string>(access.roles.map((r) => r.role));
  const inAudience = (a: SeedArticle) => !a.audience || a.audience.some((r) => roles.has(r));
  const inCamp = guideDb().articles.filter((a) => a.campId === camp.id && a.published);
  return { camp, inCamp, readable: inCamp.filter(inAudience), inAudience };
}

const summaryOf = (a: SeedArticle): GuideArticleSummary => ({
  id: a.id,
  slug: a.slug,
  title: a.title,
  category: a.category,
  summary: a.summary,
  updatedAt: a.updatedAt,
  ...(a.revisedOn ? { revisedOn: a.revisedOn } : {}),
  ...(a.effectiveFrom ? { effectiveFrom: a.effectiveFrom } : {}),
});

const byCategoryThenTitle = (x: SeedArticle, y: SeedArticle) =>
  CATEGORY_ORDER.indexOf(x.category) - CATEGORY_ORDER.indexOf(y.category) || x.title.localeCompare(y.title);

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

function ranges(text: string, terms: string[]): Range[] {
  const lower = text.toLowerCase();
  const out: Range[] = [];
  for (const term of terms) {
    let i = lower.indexOf(term);
    while (i !== -1) {
      out.push({ start: i, length: term.length });
      i = lower.indexOf(term, i + term.length);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

function bodyText(a: SeedArticle): string {
  const parts: string[] = [];
  for (const block of a.blocks) {
    if (block.type === "heading") parts.push(block.text);
    if (block.type === "paragraph" || block.type === "callout") parts.push(block.spans.map((s) => s.text).join(""));
    if (block.type === "list") parts.push(block.items.map((i) => i.map((s) => s.text).join("")).join(" "));
  }
  for (const c of a.contacts ?? []) parts.push(c.name, c.role);
  for (const f of a.faqs ?? []) parts.push(f.question);
  return parts.join(" ").toLowerCase();
}

function score(a: SeedArticle, terms: string[]): number {
  const title = a.title.toLowerCase();
  const summary = a.summary.toLowerCase();
  const body = bodyText(a);
  let total = 0;
  for (const term of terms) {
    if (title.includes(term)) total += 5;
    else if (summary.includes(term)) total += 3;
    else if (body.includes(term)) total += 1;
    else return 0; // every word must match somewhere
  }
  return total;
}

export const guideMock: GuideApi = {
  async guideCategories(session, campId) {
    await delay();
    const { readable } = visible(session, campId);
    return CATEGORY_ORDER.map<GuideCategoryCount>((key) => ({
      key,
      label: LABELS[key],
      count: readable.filter((a) => a.category === key).length,
    }));
  },

  async guideArticles(session, campId, query = {}) {
    await delay();
    const { readable } = visible(session, campId);
    const q = query.q?.trim() ?? "";
    if (q && q.length < 2) throw problem(422, "query_too_short", "Search term too short", "Type at least 2 characters to search.");
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const offset = Math.max(Number.parseInt(query.cursor ?? "0", 10) || 0, 0);
    let list = query.category ? readable.filter((a) => a.category === query.category) : readable;
    let items: GuideArticleSummary[];
    if (q) {
      const terms = words(q.slice(0, 100));
      list = list
        .map((a) => ({ a, s: score(a, terms) }))
        .filter((x) => x.s > 0)
        .sort((x, y) => y.s - x.s || byCategoryThenTitle(x.a, y.a))
        .map((x) => x.a);
      items = list.map((a) => ({ ...summaryOf(a), highlights: { title: ranges(a.title, terms), summary: ranges(a.summary, terms) } }));
    } else {
      items = [...list].sort(byCategoryThenTitle).map(summaryOf);
    }
    const page = items.slice(offset, offset + limit);
    return { items: page, total: items.length, nextCursor: offset + limit < items.length ? String(offset + limit) : null };
  },

  async guideArticle(session, campId, slug) {
    await delay();
    const { camp, inCamp, readable, inAudience } = visible(session, campId);
    const article = inCamp.find((a) => a.slug === slug);
    if (!article) throw notFound();
    if (!inAudience(article))
      throw forbidden("This page is for a different group of members. Ask your camp admin if you think you should see it.");
    const related = readable
      .filter((a) => a.id !== article.id && a.category === article.category)
      .sort(byCategoryThenTitle)
      .slice(0, 3)
      .map(summaryOf);
    const contacts = article.emergency
      ? (guideDb().emergency[camp.id] ?? []).map((c, i) => ({
          id: `ec_${i}`,
          name: c.label,
          role: c.note ?? "Emergency contact",
          phone: c.phone,
        }))
      : article.contacts;
    return {
      id: article.id,
      slug: article.slug,
      title: article.title,
      category: article.category,
      ...(article.revisedOn ? { revisedOn: article.revisedOn } : {}),
      ...(article.effectiveFrom ? { effectiveFrom: article.effectiveFrom } : {}),
      ...(article.revision ? { revision: article.revision } : {}),
      updatedAt: article.updatedAt,
      blocks: article.blocks,
      ...(contacts?.length ? { contacts } : {}),
      ...(article.faqs?.length ? { faqs: article.faqs } : {}),
      related,
      showMapLink: Boolean(article.showMapLink) || article.category === "maps",
      etag: `W/"${article.id}:${article.updatedAt}"`,
    };
  },

  async emergencyContacts(session, campId) {
    await delay();
    const { camp } = accessIn(session, campId);
    return structuredClone(guideDb().emergency[camp.id] ?? []);
  },

  async guideMapEntry(session, campId) {
    await delay();
    accessIn(session, campId);
    const map = publishedMapOf(campId);
    return map ? { versionId: map.versionId, versionDate: map.versionDate } : null;
  },
};
