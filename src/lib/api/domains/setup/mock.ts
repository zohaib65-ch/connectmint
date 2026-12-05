import { BRAND } from "@/lib/brand-colors";
import "server-only";
import { mockUploadUrl } from "../../mock/uploads";
import type { PlanKey } from "@/lib/entitlements/plans";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { ensureContrast, isHexColor } from "@/lib/format/color";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay, personFrom } from "../../mock/core";
import { store } from "../../mock/store";
import type { SetupApi } from "./contract";
import {
  checklistTemplate,
  doneOnboarding,
  pendingOnboarding,
  planCatalog,
  seedChecklistDone,
  seedCorrections,
  seedSetups,
  takenSlugs,
} from "@/demo-data/setup";
import type {
  CampProfile,
  EnrollmentCode,
  FinanceSettings,
  HouseholdCorrection,
  Invitation,
  OnboardingState,
  OnboardingStepKey,
  OnboardingStepStatus,
  PlannedCommittee,
  PublishResult,
  SchoolProfile,
  SetupBranding,
  SetupFacility,
  SetupPolicy,
  SetupRequirement,
  SetupState,
  SetupStepKey,
  SetupStepStatus,
  WelcomeChecklist,
} from "./types";

type CampSetup = {
  status: "draft" | "published";
  publishedAt?: string;
  trialEndsAt: string;
  steps: Record<SetupStepKey, SetupStepStatus>;
  facilities: SetupFacility[];
  plannedCommittees: PlannedCommittee[];
  policies: SetupPolicy[];
  profile: CampProfile;
  branding: SetupBranding;
  school: SchoolProfile;
  finance: FinanceSettings;
  invitations: Invitation[];
  codes: EnrollmentCode[];
  version: number;
  failPublishOnce: boolean;
  publishResults: Map<string, PublishResult>;
};

const blankSetup = (name: string, brandColor: string, trialEndsAt: string): CampSetup => ({
  status: "draft",
  trialEndsAt,
  steps: { brand: "not_started", structure: "not_started", invite: "not_started" },
  facilities: [],
  plannedCommittees: [],
  policies: [],
  profile: { displayName: name, tagline: "", contactEmail: "", version: 1 },
  branding: { brandColor, adjustedBrandColor: ensureContrast(brandColor).color, version: 1 },
  school: { schools: [], version: 1 },
  finance: { prohibitSelfApproval: true, requireReceipts: true, version: 1 },
  invitations: [],
  codes: [],
  version: 1,
  failPublishOnce: false,
  publishResults: new Map(),
});

const db = defineDomainStore("setup", () => {
  const camps = new Map<string, CampSetup>();
  for (const camp of store().camps) {
    const seed = seedSetups[camp.id];
    const base = blankSetup(camp.name, camp.brandColor, seed?.trialEndsAt ?? new Date().toISOString());
    if (seed) {
      Object.assign(base, {
        status: seed.status,
        publishedAt: seed.publishedAt,
        steps: { ...seed.steps },
        facilities: structuredClone(seed.facilities),
        plannedCommittees: structuredClone(seed.plannedCommittees),
        profile: { ...structuredClone(seed.profile), version: 1 },
        invitations: structuredClone(seed.invitations),
        codes: structuredClone(seed.codes),
      });
    }
    camps.set(camp.id, base);
  }
  const onboarding = new Map<string, { steps: Record<OnboardingStepKey, OnboardingStepStatus>; completedAt?: string }>();
  for (const key of pendingOnboarding) onboarding.set(key, { steps: { household: "pending", privacy: "pending", interests: "pending" } });
  return {
    camps,
    onboarding,
    householdVersions: new Map<string, number>(),
    confirmations: new Map<string, string>(),
    corrections: new Map(Object.entries(structuredClone(seedCorrections))),
    checklist: new Map(Object.entries(structuredClone(seedChecklistDone)).map(([k, v]) => [k, new Map(Object.entries(v))])),
    dismissed: new Set<string>(),
  };
});

/** Exported for other mocks (HOME-01 setup card, ADM-01 overview): the draft/published state of a camp. */
export function setupStatusOf(campId: string): "draft" | "published" {
  return db().camps.get(campId)?.status ?? "published";
}

const id = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
const stale = (detail = "Another admin changed this while you were editing. Review the latest version and save again.") =>
  problem(412, "version_mismatch", "Changed by someone else", detail);

