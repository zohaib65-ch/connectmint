import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockControls } from "../../mock";
import { store } from "../../mock/store";
import { tokenFor } from "../../mock/core";
import { setupMock as api } from "./mock";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: unknown) => (e instanceof ApiError ? e.status : 500),
  );
const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: unknown) => (e instanceof ApiError ? e.problem.code : "error"),
  );

/** A verified person with no camp, added to the store for the test (no such demo account exists yet). */
function newcomer() {
  store().people.push({
    id: "u_test_new",
    name: "Leila Rahimi",
    email: "leila.rahimi@example.com",
    memberships: [],
    directoryVisible: false,
  });
  return { token: tokenFor("u_test_new") };
}

const createInput = (slug: string, planKey: "starter" | "plus" | "enterprise" = "plus") => ({
  name: "Palm Grove",
  slug,
  timeZone: "Asia/Dubai",
  currency: "AED",
  locale: "en-GB",
  planKey,
  billingCycle: "monthly" as const,
});

beforeEach(() => mockControls.reset());

describe("SET-01 plans and camp creation", () => {
  it("lists four plans with a 30-day trial on self-serve plans", async () => {
    const plans = await api.plans(await as("admin"));
    expect(plans.map((p) => p.key)).toEqual(["starter", "plus", "premium", "enterprise"]);
    expect(plans.filter((p) => p.selfServe).every((p) => p.trialDays === 30 && p.prices.length === 2)).toBe(true);
    expect(plans.find((p) => p.key === "enterprise")?.contactUrl).toBeTruthy();
  });

  it("reports palm-grove as taken with a suggestion and rejects invalid slugs", async () => {
    const s = await as("admin");
    expect(await api.slugAvailability(s, "palm-grove")).toEqual({ slug: "palm-grove", available: false, suggestion: "palm-grove-2" });
    expect((await api.slugAvailability(s, "cedar-park")).available).toBe(true);
    expect(await code(api.slugAvailability(s, "9bad"))).toBe("invalid_slug");
  });

  it("refuses users who already belong to a camp (403 camp_limit_reached)", async () => {
    expect(await code(api.createCamp(await as("resident"), createInput("cedar-park")))).toBe("camp_limit_reached");
  });

  it("creates a draft camp for a newcomer, who becomes its admin; slug and plan rules apply", async () => {
    const s = newcomer();
    expect(await code(api.createCamp(s, createInput("palm-grove")))).toBe("slug_taken");
    expect(await code(api.createCamp(s, createInput("cedar-park", "enterprise")))).toBe("plan_not_self_serve");
    const created = await api.createCamp(s, createInput("cedar-park"));
    expect(created.status).toBe("draft");
    const state = await api.setupState(s, created.campId);
    expect(state.status).toBe("draft");
    // A new camp has no description or contact email, so publishing is blocked.
    expect(state.requirements.filter((r) => r.required && !r.met).map((r) => r.key)).toEqual(["profile_name", "contact_email"]);
    expect(await code(api.publishCamp(s, created.campId, "k1"))).toBe("setup_incomplete");
  });
});

