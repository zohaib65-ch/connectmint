import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const err = (p: Promise<unknown>) =>
  p.then(
    () => ({ status: 200, code: "" }),
    (e: unknown) => (e instanceof ApiError ? { status: e.status, code: e.problem.code } : { status: 500, code: "" }),
  );
const A = "camp_alder";
const childNames = ["Layla", "Omar", "Tobi", "Hamdan", "Zofia", "Inês", "Freya"];
const noChildData = (value: unknown) => {
  const json = JSON.stringify(value);
  for (const n of childNames) expect(json).not.toContain(n);
  expect(json).not.toMatch(/"(age|children|firstName|dateOfBirth)"/);
};
const allPeople = async (key: string, q = {}) => (await mockApi.directoryPeople(await as(key), A, { limit: 100, ...q })).items;

beforeEach(() => mockControls.reset());

describe("people search", () => {
  it("lists 30 opted-in adults, never opted-out people or minors", async () => {
    const items = await allPeople("resident");
    expect(items).toHaveLength(30);
    const ids = items.map((p) => p.id);
    expect(ids).not.toContain("u_arjun"); // opted out
    expect(ids).not.toContain("x_ibrahim"); // opted out
    expect(ids).not.toContain("x_jun"); // minor account
    expect(ids).not.toContain("u_rosa"); // staff
    expect(await allPeople("resident", { q: "Jun Chen" })).toHaveLength(0);
    noChildData(await mockApi.directoryPeople(await as("resident"), A, { limit: 100 }));
  });

  it("omits hidden fields and searches only visible ones", async () => {
    const items = await allPeople("resident");
    const meiLin = items.find((p) => p.id === "x_meilin")!;
    expect(meiLin.houseNumber).toBe("12-B");
    const rohan = items.find((p) => p.id === "x_rohan")!;
    expect(rohan.houseNumber).toBe("240");
    const hannah = (await mockApi.directoryPerson(await as("resident"), A, "x_hannah")).person;
    expect("bio" in hannah).toBe(false);
    expect("phone" in hannah).toBe(false);
    // Daniel's phone is hidden, so it can't be found by searching for it.
    expect(await allPeople("resident", { q: "555 0118" })).toHaveLength(0);
    // Digits-only query matches a visible house number exactly.
    expect((await allPeople("resident", { q: "214" })).map((p) => p.id).sort()).toEqual(["u_karim", "u_noor"]);
  });

  it("sorts by house number naturally and pages by 25", async () => {
    const s = await as("resident");
    const first = await mockApi.directoryPeople(s, A, {});
    expect(first.items).toHaveLength(25);
    expect(first.total).toBe(30);
    expect(first.items.slice(0, 4).map((p) => p.houseNumber)).toEqual(["2", "2", "10", "10"]);
    expect((await mockApi.directoryPeople(s, A, { page: 2 })).items).toHaveLength(5);
  });

  it("filters by interest and membership, with facets", async () => {
    const s = await as("resident");
    const res = await mockApi.directoryPeople(s, A, { interest: ["int_cycling"] });
    expect(res.items.map((p) => p.id).sort()).toEqual(["x_viktor", "x_yusuf"]);
    expect(res.facets.interests.some((i) => i.key === "int_cycling")).toBe(true);
    const runners = await mockApi.directoryPeople(s, A, { membership: "group:grp_runners", limit: 100 });
    expect(runners.items.map((p) => p.id).sort()).toEqual(["u_grace", "u_lucas", "u_noor"]);
  });

  it("returns 403 for staff and crew", async () => {
    expect((await err(mockApi.directoryPeople(await as("staff"), A, {}))).status).toBe(403);
    expect((await err(mockApi.directoryPeople(await as("crew"), A, {}))).status).toBe(403);
  });

  it("reflects a privacy change on the next fetch", async () => {
    const s = await as("resident");
    const current = await mockApi.privacySettings(s, A);
    const { etag, ...rest } = current;
    await mockApi.updatePrivacySettings(s, A, { ...rest, directory: "hidden" }, etag);
    const other = await as("admin");
    expect((await allPeople("admin")).map((p) => p.id)).not.toContain("u_noor");
    expect((await err(mockApi.directoryPerson(other, A, "u_noor"))).status).toBe(404);
  });
});

