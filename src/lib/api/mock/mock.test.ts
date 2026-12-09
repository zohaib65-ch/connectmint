import { beforeEach, describe, expect, it } from "vitest";
import { buildNav } from "@/lib/permissions/sections";
import { can } from "@/lib/permissions/access";
import { ApiError } from "../errors";
import { mockApi, mockControls } from "./index";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: unknown) => (e instanceof ApiError ? e.status : 500),
  );

beforeEach(() => mockControls.reset());

describe("mock adapter: auth", () => {
  it("rejects calls without a session", async () => {
    expect(await status(mockApi.me({ token: null }))).toBe(401);
  });
  it("signs in with the demo password and rejects a wrong one", async () => {
    const ok = await mockApi.signIn({ email: "noor.haddad@alder.example", password: "collabmint-demo" });
    expect(ok.token).toBeTruthy();
    expect(await status(mockApi.signIn({ email: "noor.haddad@alder.example", password: "nope" }))).toBe(401);
  });
});

describe("mock adapter: tenant isolation (tests 1 and 15)", () => {
  it("lists only the user's own memberships", async () => {
    const memberships = await mockApi.memberships(await as("resident"));
    expect(memberships.map((m) => m.slug)).toEqual(["alder"]);
  });
  it("answers 404 for another camp's slug and id, the same as for a camp that doesn't exist", async () => {
    const session = await as("resident");
    expect(await status(mockApi.campBySlug(session, "birch"))).toBe(404);
    expect(await status(mockApi.campBySlug(session, "no-such-camp"))).toBe(404);
    expect(await status(mockApi.homeSummary(session, "camp_birch"))).toBe(404);
    expect(await status(mockApi.access(session, "camp_birch"))).toBe(404);
  });
});

describe("mock adapter: access and navigation", () => {
  it("gives multi-role users the union of their tools (test 3)", async () => {
    const session = await as("multiRole");
    const access = await mockApi.access(session, "camp_alder");
    expect(can(access, "finance.approve")).toBe(true);
    expect(can(access, "event.create", { type: "committee", id: "com_social" })).toBe(true);
    expect(can(access, "event.create", { type: "committee", id: "com_children" })).toBe(false);
    const nav = buildNav("/c/alder", access, (await mockApi.campBySlug(session, "alder")).features);
    expect(nav.primary.map((i) => i.label)).toEqual(["Home", "Explore", "Calendar", "Messages", "My Account"]);
    expect(nav.tools.flatMap((g) => g.items.map((i) => i.label))).toContain("Finance");
  });
  it("hides bus duty from households without school-age children (test 21)", async () => {
    const session = await as("residentNoBus");
    const access = await mockApi.access(session, "camp_alder");
    const nav = buildNav("/c/alder", access, (await mockApi.campBySlug(session, "alder")).features);
    expect(nav.tools.flatMap((g) => g.items.map((i) => i.label))).not.toContain("Bus duty");
  });
  it("delivers bus topics only to bus participants (test 29)", async () => {
    await mockApi.homeSummary(await as("resident"), "camp_alder");
    const noBus = await mockApi.realtimeEvents(await as("residentNoBus"), "camp_alder", null);
    expect(noBus.events.some((e) => e.topic.startsWith("bus:"))).toBe(false);
  });
});

describe("mock adapter: home and notifications", () => {
  it("puts urgent notices first and returns aggregate headcount only", async () => {
    const summary = await mockApi.homeSummary(await as("resident"), "camp_alder");
    expect(summary.notices[0]?.kind).toBe("urgent");
    expect(summary.headcount).toMatchObject({ households: 8 });
    expect(JSON.stringify(summary)).not.toContain("Layla");
  });
  it("marks notifications read for this user only", async () => {
    const noor = await as("resident");
    const before = await mockApi.notifications(noor, "camp_alder");
    const after = await mockApi.markNotificationsRead(noor, "camp_alder", "all");
    expect(before.unreadCount).toBeGreaterThan(0);
    expect(after.unreadCount).toBe(0);
    expect((await mockApi.notifications(await as("volunteerA"), "camp_alder")).unreadCount).toBeGreaterThan(0);
  });
});

describe("mock adapter: uploads", () => {
  it("rejects disallowed types and requires the file before completing", async () => {
    const session = await as("resident");
    expect(
      await status(
        mockApi.createUpload(session, "camp_alder", {
          purpose: "receipt",
          fileName: "a.exe",
          contentType: "application/x-msdownload",
          size: 10,
          sha256: "x",
        }),
      ),
    ).toBe(422);
    const ticket = await mockApi.createUpload(session, "camp_alder", {
      purpose: "receipt",
      fileName: "r.pdf",
      contentType: "application/pdf",
      size: 10,
      sha256: "x",
    });
    expect(await status(mockApi.completeUpload(session, "camp_alder", ticket.uploadId))).toBe(409);
    mockControls.recordUpload(ticket.uploadId, 10);
    expect((await mockApi.completeUpload(session, "camp_alder", ticket.uploadId)).status).toBe("ready");
  });
  it("returns the uploaded image as a data URL so screens can show it", async () => {
    const session = await as("resident");
    const ticket = await mockApi.createUpload(session, "camp_alder", {
      purpose: "avatar",
      fileName: "me.png",
      contentType: "image/png",
      size: 4,
      sha256: "x",
    });
    expect(ticket.putUrl.startsWith("mock-upload:")).toBe(true);
    mockControls.recordUpload(ticket.uploadId, 4, "data:image/png;base64,iVBO");
    expect((await mockApi.completeUpload(session, "camp_alder", ticket.uploadId)).url).toBe("data:image/png;base64,iVBO");
  });
});

describe("mock controls", () => {
  it("lists the seeded test accounts with their camp", () => {
    const accounts = mockControls.demoAccounts();
    expect(accounts.find((a) => a.key === "residentB")?.campSlug).toBe("birch");
    expect(accounts.length).toBeGreaterThanOrEqual(12);
  });
});