// ── access helpers ────────────────────────────────────────────────────────────

function adminIn(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  if (!access.roles.some((r) => r.role === "camp_admin")) throw forbidden("Only camp admins can set up this community.");
  const setup = db().camps.get(camp.id);
  if (!setup) throw notFound();
  return { person, camp, setup };
}

function featureOn(plan: PlanKey, feature: "facilities" | "school" | "finance" | "policies.custom") {
  return featuresForPlan(plan).includes(feature);
}

const planLocked = (feature: string, detail: string) => problem(423, "plan_locked", "Not in your plan", detail, { feature } as never);

function residentIn(session: Session, campId: string) {
  const { person, camp } = accessIn(session, campId);
  const membership = person.memberships.find((m) => m.campId === camp.id);
  if (!membership?.householdId) throw forbidden("Onboarding is for residents. Your role starts on Home.");
  const household = store().households.find((h) => h.id === membership.householdId);
  if (!household) throw notFound();
  return { person, camp, household, membership, key: `${camp.id}:${person.id}` };
}

// ── derived state ─────────────────────────────────────────────────────────────

function requirements(slug: string, plan: PlanKey, s: CampSetup): SetupRequirement[] {
  const base = `/c/${slug}/setup`;
  const p = s.profile;
  const req: SetupRequirement[] = [
    {
      key: "profile_name",
      label: "Community display name and short description",
      met: p.displayName.trim().length >= 2 && p.tagline.trim().length >= 10,
      required: true,
      href: `${base}/brand`,
      reason: "Add a display name and short description to your community profile before publishing.",
    },
    {
      key: "contact_email",
      label: "Contact email",
      met: p.contactEmail.trim().length > 0,
      required: true,
      href: `${base}/brand`,
      reason: "Add a contact email to your community profile before publishing.",
    },
    {
      key: "time_zone",
      label: "Time zone",
      met: true,
      required: true,
      href: `${base}/brand`,
      reason: "Choose your camp's time zone before publishing.",
    },
    {
      key: "logo",
      label: "Logo",
      met: Boolean(s.branding.logoUrl),
      required: false,
      href: `${base}/brand`,
      reason: "Upload a logo so residents recognise your camp.",
    },
  ];
  if (featureOn(plan, "facilities"))
    req.push({
      key: "facilities",
      label: "At least one facility",
      met: s.facilities.length > 0,
      required: false,
      href: `${base}/structure?tab=facilities`,
      reason: "",
    });
  req.push(
    {
      key: "committees",
      label: "Planned committees",
      met: s.plannedCommittees.length > 0,
      required: false,
      href: `${base}/structure?tab=committees`,
      reason: "",
    },
    {
      key: "policies",
      label: "Community policies",
      met: s.policies.length > 0,
      required: false,
      href: `${base}/structure?tab=policies`,
      reason: "",
    },
    {
      key: "invitations",
      label: "Invitations or an enrollment code",
      met: s.invitations.some((i) => i.status !== "revoked") || s.codes.some((c) => c.status !== "revoked"),
      required: false,
      href: `${base}/invite`,
      reason: "",
    },
  );
  return req;
}

function stateOf(campId: string): SetupState {
  const camp = store().camps.find((c) => c.id === campId)!;
  const s = db().camps.get(campId)!;
  return {
    campId,
    campName: camp.name,
    slug: camp.slug,
    plan: camp.plan,
    trialEndsAt: s.trialEndsAt,
    status: s.status,
    publishedAt: s.publishedAt,
    steps: { ...s.steps },
    requirements: requirements(camp.slug, camp.plan, s),
    counts: {
      facilities: s.facilities.length,
      plannedCommittees: s.plannedCommittees.length,
      policies: s.policies.length,
      invitationsHeld: s.invitations.filter((i) => i.status === "held").length,
      enrollmentCodes: s.codes.filter((c) => c.status === "held" || c.status === "active").length,
    },
    structure: {
      facilities: structuredClone(s.facilities),
      plannedCommittees: structuredClone(s.plannedCommittees),
      policies: structuredClone(s.policies),
      schoolConfigured: s.school.schools.length > 0,
      financeConfigured: Boolean(s.finance.fiscalYear),
    },
    version: s.version,
  };
}