describe("SET-02..05 setup", () => {
  it("is admin only", async () => {
    expect(await status(api.setupState(await as("resident"), "camp_alder"))).toBe(403);
    expect(await status(api.setupState(await as("admin"), "camp_birch"))).toBe(404);
  });

  it("darkens a light brand colour for this camp only and rejects an infected logo", async () => {
    const s = await as("admin");
    const b = await api.setupBranding(s, "camp_alder");
    const saved = await api.setupUpdateBranding(s, "camp_alder", { brandColor: "#A8E6CF" }, b.version);
    expect(saved.adjustedBrandColor).not.toBe("#A8E6CF");
    expect(store().camps.find((c) => c.id === "camp_birch")?.brandColor).toBe("#2563A8");
    store().uploads.set("upl_bad", {
      campId: "camp_alder",
      fileName: "infected-logo.png",
      contentType: "image/png",
      size: 10,
      received: 10,
      status: "ready",
    });
    expect(await code(api.setupUpdateBranding(s, "camp_alder", { brandColor: "#1F6B5C", logoUploadId: "upl_bad" }, saved.version))).toBe(
      "upload_rejected",
    );
  });

  it("answers 412 for a stale profile version", async () => {
    const s = await as("admin");
    const p = await api.campProfile(s, "camp_alder");
    const { version, ...input } = p;
    await api.updateCampProfile(s, "camp_alder", input, version);
    expect(await status(api.updateCampProfile(s, "camp_alder", input, version))).toBe(412);
  });

  it("covers structure scenarios: duplicate facility, custom policy on Plus, duplicate committee", async () => {
    const s = await as("admin");
    expect(await code(api.setupAddFacility(s, "camp_alder", { name: "Lagoon pool", type: "pool", capacity: 20 }))).toBe("name_taken");
    expect(
      await status(
        api.setupAddPolicy(s, "camp_alder", { title: "Our rules", category: "custom", body: "x".repeat(30), effectiveDate: "2027-01-01" }),
      ),
    ).toBe(423);
    const st = await api.setupState(s, "camp_alder");
    expect(st.counts).toMatchObject({ facilities: 1, plannedCommittees: 2, policies: 0 });
    const dup = [...st.structure.plannedCommittees, { name: "social committee", type: "social" as const, visibility: "public" as const }];
    expect(await code(api.updatePlannedCommittees(s, "camp_alder", dup, st.version))).toBe("duplicate_name");
  });

  it("locks Plus sections on a Starter camp", async () => {
    const s = newcomer();
    const { campId } = await api.createCamp(s, createInput("cedar-park", "starter"));
    expect(await status(api.setupAddFacility(s, campId, { name: "Pool", type: "pool", capacity: 10 }))).toBe(423);
    expect(await status(api.setupSchool(s, campId))).toBe(423);
  });

  it("holds invitations while draft, sends admins at once, skips duplicates and rejects unknown houses", async () => {
    const s = await as("admin");
    const r = await api.setupInvite(s, "camp_alder", {
      invites: [
        { email: "new.person@alder.example", role: "resident", houseNumber: "214" },
        { email: "lina.sabbagh@alder.example", role: "resident", houseNumber: "214" },
        { email: "noor.haddad@alder.example", role: "resident", houseNumber: "214" },
        { email: "co.admin@alder.example", role: "camp_admin" },
      ],
    });
    expect(r.created.map((i) => i.status)).toEqual(["held", "sent"]);
    expect(r.skipped.map((x) => x.code)).toEqual(["already_invited", "already_member"]);
    expect(
      await code(api.setupInvite(s, "camp_alder", { invites: [{ email: "x@alder.example", role: "resident", houseNumber: "999" }] })),
    ).toBe("validation_failed");
  });

  it("publishes once, replays the same key, then answers already_published", async () => {
    const s = await as("admin");
    const first = await api.publishCamp(s, "camp_alder", "key-1");
    expect(first).toMatchObject({ status: "published", invitationsSent: 3, codesActivated: 1 });
    expect(await api.publishCamp(s, "camp_alder", "key-1")).toEqual(first);
    expect(await code(api.publishCamp(s, "camp_alder", "key-2"))).toBe("already_published");
    expect(await code(api.publishCamp(await as("adminB"), "camp_birch", "key-3"))).toBe("already_published");
  });

  it("fails once with 503 for a retry camp and succeeds with the same key", async () => {
    const s = newcomer();
    const { campId } = await api.createCamp(s, createInput("retry-grove"));
    const p = await api.campProfile(s, campId);
    await api.updateCampProfile(
      s,
      campId,
      { displayName: "Retry Grove", tagline: "A test community for retries.", contactEmail: "office@retry.example" },
      p.version,
    );
    expect(await status(api.publishCamp(s, campId, "same"))).toBe(503);
    expect((await api.publishCamp(s, campId, "same")).status).toBe("published");
  });
});

describe("ONB onboarding", () => {
  it("starts pending for a first sign-in and refuses skipping required steps", async () => {
    const s = await as("firstSignIn");
    expect((await api.onboardingState(s, "camp_alder")).steps.household).toBe("pending");
    expect(await code(api.updateOnboardingStep(s, "camp_alder", { step: "privacy", status: "skipped" }))).toBe("step_required");
    await api.updateOnboardingStep(s, "camp_alder", { step: "household", status: "complete" });
    const done = await api.updateOnboardingStep(s, "camp_alder", { step: "privacy", status: "complete" });
    expect(done.completedAt).toBeTruthy();
    expect(await status(api.onboardingState(await as("crew"), "camp_alder"))).toBe(403);
  });

  it("shows children only to guardians and confirms with a version (412 when stale)", async () => {
    const h = await api.onboardingHousehold(await as("resident"), "camp_alder");
    expect(h.hasChildren).toBe(true);
    expect(h.members.map((m) => m.name)).toEqual(["Noor Haddad", "Karim Haddad"]);
    expect(JSON.stringify(h)).not.toContain("Layla");
    expect((await api.onboardingHousehold(await as("residentNoBus"), "camp_alder")).hasChildren).toBe(false);
    const s = await as("resident");
    expect(await status(api.confirmHousehold(s, "camp_alder", h.version + 1))).toBe(412);
    expect((await api.confirmHousehold(s, "camp_alder", h.version)).confirmedAt).toBeTruthy();
  });

  it("lists open corrections and refuses a duplicate", async () => {
    const s = await as("volunteerA");
    expect(await api.onboardingCorrections(s, "camp_alder")).toHaveLength(1);
    expect(await code(api.onboardingRequestCorrection(s, "camp_alder", { field: "phone", note: "Again" }))).toBe("duplicate");
  });

  it("has 8 checklist items with 3 done; only manual items can be marked done", async () => {
    const s = await as("resident");
    const c = await api.welcomeChecklist(s, "camp_alder");
    expect([c.total, c.doneCount, c.items.filter((i) => i.manual).length]).toEqual([8, 3, 1]);
    expect(await code(api.completeWelcomeItem(s, "camp_alder", "map"))).toBe("not_manual");
    expect((await api.completeWelcomeItem(s, "camp_alder", "access_card")).doneCount).toBe(4);
    const admin = await api.welcomeChecklist(await as("admin"), "camp_alder");
    expect(admin.doneCount).toBe(admin.total);
  });
});
