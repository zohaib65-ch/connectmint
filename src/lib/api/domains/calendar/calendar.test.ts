import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: unknown) => (e instanceof ApiError ? e.status : 500),
  );
const today = localDateInZone(new Date(), "Asia/Dubai");
const range = { from: today, to: addDaysToLocalDate(today, 20) };

beforeEach(() => mockControls.reset());

describe("calendar feed", () => {
  it("shows a volunteer three bus shifts and hides shifts from non-bus residents (test 21)", async () => {
    const karim = await mockApi.calendar(await as("volunteerA"), "camp_alder", range);
    expect(karim.items.filter((i) => i.kind === "bus_shift")).toHaveLength(3);
    const priya = await mockApi.calendar(await as("residentNoBus"), "camp_alder", range);
    expect(priya.items.some((i) => i.kind === "bus_shift")).toBe(false);
  });
  it("includes school holidays, RSVPs, bookings and household tasks for a bus household", async () => {
    const noor = await mockApi.calendar(await as("resident"), "camp_alder", range);
    const kinds = new Set(noor.items.map((i) => i.kind));
    for (const k of ["rsvp", "school", "booking", "household_task", "meeting"]) expect(kinds.has(k as never)).toBe(true);
    expect(noor.items.some((i) => i.holiday && i.allDay)).toBe(true);
    expect(JSON.stringify(noor)).not.toContain("Layla");
  });
  it("filters by kind and rejects ranges over 42 days", async () => {
    const s = await as("resident");
    const only = await mockApi.calendar(s, "camp_alder", { ...range, kinds: ["school"] });
    expect(only.items.every((i) => i.kind === "school")).toBe(true);
    expect(await status(mockApi.calendar(s, "camp_alder", { from: today, to: addDaysToLocalDate(today, 42) }))).toBe(422);
    expect(await status(mockApi.calendar(s, "camp_birch", range))).toBe(404);
  });
});

describe("explore", () => {
  it("mirrors the nav: multi-role users get finance tools, non-bus residents get no bus tool", async () => {
    const daniel = await mockApi.explore(await as("multiRole"), "camp_alder");
    expect(daniel.sections.some((s) => s.tools.some((t) => t.key === "finance"))).toBe(true);
    const priya = await mockApi.explore(await as("residentNoBus"), "camp_alder");
    expect(priya.sections.some((s) => s.tools.some((t) => t.key === "bus"))).toBe(false);
  });
});

describe("notices and notifications", () => {
  it("orders notices and hides a Bus 2 notice from a non-bus resident (404)", async () => {
    const noor = await as("resident");
    const items = (await mockApi.notices(noor, "camp_alder")).items;
    expect(items[0]?.kind).toBe("urgent");
    expect(items.some((n) => n.id === "ntc_bus2")).toBe(true);
    expect(await status(mockApi.noticeById(await as("residentNoBus"), "camp_alder", "ntc_bus2"))).toBe(404);
    expect(await status(mockApi.noticeById(noor, "camp_alder", "ntc_bins"))).toBe(404);
  });
  it("records an RSVP, replays the idempotency key and closes after the deadline", async () => {
    const noor = await as("resident");
    const r = await mockApi.rsvpNotice(noor, "camp_alder", "ntc_quiz", "going", "key-123456");
    expect(r.goingCount).toBe(24);
    expect((await mockApi.rsvpNotice(noor, "camp_alder", "ntc_quiz", "going", "key-123456")).respondedAt).toBe(r.respondedAt);
    expect(await status(mockApi.rsvpNotice(noor, "camp_alder", "ntc_parking", "going", "key-abcdefg"))).toBe(409);
  });
  it("gives Noor 30 notifications with 6 unread, pages them and refuses to mute a bus emergency", async () => {
    const noor = await as("resident");
    const first = await mockApi.notifications(noor, "camp_alder");
    expect(first.unreadCount).toBe(6);
    expect(first.items).toHaveLength(20);
    const second = await mockApi.notifications(noor, "camp_alder", "all", first.nextCursor);
    expect(first.items.length + second.items.length).toBe(30);
    expect(second.nextCursor).toBeNull();
    expect((await mockApi.notifications(noor, "camp_alder", "urgent")).items).toHaveLength(2);
    expect(await status(mockApi.muteNotifications(noor, "camp_alder", { notificationId: "nx_02", duration: "8h" }))).toBe(409);
    expect((await mockApi.muteNotifications(noor, "camp_alder", { notificationId: "nx_03", duration: "1w" })).label).toBe("Spring fair");
  });
});