const SLUG = /^[a-z][a-z0-9-]{2,39}$/;
const slugTaken = (slug: string) => takenSlugs.includes(slug) || store().camps.some((c) => c.slug === slug);
function suggestFor(slug: string) {
  for (let n = 2; n < 100; n++) if (!slugTaken(`${slug}-${n}`.slice(0, 40))) return `${slug}-${n}`.slice(0, 40);
  return undefined;
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function checklistFor(slug: string, key: string): WelcomeChecklist {
  const done = db().checklist.get(key) ?? new Map<string, string>();
  const items = checklistTemplate.map((t) => ({
    ...t,
    href: `/c/${slug}${t.href}`,
    done: done.has(t.key),
    doneAt: done.get(t.key),
  }));
  return { items, doneCount: items.filter((i) => i.done).length, total: items.length, dismissed: db().dismissed.has(key) };
}

function onboardingOf(key: string): OnboardingState {
  const entry = db().onboarding.get(key) ?? { steps: doneOnboarding(), completedAt: "2026-01-01T00:00:00Z" };
  return { steps: { ...entry.steps }, required: ["household", "privacy"], completedAt: entry.completedAt };
}

// ── adapter ───────────────────────────────────────────────────────────────────

export const setupMock: SetupApi = {
  async plans(session) {
    await delay();
    personFrom(session);
    return structuredClone(planCatalog);
  },

  async slugAvailability(session, slug) {
    await delay();
    personFrom(session);
    if (!SLUG.test(slug))
      throw problem(422, "invalid_slug", "Invalid address", "Use 3 to 40 lowercase letters, numbers or hyphens, starting with a letter.");
    return slugTaken(slug) ? { slug, available: false, suggestion: suggestFor(slug) } : { slug, available: true };
  },

  async createCamp(session, input) {
    await delay();
    const person = personFrom(session);
    if (person.memberships.length > 0)
      throw problem(
        403,
        "camp_limit_reached",
        "Camp limit reached",
        "You already belong to a community. Creating another camp needs an Enterprise plan. Contact ConnectMint to add one.",
      );
    const errors: { field: string; code: string; message: string }[] = [];
    if (input.name.trim().length < 2) errors.push({ field: "name", code: "required", message: "Enter your camp's name." });
    if (input.name.trim().length > 80) errors.push({ field: "name", code: "too_long", message: "Use 80 characters or fewer." });
    if (!SLUG.test(input.slug))
      errors.push({
        field: "slug",
        code: "invalid_slug",
        message: "Use 3 to 40 lowercase letters, numbers or hyphens, starting with a letter.",
      });
    if (!input.timeZone) errors.push({ field: "timeZone", code: "required", message: "Choose your camp's time zone." });
    if (!/^[A-Z]{3}$/.test(input.currency))
      errors.push({ field: "currency", code: "required", message: "Choose the currency your camp uses." });
    if (errors.length) throw validation(errors);
    const plan = planCatalog.find((p) => p.key === input.planKey);
    if (!plan?.selfServe)
      throw problem(422, "plan_not_self_serve", "Plan not available", undefined, {
        errors: [{ field: "planKey", code: "plan_not_self_serve", message: "Choose a plan to continue." }],
      });
    if (slugTaken(input.slug)) {
      const suggestion = suggestFor(input.slug);
      throw conflict("slug_taken", `This address is taken. Try ${suggestion}.`, { suggestion });
    }
    const campId = `camp_${input.slug.replace(/-/g, "_")}`;
    const s = store();
    s.camps.push({
      id: campId,
      slug: input.slug,
      name: input.name.trim(),
      initials: initialsOf(input.name),
      brandColor: BRAND.royal,
      timeZone: input.timeZone,
      currency: input.currency,
      locale: input.locale,
      plan: input.planKey,
      mapImageUrl: "",
      mapVersionDate: new Date().toISOString().slice(0, 10),
    });
    person.memberships.push({ campId, roles: ["camp_admin"] });
    const trialEndsAt = new Date(Date.now() + plan.trialDays * 86_400_000).toISOString();
    const setup = blankSetup(input.name.trim(), BRAND.royal, trialEndsAt);
    setup.failPublishOnce = input.slug.includes("retry");
    db().camps.set(campId, setup);
    return { campId, slug: input.slug, status: "draft", trialEndsAt };
  },

  async setupState(session, campId) {
    await delay();
    adminIn(session, campId);
    return stateOf(campId);
  },

  async updateSetupStep(session, campId, input, ifMatch) {
    await delay();
    const { setup } = adminIn(session, campId);
    if (ifMatch !== setup.version) throw stale();
    setup.steps[input.step] = input.status;
    setup.version += 1;
    return stateOf(campId);
  },

  async updatePlannedCommittees(session, campId, items, ifMatch) {
    await delay();
    const { setup } = adminIn(session, campId);
    if (ifMatch !== setup.version) throw stale();
    if (items.length > 20) throw validation([{ field: "items", code: "too_many", message: "Plan up to 20 committees." }]);
    const names = items.map((i) => i.name.trim().toLowerCase());
    const dup = names.findIndex((n, i) => names.indexOf(n) !== i);
    if (dup >= 0)
      throw problem(422, "duplicate_name", "Duplicate name", undefined, {
        errors: [{ field: "name", code: "duplicate_name", message: "You've already added a committee with this name." }],
      });
    setup.plannedCommittees = items.map((i) => ({ ...i, name: i.name.trim() }));
    setup.version += 1;
    return stateOf(campId);
  },

  async publishCamp(session, campId, idempotencyKey) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    const replay = setup.publishResults.get(idempotencyKey);
    if (replay) return replay;
    if (setup.status === "published") throw conflict("already_published", `${camp.name} is already published.`);
    const missing = requirements(camp.slug, camp.plan, setup).filter((r) => r.required && !r.met);
    if (missing.length) throw conflict("setup_incomplete", missing[0]!.reason, { missing: missing.map((m) => m.key) });
    if (setup.failPublishOnce) {
      setup.failPublishOnce = false;
      throw problem(503, "unavailable", "Service unavailable", "The server didn't respond.");
    }
    let invitationsSent = 0;
    for (const inv of setup.invitations)
      if (inv.status === "held") {
        inv.status = "sent";
        invitationsSent += 1;
      }
    let codesActivated = 0;
    for (const c of setup.codes)
      if (c.status === "held") {
        c.status = "active";
        codesActivated += 1;
      }
    setup.status = "published";
    setup.publishedAt = new Date().toISOString();
    setup.version += 1;
    const result: PublishResult = { status: "published", publishedAt: setup.publishedAt, invitationsSent, codesActivated };
    setup.publishResults.set(idempotencyKey, result);
    return result;
  },

  async campProfile(session, campId) {
    await delay();
    const { setup } = adminIn(session, campId);
    return { ...setup.profile };
  },

  async updateCampProfile(session, campId, input, ifMatch) {
    await delay();
    const { setup } = adminIn(session, campId);
    if (ifMatch !== setup.profile.version) throw stale();
    const errors: { field: string; code: string; message: string }[] = [];
    if (input.displayName.trim().length < 2)
      errors.push({ field: "displayName", code: "required", message: "Enter the name residents will see." });
    if (input.tagline.trim().length < 10)
      errors.push({ field: "tagline", code: "too_short", message: "Describe your community in at least 10 characters." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contactEmail))
      errors.push({ field: "contactEmail", code: "invalid_email", message: "Enter an email address like office@example.com." });
    if (errors.length) throw validation(errors);
    setup.profile = { ...input, version: setup.profile.version + 1 };
    return { ...setup.profile };
  },

  async setupBranding(session, campId) {
    await delay();
    const { setup } = adminIn(session, campId);
    return { ...setup.branding };
  },

  async setupUpdateBranding(session, campId, input, ifMatch) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (ifMatch !== setup.branding.version) throw stale();
    if (!isHexColor(input.brandColor))
      throw validation([{ field: "brandColor", code: "invalid", message: `Enter a colour as a six-digit hex code, such as ${BRAND.royal}.` }]);
    const color = (input.brandColor.startsWith("#") ? input.brandColor : `#${input.brandColor}`).toUpperCase();
    let logoUrl = input.removeLogo ? undefined : setup.branding.logoUrl;
    if (input.logoUploadId) {
      const upload = store().uploads.get(input.logoUploadId);
      if (!upload || upload.campId !== camp.id || upload.status !== "ready") throw notFound();
      if (/infected|eicar/i.test(upload.fileName)) {
        upload.status = "rejected";
        throw problem(422, "upload_rejected", "Logo rejected", undefined, {
          errors: [
            { field: "logo", code: "upload_rejected", message: "This file didn't pass our security check. Upload a different logo." },
          ],
        });
      }
      if (!["image/png", "image/jpeg", "image/webp"].includes(upload.contentType))
        throw validation([{ field: "logo", code: "type_not_allowed", message: "Use a PNG, JPG or WebP image." }]);
      logoUrl = mockUploadUrl(input.logoUploadId);
    }
    const adjusted = ensureContrast(color).color;
    setup.branding = { brandColor: color, adjustedBrandColor: adjusted, logoUrl, version: setup.branding.version + 1 };
    // Only this camp changes (acceptance test 2).
    const seedCamp = store().camps.find((c) => c.id === camp.id);
    if (seedCamp) seedCamp.brandColor = adjusted;
    return { ...setup.branding };
  },

  async setupAddFacility(session, campId, input) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (!featureOn(camp.plan, "facilities"))
      throw planLocked("facilities", "Facilities are included in Plus. Change your plan to add them.");
    if (setup.facilities.some((f) => f.name.trim().toLowerCase() === input.name.trim().toLowerCase()))
      throw conflict("name_taken", "Another facility already uses this name.");
    if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 1000)
      throw validation([{ field: "capacity", code: "range", message: "Enter a capacity between 1 and 1,000 people." }]);
    const facility: SetupFacility = {
      id: id("fac"),
      name: input.name.trim(),
      type: input.type,
      capacity: input.capacity,
      status: "inactive",
    };
    setup.facilities.push(facility);
    setup.version += 1;
    return { ...facility };
  },

  async setupAddPolicy(session, campId, input) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (input.category === "custom" && !featureOn(camp.plan, "policies.custom"))
      throw planLocked("policies.custom", "Custom policy categories are included in Enterprise.");
    if (input.title.trim().length < 3) throw validation([{ field: "title", code: "required", message: "Enter a policy title." }]);
    if (input.body.trim().length < 20)
      throw validation([{ field: "body", code: "too_short", message: "Write the policy in at least 20 characters." }]);
    const policy: SetupPolicy = {
      id: id("pol"),
      title: input.title.trim(),
      category: input.category,
      effectiveDate: input.effectiveDate,
      status: "draft",
    };
    setup.policies.push(policy);
    setup.version += 1;
    return { ...policy };
  },

  async setupSchool(session, campId) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (!featureOn(camp.plan, "school")) throw planLocked("school", "School information is included in Plus.");
    return structuredClone(setup.school);
  },

  async setupUpdateSchool(session, campId, input, ifMatch) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (!featureOn(camp.plan, "school")) throw planLocked("school", "School information is included in Plus.");
    if (ifMatch !== setup.school.version) throw stale();
    if (input.schools.length > 10) throw validation([{ field: "schools", code: "too_many", message: "Add up to 10 schools." }]);
    setup.school = {
      schools: input.schools.map((s) => ({ ...s, id: s.id ?? id("sch") })),
      term: input.term,
      version: setup.school.version + 1,
    };
    setup.version += 1;
    return structuredClone(setup.school);
  },

  async setupFinanceSettings(session, campId) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (!featureOn(camp.plan, "finance")) throw planLocked("finance", "Finance is included in Plus.");
    return structuredClone(setup.finance);
  },

  async setupUpdateFinanceSettings(session, campId, input, ifMatch) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (!featureOn(camp.plan, "finance")) throw planLocked("finance", "Finance is included in Plus.");
    if (ifMatch !== setup.finance.version) throw stale();
    setup.finance = { ...setup.finance, ...input, version: setup.finance.version + 1 };
    return structuredClone(setup.finance);
  },

  async setupCreateFiscalYear(session, campId, input) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (!featureOn(camp.plan, "finance")) throw planLocked("finance", "Finance is included in Plus.");
    if (setup.finance.fiscalYear) throw conflict("fiscal_year_exists", "Your first fiscal year is already set.");
    const days = Math.round((Date.parse(input.endDate) - Date.parse(input.startDate)) / 86_400_000) + 1;
    if (days !== 365 && days !== 366)
      throw validation([{ field: "fiscalYear", code: "range", message: "Choose a start and end date one year apart." }]);
    setup.finance = { ...setup.finance, fiscalYear: { ...input }, version: setup.finance.version + 1 };
    setup.version += 1;
    return structuredClone(setup.finance);
  },

  async setupAssignableRoles(session, campId) {
    await delay();
    adminIn(session, campId);
    return [
      { key: "resident", label: "Resident", description: "An adult in a household. Needs a house number.", scopeType: "household" },
      {
        key: "camp_admin",
        label: "Camp admin",
        description: "Runs the camp: setup, members, billing. Sent straight away.",
        scopeType: "camp",
      },
      { key: "coordinator", label: "Coordinator", description: "Manages an area such as social events or bus duty.", scopeType: "camp" },
      { key: "maintenance_crew", label: "Maintenance crew", description: "Sees and updates maintenance requests.", scopeType: "camp" },
    ];
  },

  async setupInvitations(session, campId, query) {
    await delay();
    const { setup } = adminIn(session, campId);
    const pageSize = 10;
    const all = setup.invitations
      .filter((i) => !query.status || i.status === query.status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = Math.max(1, query.page ?? 1);
    return { items: structuredClone(all.slice((page - 1) * pageSize, page * pageSize)), total: all.length, page, pageSize };
  },

  async setupInvite(session, campId, input) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    const roles = await setupMock.setupAssignableRoles(session, campId);
    const houses = new Set(
      store()
        .households.filter((h) => h.campId === camp.id)
        .map((h) => h.houseNumber),
    );
    const created: Invitation[] = [];
    const skipped: { email: string; code: "already_member" | "already_invited" | "invalid_email" }[] = [];
    const memberEmails = new Set(
      store()
        .people.filter((p) => p.memberships.some((m) => m.campId === camp.id))
        .map((p) => p.email.toLowerCase()),
    );
    for (const invite of input.invites) {
      const email = invite.email.trim().toLowerCase();
      const role = roles.find((r) => r.key === invite.role);
      if (!role) throw validation([{ field: "role", code: "invalid_role", message: "Choose a role." }]);
      if (role.scopeType === "household") {
        if (!invite.houseNumber?.trim())
          throw validation([{ field: "houseNumber", code: "required", message: "Enter a house number for residents." }]);
        if (!houses.has(invite.houseNumber.trim()))
          throw validation([
            {
              field: "houseNumber",
              code: "house_not_found",
              message: `House ${invite.houseNumber.trim()} isn't set up yet. Import your residents list first, or add the house in Residents and households.`,
            },
          ]);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) skipped.push({ email, code: "invalid_email" });
      else if (memberEmails.has(email)) skipped.push({ email, code: "already_member" });
      else if (setup.invitations.some((i) => i.email === email && (i.status === "held" || i.status === "sent")))
        skipped.push({ email, code: "already_invited" });
      else {
        const inv: Invitation = {
          id: id("inv"),
          email,
          role: role.key,
          roleLabel: role.label,
          houseNumber: role.scopeType === "household" ? invite.houseNumber?.trim() : undefined,
          status: setup.status === "draft" && role.key !== "camp_admin" ? "held" : "sent",
          createdAt: new Date().toISOString(),
        };
        setup.invitations.push(inv);
        created.push(inv);
      }
    }
    setup.version += 1;
    return { created: structuredClone(created), skipped };
  },

  async setupRevokeInvitation(session, campId, invitationId) {
    await delay();
    const { setup } = adminIn(session, campId);
    const inv = setup.invitations.find((i) => i.id === invitationId);
    if (!inv) throw notFound();
    if (inv.status === "accepted") throw conflict("invitation_used", "This invitation was already accepted.");
    inv.status = "revoked";
    setup.version += 1;
  },

  async setupEnrollmentCodes(session, campId) {
    await delay();
    const { setup } = adminIn(session, campId);
    return structuredClone(setup.codes);
  },

  async setupCreateEnrollmentCode(session, campId, input) {
    await delay();
    const { setup, camp } = adminIn(session, campId);
    if (input.label.trim().length < 2) throw validation([{ field: "label", code: "required", message: "Enter a label for this code." }]);
    const value = `${camp.slug.slice(0, 5).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
    const codeId = id("enc");
    const created: EnrollmentCode = {
      id: codeId,
      label: input.label.trim(),
      code: value,
      uses: 0,
      maxUses: input.maxUses,
      expiresAt: input.expiresAt,
      status: setup.status === "draft" ? "held" : "active",
      joinUrl: `/join#code=${value}`,
      qrImageUrl: `/mock/qr/${camp.slug}-${codeId}.svg`,
      requireAdminVerification: input.requireAdminVerification,
    };
    setup.codes.push(created);
    setup.version += 1;
    return structuredClone(created);
  },

  async setupRevokeEnrollmentCode(session, campId, codeId) {
    await delay();
    const { setup } = adminIn(session, campId);
    const c = setup.codes.find((x) => x.id === codeId);
    if (!c) throw notFound();
    if (c.status === "revoked") throw conflict("conflict", "This code is already revoked.");
    c.status = "revoked";
    setup.version += 1;
  },

  async onboardingState(session, campId) {
    await delay();
    const { key } = residentIn(session, campId);
    return onboardingOf(key);
  },

  async updateOnboardingStep(session, campId, input) {
    await delay();
    const { key } = residentIn(session, campId);
    const current = onboardingOf(key);
    if (input.status === "skipped" && current.required.includes(input.step))
      throw problem(422, "step_required", "Step required", "This step can't be skipped.");
    current.steps[input.step] = input.status;
    const finished = current.required.every((s) => current.steps[s] === "complete");
    db().onboarding.set(key, {
      steps: current.steps,
      completedAt: finished ? (current.completedAt ?? new Date().toISOString()) : undefined,
    });
    return onboardingOf(key);
  },

  async onboardingHousehold(session, campId) {
    await delay();
    const { person, household, membership } = residentIn(session, campId);
    const s = store();
    return {
      id: household.id,
      houseNumber: household.houseNumber,
      membershipStatus: household.status,
      members: household.adultIds.flatMap((pid) => {
        const p = s.people.find((x) => x.id === pid);
        if (!p) return [];
        const roles = p.memberships.find((m) => m.campId === household.campId)?.roles ?? [];
        return [{ personId: p.id, name: p.name, isGuardian: roles.includes("guardian"), isMe: p.id === person.id }];
      }),
      // Only guardians learn whether there are children (child data stays on the children endpoints).
      hasChildren: membership.roles.includes("guardian") && household.children.length > 0,
      confirmedAt: db().confirmations.get(`${household.id}:${person.id}`),
      version: db().householdVersions.get(household.id) ?? 1,
    };
  },

  async confirmHousehold(session, campId, version) {
    await delay();
    const { person, household } = residentIn(session, campId);
    const current = db().householdVersions.get(household.id) ?? 1;
    if (version !== current) throw stale("Your household details changed a moment ago. Check them again, then confirm.");
    const confirmedAt = new Date().toISOString();
    db().confirmations.set(`${household.id}:${person.id}`, confirmedAt);
    return { confirmedAt };
  },

  async onboardingCorrections(session, campId) {
    await delay();
    const { key } = residentIn(session, campId);
    return structuredClone(db().corrections.get(key) ?? []);
  },

  async onboardingRequestCorrection(session, campId, input) {
    await delay();
    const { key } = residentIn(session, campId);
    const list = db().corrections.get(key) ?? [];
    if (list.some((c) => c.status === "open" && c.field === input.field && c.memberId === input.memberId))
      throw conflict("duplicate", "You've already asked for this change. Your camp admin will review it.");
    if (!input.note?.trim() && !input.requestedValue?.trim())
      throw validation([{ field: "note", code: "required", message: "Tell your camp admin what needs to change." }]);
    const correction: HouseholdCorrection = {
      id: id("cor"),
      field: input.field,
      memberId: input.memberId,
      requestedValue: input.requestedValue?.trim() || undefined,
      note: input.note?.trim() || undefined,
      status: "open",
      createdAt: new Date().toISOString(),
    };
    db().corrections.set(key, [...list, correction]);
    return { ...correction };
  },

  async welcomeChecklist(session, campId) {
    await delay();
    const { key, camp } = residentIn(session, campId);
    return checklistFor(camp.slug, key);
  },

  async completeWelcomeItem(session, campId, itemKey) {
    await delay();
    const { key, camp } = residentIn(session, campId);
    const item = checklistTemplate.find((i) => i.key === itemKey);
    if (!item) throw notFound();
    if (!item.manual) throw conflict("not_manual", "This item is marked done when you do it.");
    const done = db().checklist.get(key) ?? new Map<string, string>();
    if (!done.has(itemKey)) done.set(itemKey, new Date().toISOString());
    db().checklist.set(key, done);
    return checklistFor(camp.slug, key);
  },

  async dismissWelcomeChecklist(session, campId) {
    await delay();
    const { key, camp } = residentIn(session, campId);
    db().dismissed.add(key);
    return checklistFor(camp.slug, key);
  },
};
