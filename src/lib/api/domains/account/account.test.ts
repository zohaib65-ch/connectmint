import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const fail = (p: Promise<unknown>) =>
  p.then(
    () => ({ status: 200, code: "ok" }),
    (e: unknown) => (e instanceof ApiError ? { status: e.status, code: e.problem.code } : { status: 500, code: "unknown" }),
  );

beforeEach(() => mockControls.reset());

describe("profile", () => {
  it("validates and saves the global profile; the name reaches GET /me", async () => {
    const s = await as("resident");
    expect((await fail(mockApi.updateProfile(s, "camp_alder", { name: "N", phone: "12" }))).status).toBe(422);
    const saved = await mockApi.updateProfile(s, "camp_alder", { name: "Noor H. Haddad", phone: "+971 50 000 1111", bio: "Hi" });
    expect(saved.bio).toBe("Hi");
    expect((await mockApi.me(s)).name).toBe("Noor H. Haddad");
  });
});

describe("notification preferences", () => {
  it("returns Bus duty only for bus households and keeps urgent locked", async () => {
    const bus = await mockApi.notificationPreferences(await as("resident"), "camp_alder");
    const noBus = await mockApi.notificationPreferences(await as("residentNoBus"), "camp_alder");
    expect(bus.categories.some((c) => c.key === "bus")).toBe(true);
    expect(noBus.categories.some((c) => c.key === "bus")).toBe(false);
    const s = await as("resident");
    const saved = await mockApi.updateNotificationPreferences(
      s,
      "camp_alder",
      { categories: bus.categories.map((c) => ({ ...c, inApp: false, push: false })), quietHours: bus.quietHours },
      bus.etag,
    );
    const urgent = saved.categories.find((c) => c.key === "urgent")!;
    expect([urgent.inApp, urgent.push]).toEqual([true, true]);
    expect(
      (await fail(mockApi.updateNotificationPreferences(s, "camp_alder", { categories: [], quietHours: bus.quietHours }, bus.etag))).status,
    ).toBe(412);
  });
  it("rejects equal quiet hours", async () => {
    const s = await as("resident");
    const p = await mockApi.notificationPreferences(s, "camp_alder");
    const r = await fail(
      mockApi.updateNotificationPreferences(
        s,
        "camp_alder",
        { categories: [], quietHours: { enabled: true, from: "22:00", to: "22:00" } },
        p.etag,
      ),
    );
    expect(r.status).toBe(422);
  });
  it("lists two mutes, one timed, and unmutes", async () => {
    const s = await as("resident");
    const mutes = await mockApi.mutes(s, "camp_alder");
    expect(mutes.length).toBe(2);
    expect(mutes.filter((m) => m.until).length).toBe(1);
    await mockApi.unmute(s, "camp_alder", mutes[0]!.id);
    expect((await mockApi.mutes(s, "camp_alder")).length).toBe(1);
  });
});

describe("household", () => {
  it("returns adults only and denies roles without a household", async () => {
    const h = await mockApi.myHousehold(await as("resident"), "camp_alder");
    expect(h.members.map((m) => m.name)).toEqual(["Noor Haddad", "Karim Haddad"]);
    expect(JSON.stringify(h)).not.toContain("Layla");
    const crew = { token: "mock.u_ravi" };
    expect((await fail(mockApi.myHousehold(crew, "camp_alder"))).status).toBe(403);
  });
  it("creates, deduplicates, replays and withdraws corrections", async () => {
    const s = await as("resident");
    const items = await mockApi.householdCorrections(s, "camp_alder");
    expect(items.map((c) => c.status).sort()).toEqual(["approved", "open", "open", "rejected"]);
    expect(
      (await fail(mockApi.requestCorrection(s, "camp_alder", { field: "phone", memberId: "u_karim", requestedValue: "+971 50 1" }, "k0")))
        .code,
    ).toBe("duplicate");
    const created = await mockApi.requestCorrection(s, "camp_alder", { field: "house_number", requestedValue: "216" }, "k1");
    const again = await mockApi.requestCorrection(s, "camp_alder", { field: "house_number", requestedValue: "216" }, "k1");
    expect(again.id).toBe(created.id);
    await mockApi.withdrawCorrection(s, "camp_alder", created.id);
    expect((await fail(mockApi.withdrawCorrection(s, "camp_alder", "cor_4"))).code).toBe("already_decided");
  });
});

describe("security and communities", () => {
  it("rejects a wrong current password and signs out other sessions on change", async () => {
    const s = await as("resident");
    expect((await fail(mockApi.changePassword(s, { currentPassword: "nope", newPassword: "a-long-new-password" }))).code).toBe(
      "invalid_password",
    );
    expect((await mockApi.authSessions(s)).length).toBe(3);
    await mockApi.changePassword(s, { currentPassword: "connectmint-demo", newPassword: "a-long-new-password" });
    expect((await mockApi.authSessions(s)).length).toBe(1);
  });
  it("blocks the only camp admin from leaving", async () => {
    expect((await fail(mockApi.leaveCommunity(await as("admin"), "camp_alder"))).code).toBe("last_admin");
    expect((await fail(mockApi.leaveCommunity(await as("resident"), "camp_birch"))).status).toBe(404);
  });
});