describe("person profile", () => {
  it("404s for opted-out, minor, missing and another camp's person", async () => {
    const s = await as("resident");
    for (const id of ["u_arjun", "x_ibrahim", "x_jun", "nope", "u_ama", "u_eleanor"])
      expect((await err(mockApi.directoryPerson(s, A, id))).status).toBe(404);
  });

  it("shows contacts only when shared, or to members.manage holders", async () => {
    const daniel = (await mockApi.directoryPerson(await as("resident"), A, "u_daniel")).person;
    expect(daniel.email).toBe("daniel.okafor@alder.example");
    expect(daniel.phone).toBeUndefined();
    const forAdmin = (await mockApi.directoryPerson(await as("admin"), A, "u_daniel")).person;
    expect(forAdmin.phone).toBe("+971 55 555 0118");
  });

  it("derives message, introduction and invite flags", async () => {
    const s = await as("resident");
    const fatima = (await mockApi.directoryPerson(s, A, "u_fatima")).viewer;
    expect([fatima.canMessage, fatima.canIntroduce]).toEqual([false, true]);
    const amara = (await mockApi.directoryPerson(s, A, "x_amara")).viewer;
    expect([amara.canMessage, amara.canIntroduce]).toEqual([false, false]);
    const viktor = (await mockApi.directoryPerson(s, A, "x_viktor")).viewer;
    expect(viktor.blocked[0]?.key).toBe("messages.send");
    expect((await mockApi.directoryPerson(s, A, "u_kwame")).viewer.introductionStatus).toBe("pending");
    const hassan = (await mockApi.directoryPerson(s, A, "x_hassan")).viewer;
    expect(hassan.introductionStatus).toBe("declined");
    expect(hassan.introductionRetryAfter).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await mockApi.directoryPerson(s, A, "x_sofia")).viewer.canInvite).toBe(false);
    expect((await mockApi.directoryPerson(s, A, "u_noor")).viewer.isSelf).toBe(true);
    noChildData(await mockApi.directoryPerson(s, A, "u_noor"));
  });

  it("hides invite-only group memberships from non-members", async () => {
    const marta = await mockApi.directoryPerson(await as("admin"), A, "u_marta");
    expect(marta.memberships.map((m) => m.id)).not.toContain("grp_parents");
    const forNoor = await mockApi.directoryPerson(await as("resident"), A, "u_marta");
    expect(forNoor.memberships.map((m) => m.id)).toContain("grp_parents");
  });
});

describe("introductions and invites", () => {
  it("validates, then enforces duplicate, cooldown, off and minor rules", async () => {
    const s = await as("resident");
    expect((await err(mockApi.requestIntroduction(s, A, { toPersonId: "u_fatima", note: "Hi" }))).status).toBe(422);
    const note = "Hello, I'm Noor from House 214 and I'd like to talk about the fair.";
    expect((await mockApi.requestIntroduction(s, A, { toPersonId: "u_fatima", note })).status).toBe("pending");
    expect(await err(mockApi.requestIntroduction(s, A, { toPersonId: "u_fatima", note }))).toEqual({ status: 409, code: "duplicate" });
    expect(await err(mockApi.requestIntroduction(s, A, { toPersonId: "x_hassan", note }))).toEqual({ status: 409, code: "cooldown" });
    expect(await err(mockApi.requestIntroduction(s, A, { toPersonId: "x_amara", note }))).toEqual({
      status: 403,
      code: "introductions_off",
    });
    expect(await err(mockApi.requestIntroduction(s, A, { toPersonId: "x_jun", note }))).toEqual({ status: 403, code: "minor_restricted" });
    expect((await err(mockApi.requestIntroduction(s, A, { toPersonId: "u_ama", note }))).status).toBe(404);
  });

  it("invites within the viewer's targets", async () => {
    const s = await as("resident");
    const targets = (await mockApi.directoryInviteTargets(s, A)).items;
    expect(targets.map((t) => t.id)).toEqual(["grp_parents"]);
    const input = { targetType: "group" as const, targetId: "grp_parents" };
    expect(await err(mockApi.directoryInvite(s, A, "u_marta", input))).toEqual({ status: 409, code: "already_member" });
    expect(await err(mockApi.directoryInvite(s, A, "x_sofia", input))).toEqual({ status: 403, code: "invites_off" });
    expect((await mockApi.directoryInvite(s, A, "x_wei", input)).status).toBe("sent");
    expect(await err(mockApi.directoryInvite(s, A, "x_wei", input))).toEqual({ status: 409, code: "already_invited" });
    expect((await err(mockApi.directoryInvite(s, A, "x_wei", { targetType: "group", targetId: "grp_runners" }))).status).toBe(403);
    expect((await err(mockApi.directoryInvite(s, A, "x_jun", input))).status).toBe(404);
  });
});

