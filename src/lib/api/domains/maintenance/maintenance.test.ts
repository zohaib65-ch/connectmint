import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";
import type { MaintenanceRequest } from "./types";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: unknown) => (e instanceof ApiError ? `${e.status} ${e.problem.code}` : "error"),
  );
const A = "camp_alder";
const anyTime = { anyTime: true, slots: [] };

beforeEach(() => mockControls.reset());

describe("maintenance requests", () => {
  it("lists only the household's requests with tab counts and Load more", async () => {
    const s = await as("resident");
    const open = await mockApi.maintenanceRequests(s, A, { scope: "household", queue: "open" });
    expect(open.items.every((r) => r.requester.houseNumber === "214")).toBe(true);
    expect(new Set(open.items.map((r) => r.status))).toEqual(
      new Set(["submitted", "assigned", "in_progress", "awaiting_parts_or_access", "reopened"]),
    );
    expect(open.items.some((r) => r.overdue)).toBe(true);
    expect(open.items[0]?.priority).toBeUndefined();
    const done = await mockApi.maintenanceRequests(s, A, { scope: "household", queue: "completed" });
    expect(done.nextCursor).not.toBeNull();
    expect(done.counts?.cancelled).toBe(1);
  });

  it("denies other scopes and other households", async () => {
    const resident = await as("resident");
    expect(await code(mockApi.maintenanceRequests(resident, A, { scope: "all" }))).toBe("403 forbidden");
    expect(await code(mockApi.maintenanceRequest(resident, A, "mnt_1043"))).toBe("404 not_found");
    const staff = await as("staff");
    expect(await code(mockApi.maintenanceRequests(staff, A, { scope: "household" }))).toBe("403 forbidden");
    const other = await as("residentB");
    expect(await code(mockApi.maintenanceRequest(other, A, "mnt_1042"))).toBe("404 not_found");
  });

  it("gives crew a projection without the requester's full name and only assigned jobs", async () => {
    const crew = await as("crew");
    const jobs = await mockApi.maintenanceRequests(crew, A, { scope: "assigned", queue: "open" });
    expect(jobs.items.length).toBeGreaterThan(0);
    for (const j of jobs.items) expect(j.requester.name).toBeUndefined();
    expect(await code(mockApi.maintenanceRequest(crew, A, "mnt_1043"))).toBe("404 not_found");
    expect(await code(mockApi.maintenanceMessages(await as("resident"), A, "mnt_1042", "internal"))).toBe("403 forbidden");
  });

  it("submits a request, routes emails and logs a confirmation", async () => {
    const s = await as("resident");
    const created = (await mockApi.createMaintenanceRequest(
      s,
      A,
      {
        categoryId: "cat_plumbing",
        description: "Shower drain is blocked again.",
        location: { type: "house" },
        urgency: "normal",
        photoUploadIds: [],
        accessTimes: anyTime,
        someoneHome: true,
      },
      "key-1",
    )) as MaintenanceRequest;
    expect(created.reference).toMatch(/^MR-\d+$/);
    const again = await mockApi.createMaintenanceRequest(
      s,
      A,
      {
        categoryId: "cat_plumbing",
        description: "Shower drain is blocked again.",
        location: { type: "house" },
        urgency: "normal",
        photoUploadIds: [],
        accessTimes: anyTime,
        someoneHome: true,
      },
      "key-1",
    );
    expect((again as MaintenanceRequest).id).toBe(created.id);
    const admin = await as("admin");
    const log = await mockApi.routingDeliveries(admin, A, { requestId: created.id });
    expect(log.items.map((d) => d.type)).toContain("confirmation");
    expect(log.items.some((d) => d.status === "skipped_unverified")).toBe(true);
    expect(log.items.find((d) => d.type === "confirmation")?.status).toBe("queued");
  });

  it("rejects likely access codes and rate limits quick submissions", async () => {
    const s = await as("resident");
    const base = {
      categoryId: "cat_general",
      location: { type: "house" as const },
      urgency: "low" as const,
      photoUploadIds: [],
      accessTimes: anyTime,
      someoneHome: true,
    };
    expect(
      await code(
        mockApi.createMaintenanceRequest(
          s,
          A,
          { ...base, description: "Cupboard door hinge broke.", accessNotes: "Gate code is 4471" },
          "k0",
        ),
      ),
    ).toBe("422 possible_access_code");
    for (let i = 1; i <= 5; i += 1)
      await mockApi.createMaintenanceRequest(s, A, { ...base, description: `Cupboard door hinge broke ${i}.` }, `k${i}`);
    expect(await code(mockApi.createMaintenanceRequest(s, A, { ...base, description: "Cupboard door hinge broke 6." }, "k6"))).toBe(
      "429 rate_limited",
    );
  });

  it("enforces transitions, notes and versions for crew", async () => {
    const crew = await as("crew");
    const job = await mockApi.maintenanceRequest(crew, A, "mnt_1042");
    expect(job.allowedTransitions).toEqual(["in_progress"]);
    expect(await code(mockApi.updateMaintenanceStatus(crew, A, "mnt_1042", { to: "completed", photoUploadIds: [] }, job.version))).toBe(
      "409 invalid_transition",
    );
    const started = await mockApi.updateMaintenanceStatus(crew, A, "mnt_1042", { to: "in_progress", photoUploadIds: [] }, job.version);
    expect(started.request.status).toBe("in_progress");
    expect(
      await code(mockApi.updateMaintenanceStatus(crew, A, "mnt_1042", { to: "completed", photoUploadIds: [] }, started.request.version)),
    ).toBe("422 note_required");
    expect(
      await code(mockApi.updateMaintenanceStatus(crew, A, "mnt_1042", { to: "completed", note: "Done", photoUploadIds: [] }, job.version)),
    ).toBe("412 version_mismatch");
  });

  it("simulates a reassignment by another coordinator on the next write", async () => {
    const crew = await as("crew");
    const job = await mockApi.maintenanceRequest(crew, A, "mnt_1036");
    expect(await code(mockApi.updateMaintenanceStatus(crew, A, "mnt_1036", { to: "in_progress", photoUploadIds: [] }, job.version))).toBe(
      "412 version_mismatch",
    );
    expect(await code(mockApi.maintenanceRequest(crew, A, "mnt_1036"))).toBe("404 not_found");
  });

  it("applies the reopen window and bulk assignment failures", async () => {
    const resident = await as("resident");
    const inside = await mockApi.maintenanceRequest(resident, A, "mnt_1038");
    expect(inside.allowedActions).toContain("reopen");
    const outside = await mockApi.maintenanceRequest(resident, A, "mnt_1030");
    expect(outside.allowedActions).not.toContain("reopen");
    expect(await code(mockApi.reopenMaintenanceRequest(resident, A, "mnt_1030", "Still dripping onto the floor.", outside.version))).toBe(
      "409 reopen_window_closed",
    );
    const admin = await as("admin");
    const a = await mockApi.maintenanceRequest(admin, A, "mnt_1043");
    const closed = await mockApi.maintenanceRequest(admin, A, "mnt_1032");
    const res = await mockApi.bulkAssignMaintenance(admin, A, {
      assigneeId: "crw_omar",
      items: [
        { requestId: a.id, version: a.version },
        { requestId: closed.id, version: closed.version },
      ],
    });
    expect(res.results.map((r) => r.ok)).toEqual([true, false]);
    expect(res.results[1]?.detail).toBe("MR-1032 was closed by the resident");
    expect(await code(mockApi.assignMaintenanceRequest(admin, A, "mnt_1033", { assigneeId: "crw_hassan" }, 3))).toBe(
      "409 assignee_inactive",
    );
  });
});

