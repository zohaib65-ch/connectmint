import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: unknown) => (e instanceof ApiError ? e.status : 500),
  );

beforeEach(() => mockControls.reset());

describe("guide", () => {
  it("lists published articles in the caller's audience, in category then title order", async () => {
    const s = await as("resident");
    const page = await mockApi.guideArticles(s, "camp_alder");
    const slugs = page.items.map((a) => a.slug);
    expect(slugs[0]).toBe("community-garden-plots");
    expect(slugs).not.toContain("crew-access-and-tool-store");
    expect(slugs).not.toContain("ramadan-hours-2027");
    expect(page.total).toBe(page.items.length);
    const cats = await mockApi.guideCategories(s, "camp_alder");
    expect(cats.find((c) => c.key === "rules")?.count).toBe(4);
  });
  it("shows the staff-only article to crew and staff", async () => {
    const crew = await as("crew");
    const slugs = (await mockApi.guideArticles(crew, "camp_alder", { category: "rules" })).items.map((a) => a.slug);
    expect(slugs).toContain("crew-access-and-tool-store");
  });
  it("searches with relevance and highlights, and rejects one-character queries", async () => {
    const s = await as("resident");
    const page = await mockApi.guideArticles(s, "camp_alder", { q: "pool" });
    expect(page.items[0]?.slug).toBe("pool-rules");
    expect(page.items[0]?.highlights?.title).toEqual([{ start: 0, length: 4 }]);
    expect((await mockApi.guideArticles(s, "camp_alder", { q: "zebra crossing" })).total).toBe(0);
    expect(await status(mockApi.guideArticles(s, "camp_alder", { q: "p" }))).toBe(422);
  });
  it("paginates with a cursor", async () => {
    const s = await as("resident");
    const first = await mockApi.guideArticles(s, "camp_alder", { limit: 5 });
    expect(first.nextCursor).toBe("5");
    const second = await mockApi.guideArticles(s, "camp_alder", { limit: 5, cursor: first.nextCursor! });
    expect(second.items[0]?.slug).not.toBe(first.items[0]?.slug);
  });
  it("answers 403 for audience mismatch and 404 for drafts, missing and other camps", async () => {
    const s = await as("resident");
    expect(await status(mockApi.guideArticle(s, "camp_alder", "crew-access-and-tool-store"))).toBe(403);
    expect(await status(mockApi.guideArticle(s, "camp_alder", "ramadan-hours-2027"))).toBe(404);
    expect(await status(mockApi.guideArticle(s, "camp_alder", "nope"))).toBe(404);
    expect(await status(mockApi.guideArticle(s, "camp_birch", "welcome-and-arrival"))).toBe(404);
  });
  it("returns a policy with revision and a future effective date", async () => {
    const s = await as("resident");
    const a = await mockApi.guideArticle(s, "camp_alder", "code-of-conduct");
    expect([a.revision, a.revisedOn, a.effectiveFrom]).toEqual([4, "2026-11-15", "2027-01-01"]);
    expect(a.related.length).toBeLessThanOrEqual(3);
    expect((await mockApi.guideArticle(s, "camp_alder", "faqs")).faqs).toHaveLength(6);
  });
  it("has camp-configured emergency contacts for Alder and none for Birch", async () => {
    const alder = await mockApi.emergencyContacts(await as("resident"), "camp_alder");
    expect(alder.map((c) => c.label)).toEqual(["Alder Grove security office", "Alder Grove clinic"]);
    const art = await mockApi.guideArticle(await as("resident"), "camp_alder", "emergency-contacts");
    expect(art.contacts?.[0]?.phone).toBe(alder[0]?.phone);
    const b = await as("residentB");
    expect(await mockApi.emergencyContacts(b, "camp_birch")).toEqual([]);
    expect((await mockApi.guideArticle(b, "camp_birch", "emergency-contacts")).contacts).toBeUndefined();
  });
  it("returns the map entry for the camp", async () => {
    expect((await mockApi.guideMapEntry(await as("resident"), "camp_alder"))?.versionDate).toBe("2026-02-14");
  });
});