describe("households", () => {
  it("lists 20 households in natural order, with opted-out adults as Resident and no child data", async () => {
    const s = await as("resident");
    const res = await mockApi.directoryHouseholds(s, A, { limit: 100 });
    expect(res.total).toBe(20);
    expect(res.items.slice(0, 4).map((h) => h.houseNumber)).toEqual(["2", "10", "12-B", "17"]);
    const h17 = res.items.find((h) => h.houseNumber === "17")!;
    expect(h17.adults).toEqual([{ optedIn: false }]);
    const h12b = res.items.find((h) => h.houseNumber === "12-B")!;
    expect(h12b.adultCount).toBe(2); // minor account not counted
    expect(res.items.every((h) => !("membershipStatus" in h))).toBe(true);
    noChildData(res);
    noChildData(await mockApi.directoryHousehold(s, A, "hh_214"));
    noChildData(await mockApi.directoryHousehold(s, A, "hh_12b"));
  });

  it("shows status and the status filter only to members.manage holders; sorts descending", async () => {
    const admin = await as("admin");
    const pending = await mockApi.directoryHouseholds(admin, A, { status: "pending_verification" });
    expect(pending.items.map((h) => h.houseNumber)).toEqual(["275"]);
    const ignored = await mockApi.directoryHouseholds(await as("resident"), A, { status: "pending_verification" });
    expect(ignored.total).toBe(20);
    expect((await mockApi.directoryHouseholds(admin, A, { sort: "-house" })).items[0]?.houseNumber).toBe("310");
  });

  it("404s for another camp's household", async () => {
    const s = await as("resident");
    expect((await err(mockApi.directoryHousehold(s, A, "hh_b12"))).status).toBe(404);
    expect((await err(mockApi.directoryHouseholdChildren(s, A, "hh_b12"))).status).toBe(404);
    expect((await err(mockApi.directoryHousehold(s, "camp_birch", "hh_b12"))).status).toBe(404);
  });
});

describe("children", () => {
  it("returns only guardian-approved children to camp admins and the children's coordinator (D-045)", async () => {
    for (const key of ["admin", "childrenCoord"]) {
      const viewer = await as(key);
      const hh = await mockApi.directoryHousehold(viewer, A, "hh_214");
      expect(hh.viewer.canViewChildren).toBe(true);
      expect((await mockApi.directoryHouseholdChildren(viewer, A, "hh_214")).items).toEqual([{ id: "ch_layla", firstName: "Layla", age: 9 }]);
      expect((await mockApi.directoryHouseholdChildren(viewer, A, "hh_156")).items).toEqual([]); // none approved
    }
  });

  it("gives other parents an aggregate count only, never names or ages", async () => {
    const parent = await as("chair"); // Marta, a guardian in another household
    const hh = await mockApi.directoryHousehold(parent, A, "hh_214");
    expect(hh.viewer.canViewChildren).toBe(false);
    expect(hh.childCount).toBe(2);
    expect(JSON.stringify(hh)).not.toMatch(/Layla|Omar/);
    expect((await err(mockApi.directoryHouseholdChildren(parent, A, "hh_214"))).status).toBe(403);
  });

  it("is 403 for a viewer without canViewChildren, whatever the household holds", async () => {
    const s = await as("residentNoBus");
    for (const id of ["hh_214", "hh_090"]) {
      expect((await mockApi.directoryHousehold(s, A, id)).viewer.canViewChildren).toBe(false);
      expect((await err(mockApi.directoryHouseholdChildren(s, A, id))).status).toBe(403);
    }
  });

  it("follows the guardian's toggles on the next fetch, and own household sees all", async () => {
    const guardian = await as("resident");
    expect((await mockApi.directoryHouseholdChildren(guardian, A, "hh_214")).items.map((c) => c.firstName)).toEqual(["Layla", "Omar"]);
    const v = await mockApi.childrenVisibility(guardian, A);
    await mockApi.updateChildrenVisibility(
      guardian,
      A,
      [
        { childId: "ch_layla", showName: false, showAge: false },
        { childId: "ch_omar", showName: true, showAge: false },
      ],
      v.etag,
    );
    const viewer = await as("admin");
    expect((await mockApi.directoryHouseholdChildren(viewer, A, "hh_214")).items).toEqual([{ id: "ch_omar", firstName: "Omar" }]);
  });
});

describe("groups", () => {
  it("lists committees and groups, never invite-only groups to non-members", async () => {
    const s = await as("admin");
    const res = await mockApi.directoryGroups(s, A, {});
    const ids = res.items.map((g) => g.id);
    expect(ids).not.toContain("grp_parents");
    expect(ids).not.toContain("com_garden"); // another camp
    expect(res.items.find((g) => g.id === "com_welcome")?.memberCount).toBeUndefined();
    const noor = await mockApi.directoryGroups(await as("resident"), A, {});
    expect(noor.items.find((g) => g.id === "grp_parents")?.viewerStatus).toBe("member");
    expect(noor.items.find((g) => g.id === "grp_book")?.viewerStatus).toBe("pending");
    expect(noor.items.find((g) => g.id === "com_welcome")?.viewerStatus).toBe("invited");
    expect((await mockApi.directoryGroups(s, A, { kind: "committee" })).items.every((g) => g.type === "committee")).toBe(true);
  });
});