describe("routing and deep links", () => {
  it("keeps the default rule last and locked", async () => {
    const admin = await as("admin");
    const { items, version } = await mockApi.routingRules(admin, A);
    expect(items.at(-1)?.isDefault).toBe(true);
    expect(await code(mockApi.deleteRoutingRule(admin, A, items.at(-1)!.id, items.at(-1)!.version))).toBe("409 default_rule_locked");
    const reordered = await mockApi.reorderRoutingRules(admin, A, [items[1]!.id, items[0]!.id, items[2]!.id], version);
    expect(reordered.items[0]?.id).toBe(items[1]?.id);
    expect(await code(mockApi.reorderRoutingRules(admin, A, [items[0]!.id, items[1]!.id, items[2]!.id], version))).toBe(
      "412 version_mismatch",
    );
    expect(await code(mockApi.routingRules(await as("resident"), A))).toBe("403 forbidden");
  });

  it("verifies a recipient through the public link", async () => {
    const anon = { token: null };
    const link = await mockApi.maintenanceLink(anon, "verify-sam");
    expect(link.email).toBe("s•••@example.com");
    await mockApi.confirmMaintenanceLink(anon, "verify-sam");
    expect(await code(mockApi.maintenanceLink(anon, "verify-sam"))).toBe("409 link_used");
    expect(await code(mockApi.maintenanceLink(anon, "req-expired"))).toBe("410 link_expired");
    expect(await code(mockApi.maintenanceLink(anon, "nope"))).toBe("404 not_found");
    const admin = await as("admin");
    const recipients = await mockApi.routingRecipients(admin, A);
    expect(recipients.items.find((r) => r.id === "rcp_sam")?.status).toBe("verified");
  });

  it("resolves request links by audience", async () => {
    expect((await mockApi.maintenanceLink({ token: null }, "req-noor-1042")).signInReference).toBe("MR-1042");
    expect((await mockApi.maintenanceLink(await as("resident"), "req-noor-1042")).redirect?.requestId).toBe("mnt_1042");
    expect(await code(mockApi.maintenanceLink(await as("residentB"), "req-noor-1042"))).toBe("403 forbidden");
    const ext = await mockApi.maintenanceLink({ token: null }, "ext-1039");
    expect(ext.request?.reference).toBe("MR-1039");
    expect(JSON.stringify(ext)).not.toContain("Arjun");
    await mockApi.acknowledgeMaintenanceLink({ token: null }, "ext-1039");
    expect(await code(mockApi.acknowledgeMaintenanceLink({ token: null }, "ext-1039"))).toBe("409 already_acknowledged");
  });
});
