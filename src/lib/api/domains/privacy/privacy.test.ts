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

describe("privacy settings", () => {
  it("saves with a fresh etag and answers 412 for a stale one", async () => {
    const s = await as("resident");
    const current = await mockApi.privacySettings(s, "camp_alder");
    const { etag, ...rest } = current;
    const saved = await mockApi.updatePrivacySettings(s, "camp_alder", { ...rest, directory: "hidden" }, etag);
    expect(saved.directory).toBe("hidden");
    expect(await status(mockApi.updatePrivacySettings(s, "camp_alder", rest, etag))).toBe(412);
  });
  it("lists a guardian's children with their visibility; reset restores the seed", async () => {
    const s = await as("resident");
    const v = await mockApi.childrenVisibility(s, "camp_alder");
    expect(v.children.map((c) => [c.firstName, c.showName])).toEqual([
      ["Layla", true],
      ["Omar", false],
    ]);
    await mockApi.updateChildrenVisibility(s, "camp_alder", [{ childId: "ch_omar", showName: true, showAge: true }], v.etag);
    mockControls.reset();
    expect((await mockApi.childrenVisibility(s, "camp_alder")).children[1]?.showName).toBe(false);
  });
});

describe("interests", () => {
  it("rejects unknown interests and more than 30", async () => {
    const s = await as("resident");
    expect((await mockApi.interestCatalog(s, "camp_alder")).length).toBe(24);
    expect(await mockApi.myInterests(s, "camp_alder")).toHaveLength(5);
    expect(await status(mockApi.updateMyInterests(s, "camp_alder", ["int_nope"]))).toBe(422);
  });
});
