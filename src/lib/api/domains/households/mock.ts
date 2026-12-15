// Standalone HomeConnect mock (M3). Households, family roles, properties, messages and the household subscription live
// in their own domain store. Staff, tasks, checklists, groceries, meals, attendance and leave live in the HomeConnect
// Lite store for every household, camp or standalone (Batch 2): this adapter reads and edits those same records in
// place, so an upgrade never copies or recreates anything, and the Lite screens work for a standalone household through
// the scope "hh:<householdId>" registered at the end of this file. Every household-scoped call answers 404 to
// non-members.

import "server-only";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { defineDomainStore, delay, personFrom } from "../../mock/core";
import { store } from "../../mock/store";
import {
  defaultRolePermissions,
  householdPlanCatalog,
  seedFamilyMembers,
  seedHouseholdStaff,
  seedHouseholds,
  seedProperties,
  seedRolePermissions,
  seedStaffMessages,
} from "@/demo-data/households";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import type { Invoice } from "../billing/types";
import { hcDb, leaveOn, nextDue, personName } from "../home-connect/mock-shared";
import { registerStandalone } from "../../mock/standalone";
import type { StoredStaff } from "@/lib/api/mock/seeds/home-connect";
import type { HouseholdsApi } from "./contract";
import type {
  FamilyMember,
  FamilyRole,
  Household,
  HouseholdFeature,
  HouseholdPermission,
  HouseholdPlanKey,
  HouseholdPlanOption,
  HouseholdStaff,
  HouseholdStaffStatus,
  HouseholdSubscription,
  HouseholdTask,
  Property,
  AuthorizedEmployer,
  StaffDocument,
  StaffMessage,
  StaffWorkplace,
} from "./types";

const ALL: HouseholdPermission[] = defaultRolePermissions.owner;
/** Never granted to another role: only the owner manages members and billing. */
const OWNER_ONLY: HouseholdPermission[] = ["members.manage", "billing.manage"];
const LITE_FEATURES: HouseholdFeature[] = ["hc.core"];
const ROLE_ORDER: FamilyRole[] = ["owner", "manager", "adult", "teen", "viewer"];

type StoredHousehold = {
  id: string;
  slug: string;
  name: string;
  timeZone: string;
  currency: string;
  campId?: string;
  createdOn: string;
  upgradedOn?: string;
  sub: Omit<HouseholdSubscription, "limits" | "price">;
  version: number;
};
type StoredMember = { householdId: string; personId: string; role: FamilyRole; relation?: string; status: "active" | "invited"; name?: string; email?: string; version: number };
type StoredProperty = Property & { householdId: string };
/** M3 fields kept beside a staff record in the Lite store (the Lite record itself stays the source of truth). */
type LiteOverlay = { propertyIds?: string[]; documents: StaffDocument[]; /** Added in full HomeConnect, not in Lite. */ full?: boolean; version: number };

function todayIn(tz: string, now = Date.now()) {
  return localDateInZone(new Date(now), tz);
}

function build() {
  const now = Date.now();
  const households = new Map<string, StoredHousehold>();
  const invoices: (Invoice & { householdId: string })[] = [];
  for (const h of seedHouseholds) {
    const today = todayIn(h.timeZone, now);
    households.set(h.id, {
      id: h.id,
      slug: h.slug,
      name: h.name,
      timeZone: h.timeZone,
      currency: h.currency,
      campId: h.campId,
      createdOn: addDaysToLocalDate(today, h.createdD),
      sub: {
        plan: h.plan,
        status: h.status,
        interval: h.interval,
        renewsOn: h.renewsD !== undefined ? addDaysToLocalDate(today, h.renewsD) : undefined,
        trialEndsOn: h.trialEndsD !== undefined ? addDaysToLocalDate(today, h.trialEndsD) : undefined,
        paymentMethod: h.card,
        version: 1,
      },
      version: 1,
    });
    const cat = householdPlanCatalog.find((p) => p.key === h.plan);
    for (let i = 0; cat && i < (h.invoices ?? 0); i++) {
      const to = addDaysToLocalDate(today, -i * 30 - 18);
      const n = (h.invoices ?? 0) - i;
      invoices.push({
        id: `hinv_${h.id}_${n}`,
        householdId: h.id,
        number: `HC-${h.id.slice(4, 8).toUpperCase()}-${1000 + n}`,
        issuedOn: to,
        periodFrom: addDaysToLocalDate(to, -30),
        periodTo: to,
        amount: { amountMinor: h.interval === "annual" ? cat.annualMinor : cat.monthlyMinor, currency: h.currency },
        status: "paid",
        pdfUrl: "/mock/admin/invoice-sample.pdf",
        description: `${cat.name} plan, ${h.interval ?? "monthly"}`,
      });
    }
  }
  const members = new Map<string, StoredMember>();
  for (const m of seedFamilyMembers) members.set(`${m.householdId}~${m.personId}`, { ...m, status: "active", version: 1 });
  const rolePerms = new Map<string, HouseholdPermission[]>();
  for (const r of seedRolePermissions) rolePerms.set(`${r.householdId}~${r.role}`, [...r.permissions]);
  const properties = new Map<string, StoredProperty>();
  for (const p of seedProperties) properties.set(p.id, { ...p, primary: Boolean(p.primary), staffIds: [], taskCount: 0, version: 1 });
  // Standalone staff records are built into the Lite store (src/lib/api/mock/seeds/home-connect.ts); their M3 fields
  // (properties, documents) sit beside them here.
  const liteOverlay = new Map<string, LiteOverlay>();
  for (const s of seedHouseholdStaff) {
    const today = todayIn(households.get(s.householdId)!.timeZone, now);
    liteOverlay.set(s.id, {
      propertyIds: [...s.propertyIds],
      documents: s.documents.map((d) => ({ id: d.id, name: d.name, kind: d.kind, uploadedOn: addDaysToLocalDate(today, d.d), expiresOn: d.expiresD !== undefined ? addDaysToLocalDate(today, d.expiresD) : undefined })),
      full: true,
      version: 0,
    });
  }
  const messages: (StaffMessage & { householdId: string; staffId: string; fromId: string })[] = seedStaffMessages.map((m) => ({
    id: m.id,
    householdId: m.householdId,
    staffId: m.staffId,
    fromId: m.fromId,
    from: { id: m.fromId, name: "", kind: m.fromId.startsWith("hstf_") ? "staff" : "member" },
    body: m.body,
    at: new Date(now - m.minutesAgo * 60_000).toISOString(),
    mine: false,
  }));
  return {
    households,
    members,
    rolePerms,
    properties,
    liteOverlay,
    messages,
    invoices,
    checkout: new Map<string, { householdId: string; plan: Exclude<HouseholdPlanKey, "lite">; interval: "monthly" | "annual" }>(),
    idempotency: new Map<string, unknown>(),
    seq: 0,
  };
}

export const householdsDb = defineDomainStore("households", build);
const nextId = (prefix: string) => `${prefix}_${++householdsDb().seq}`;

async function once<T>(key: string, fn: () => T): Promise<T> {
  const db = householdsDb();
  if (db.idempotency.has(key)) return db.idempotency.get(key) as T;
  const r = fn();
  db.idempotency.set(key, r);
  return r;
}

// ---- Who, plan and permissions -----------------------------------------------------------------------------------

const catalogOf = (plan: HouseholdPlanKey) => householdPlanCatalog.find((p) => p.key === plan);
const featuresOf = (h: StoredHousehold): HouseholdFeature[] =>
  h.sub.status === "cancelled" || h.sub.status === "suspended" ? [] : (catalogOf(h.sub.plan)?.features ?? LITE_FEATURES);

function permissionsOf(h: StoredHousehold, role: FamilyRole): HouseholdPermission[] {
  if (role === "owner") return [...ALL];
  // Lite has the two HomeConnect Lite roles only: the custom matrix needs a full plan.
  const custom = featuresOf(h).includes("hc.roles") ? householdsDb().rolePerms.get(`${h.id}~${role}`) : undefined;
  return [...(custom ?? defaultRolePermissions[role])];
}

function uniqueSlug(name: string) {
  let base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "household";
  // /homeconnect/new and /homeconnect/work are app routes, never household slugs.
  if (base === "new" || base === "work") base = `${base}-household`;
  const taken = new Set([...householdsDb().households.values()].map((h) => h.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

export function who(session: Session, householdId: string) {
  const person = personFrom(session);
  const db = householdsDb();
  // Pages pass the URL slug; API calls pass the id. Both resolve to the same household.
  const h = db.households.get(householdId) ?? [...db.households.values()].find((x) => x.slug === householdId);
  const m = h ? db.members.get(`${h.id}~${person.id}`) : undefined;
  // Same answer whether the household exists or not (privacy).
  if (!h || !m || m.status !== "active") throw notFound();
  return { person, h, m, perms: permissionsOf(h, m.role), features: featuresOf(h), today: todayIn(h.timeZone) };
}

export type Who = ReturnType<typeof who>;
const PERM_DETAIL: Record<HouseholdPermission, string> = {
  "members.manage": "Only the household owner can manage family members.",
  "staff.manage": "Your family role doesn't include managing staff. Ask the household owner.",
  "staff.message": "Your family role doesn't include messaging staff.",
  "tasks.manage": "Your family role doesn't include managing tasks.",
  "groceries.approve": "Your family role doesn't include approving groceries.",
  "payroll.view": "Your family role doesn't include payroll.",
  "budgets.view": "Your family role doesn't include budgets.",
  "properties.manage": "Your family role doesn't include managing properties.",
  "maintenance.view": "Your family role doesn't include maintenance.",
  "assistant.use": "Your family role doesn't include the Household Assistant.",
  "billing.manage": "Only the household owner can change the plan.",
};
export function need(w: Who, p: HouseholdPermission) {
  if (!w.perms.includes(p)) throw forbidden(PERM_DETAIL[p]);
}
export function feature(w: Who, f: HouseholdFeature, name: string) {
  if (!w.features.includes(f)) throw problem(423, "plan_locked", "Not in your plan", `${name} isn't part of your household's plan. Your records are kept.`, { feature: f } as never);
}
export function checkVersion(current: number, version: number) {
  if (current !== version) throw problem(412, "precondition_failed", "Changed elsewhere", "Someone else changed this while you were editing. We've loaded the latest version.");
}

// ---- Mapping ------------------------------------------------------------------------------------------------------

export const isLite = (h: StoredHousehold) => Boolean(h.campId);

function liteStaffOf(householdId: string): StoredStaff[] {
  return [...hcDb().staff.values()].filter((s) => s.householdId === householdId);
}

function toLiteStaff(w: Who, s: StoredStaff): HouseholdStaff {
  const o = householdsDb().liteOverlay.get(s.id);
  const ended = s.status === "ended" || Boolean(s.employment.endDate && s.employment.endDate <= w.today);
  // "On leave" is approved leave covering today (Batch 2: the same leave that moves their tasks).
  const leave = ended ? undefined : leaveOn(w.h.id, s.personId ?? s.id, w.today);
  const leaveRec = leave?.status === "approved" ? hcDb().leave.get(leave.id) : undefined;
  const status: HouseholdStaffStatus = ended ? "ended" : leaveRec ? "on_leave" : s.status === "invited" ? "invited" : "active";
  const primary = [...householdsDb().properties.values()].find((p) => p.householdId === w.h.id && p.primary);
  return {
    id: s.id,
    name: s.name,
    jobRole: s.employment.jobRole,
    jobTitle: s.employment.jobTitle,
    employmentType: s.employment.employmentType,
    status,
    startDate: s.employment.startDate,
    endDate: s.employment.endDate,
    endReason: s.employment.endReason,
    leaveUntil: leaveRec?.endDate,
    email: s.invite?.email,
    phone: s.invite?.phone,
    propertyIds: o?.propertyIds ?? (primary ? [primary.id] : []),
    schedule: s.schedule,
    documents: w.features.includes("hc.staff_documents") ? (o?.documents ?? []) : undefined,
    source: isLite(w.h) && !o?.full ? "lite" : "full",
    login: { state: s.login.state, via: s.login.via, invitedAt: s.login.invitedAt, lastSignInAt: s.login.lastSignInAt },
    version: s.version * 1000 + (o?.version ?? 0),
  };
}

/**
 * Adds a staff record to the shared staff store, so tasks, check-ins and leave work for them too. Used by the invite
 * and by hiring (Batch 4: a hired candidate becomes household staff with the hiring history noted).
 */
export function createStaffRecord(
  w: Who,
  input: { name: string; jobRole: StoredStaff["employment"]["jobRole"]; employmentType: StoredStaff["employment"]["employmentType"]; email?: string; phone?: string; propertyIds: string[]; startDate: string; action: string; detail?: string },
): StoredStaff {
  const id = nextId("hstf");
  const props = propertyList(w);
  const s: StoredStaff = {
    id,
    householdId: w.h.id,
    name: input.name.trim(),
    status: "invited",
    login: { state: "invited", via: has(input.email) ? "email" : "phone", invitedAt: new Date().toISOString() },
    invite: { name: input.name.trim(), email: input.email?.trim() || undefined, phone: input.phone?.trim() || undefined },
    employment: { jobRole: input.jobRole, employmentType: input.employmentType, startDate: input.startDate, permissions: [] },
    schedule: [],
    history: [{ id: `${id}_h1`, at: new Date().toISOString(), actor: w.person.name, action: input.action, detail: input.detail ?? `Started as ${input.jobRole}` }],
    version: 1,
  };
  hcDb().staff.set(id, s);
  householdsDb().liteOverlay.set(id, { propertyIds: input.propertyIds.length ? input.propertyIds : props.filter((p) => p.primary).map((p) => p.id), documents: [], full: true, version: 0 });
  return s;
}

/** Staff limit of the plan (409 staff_limit), shared by the invite and hiring. */
export function checkStaffLimit(w: Who) {
  const current = staffList(w).filter((s) => s.status !== "ended").length;
  const limit = subscriptionOf(w.h).limits.staff;
  if (limit !== null && current >= limit) throw conflict("staff_limit", `Your plan includes up to ${limit} staff. Choose a larger plan to add more.`);
}

export function staffList(w: Who): HouseholdStaff[] {
  const rank: Record<HouseholdStaffStatus, number> = { active: 0, on_leave: 1, invited: 2, ended: 3 };
  return liteStaffOf(w.h.id)
    .map((s) => toLiteStaff(w, s))
    .sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
}

const repeatLabel: Record<string, string> = { one_time: "One time", daily: "Daily", weekly: "Weekly", weekdays: "Selected weekdays", biweekly: "Every 2 weeks", monthly: "Monthly", custom: "Custom" };

function taskList(w: Who): HouseholdTask[] {
  const primary = [...householdsDb().properties.values()].find((p) => p.householdId === w.h.id && p.primary);
  return [...hcDb().tasks.values()]
    .filter((t) => t.householdId === w.h.id && !t.archivedAt)
    .map((t) => ({
      id: t.id,
      title: t.title,
      assignee: { id: t.assigneeId, name: personName(t.assigneeId) },
      propertyId: t.propertyId ?? primary?.id,
      repeat: repeatLabel[t.recurrence.type] ?? "Custom",
      nextDue: nextDue(t),
      source: isLite(w.h) && !t.propertyId ? ("lite" as const) : ("full" as const),
      version: t.version,
    }));
}

export function propertyList(w: Who): Property[] {
  const staff = staffList(w).filter((s) => s.status !== "ended");
  const tasks = taskList(w);
  return [...householdsDb().properties.values()]
    .filter((p) => p.householdId === w.h.id)
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name))
    .map(({ householdId: _h, ...p }) => (void _h, { ...p, staffIds: staff.filter((s) => s.propertyIds.includes(p.id)).map((s) => s.id), taskCount: tasks.filter((t) => t.propertyId === p.id).length }));
}

function planOptions(h: StoredHousehold): HouseholdPlanOption[] {
  return householdPlanCatalog.map((p) => ({
    key: p.key,
    name: p.name,
    monthly: { amountMinor: p.monthlyMinor, currency: h.currency },
    annual: { amountMinor: p.annualMinor, currency: h.currency },
    summary: p.summary,
    trialDays: p.trialDays,
    limits: { properties: p.properties, staff: p.staff },
    features: p.features,
    current: h.sub.plan === p.key && h.sub.status !== "none" && h.sub.status !== "cancelled",
  }));
}

function subscriptionOf(h: StoredHousehold): HouseholdSubscription {
  const cat = catalogOf(h.sub.plan);
  return {
    ...h.sub,
    price: cat && h.sub.interval ? { amountMinor: h.sub.interval === "annual" ? cat.annualMinor : cat.monthlyMinor, currency: h.currency } : undefined,
    limits: { properties: cat ? cat.properties : 1, staff: cat ? cat.staff : null },
  };
}

function campOf(h: StoredHousehold) {
  if (!h.campId) return undefined;
  const s = store();
  const camp = s.camps.find((c) => c.id === h.campId);
  const hh = s.households.find((x) => x.id === h.id);
  return camp && hh ? { name: camp.name, slug: camp.slug, houseNumber: hh.houseNumber } : undefined;
}

function toHousehold(w: Who): Household {
  const db = householdsDb();
  const staff = staffList(w);
  return {
    id: w.h.id,
    slug: w.h.slug,
    name: w.h.name,
    timeZone: w.h.timeZone,
    currency: w.h.currency,
    origin: isLite(w.h) ? "camp_lite" : "standalone",
    camp: campOf(w.h),
    upgradedOn: w.h.upgradedOn,
    subscription: subscriptionOf(w.h),
    features: w.features,
    viewer: { personId: w.person.id, name: w.person.name, role: w.m.role, permissions: w.perms },
    counts: {
      members: [...db.members.values()].filter((m) => m.householdId === w.h.id).length,
      staff: staff.length,
      activeStaff: staff.filter((s) => s.status === "active" || s.status === "on_leave").length,
      properties: [...db.properties.values()].filter((p) => p.householdId === w.h.id).length,
      tasks: taskList(w).length,
    },
    version: w.h.version,
  };
}

function toMember(w: Who, m: StoredMember): FamilyMember {
  const p = store().people.find((x) => x.id === m.personId);
  return { personId: m.personId, name: p?.name ?? m.name ?? "Invited member", email: p?.email ?? m.email, relation: m.relation, role: m.role, status: m.status, isSelf: m.personId === w.person.id, version: m.version };
}

function startTrial(h: StoredHousehold, plan: Exclude<HouseholdPlanKey, "lite">, interval: "monthly" | "annual") {
  const today = todayIn(h.timeZone);
  h.sub = { ...h.sub, plan, interval, status: "trialing", trialEndsOn: addDaysToLocalDate(today, catalogOf(plan)!.trialDays), renewsOn: undefined, version: h.sub.version + 1 };
}

const has = (s: string | undefined) => Boolean(s && s.trim());

// ---- Adapter ------------------------------------------------------------------------------------------------------

export const householdsMock: HouseholdsApi = {
  async myHouseholds(session) {
    await delay();
    const person = personFrom(session);
    const db = householdsDb();
    return [...db.members.values()]
      .filter((m) => m.personId === person.id && m.status === "active")
      .flatMap((m) => {
        const h = db.households.get(m.householdId);
        return h ? [{ id: h.id, slug: h.slug, name: h.name, origin: isLite(h) ? ("camp_lite" as const) : ("standalone" as const), camp: campOf(h), features: featuresOf(h), plan: h.sub.plan, status: h.sub.status, role: m.role }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async createHousehold(session, input, key) {
    await delay();
    const person = personFrom(session);
    if (!has(input.name) || input.name.trim().length > 60) throw validation([{ field: "name", code: "required", message: "Enter a household name (up to 60 characters)." }]);
    return once(`create:${key}`, () => {
      const db = householdsDb();
      const id = nextId("hhs_new");
      const h: StoredHousehold = { id, slug: uniqueSlug(input.name), name: input.name.trim(), timeZone: input.timeZone || "UTC", currency: input.currency || "USD", createdOn: todayIn(input.timeZone || "UTC"), sub: { plan: "family", status: "none", version: 1 }, version: 1 };
      // D-M3-04: a new household starts a 14-day Family trial with no card; plan selection is on Billing.
      startTrial(h, "family", "monthly");
      db.households.set(id, h);
      db.members.set(`${id}~${person.id}`, { householdId: id, personId: person.id, role: "owner", status: "active", version: 1 });
      return toHousehold(who(session, id));
    });
  },

  async household(session, householdId) {
    await delay();
    return toHousehold(who(session, householdId));
  },

  async householdMembers(session, householdId) {
    await delay();
    const w = who(session, householdId);
    return [...householdsDb().members.values()]
      .filter((m) => m.householdId === householdId)
      .map((m) => toMember(w, m))
      .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.name.localeCompare(b.name));
  },

  async addHouseholdMember(session, householdId, input, key) {
    await delay();
    const w = who(session, householdId);
    need(w, "members.manage");
    feature(w, "hc.roles", "Family roles");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter their name." });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email ?? "")) errors.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
    if (!ROLE_ORDER.slice(1).includes(input.role)) errors.push({ field: "role", code: "invalid", message: "Choose a role." });
    if (errors.length) throw validation(errors);
    return once(`member:${key}`, () => {
      const db = householdsDb();
      const email = input.email.trim().toLowerCase();
      if ([...db.members.values()].some((m) => m.householdId === householdId && toMember(w, m).email?.toLowerCase() === email)) throw conflict("member_exists", `${email} is already in this household.`);
      const existing = store().people.find((p) => p.email.toLowerCase() === email);
      const personId = existing?.id ?? nextId("invite");
      const m: StoredMember = { householdId, personId, role: input.role, relation: input.relation?.trim() || undefined, status: existing ? "active" : "invited", name: input.name.trim(), email, version: 1 };
      db.members.set(`${householdId}~${personId}`, m);
      return toMember(w, m);
    });
  },

  async setHouseholdMemberRole(session, householdId, personId, role, version) {
    await delay();
    const w = who(session, householdId);
    need(w, "members.manage");
    feature(w, "hc.roles", "Family roles");
    const m = householdsDb().members.get(`${householdId}~${personId}`);
    if (!m) throw notFound();
    if (personId === w.person.id) throw forbidden("You can't change your own role.");
    if (m.role === "owner" || role === "owner") throw validation([{ field: "role", code: "owner_transfer", message: "Transferring ownership isn't available yet. Choose Manager, Adult, Teen or Viewer." }]);
    checkVersion(m.version, version);
    m.role = role;
    m.version++;
    return toMember(w, m);
  },

  async rolePermissions(session, householdId) {
    await delay();
    const w = who(session, householdId);
    const members = [...householdsDb().members.values()].filter((m) => m.householdId === householdId);
    return ROLE_ORDER.map((role) => ({ role, permissions: permissionsOf(w.h, role), editable: role !== "owner" && w.perms.includes("members.manage") && w.features.includes("hc.roles"), memberCount: members.filter((m) => m.role === role).length }));
  },

  async setRolePermissions(session, householdId, role, permissions) {
    await delay();
    const w = who(session, householdId);
    need(w, "members.manage");
    feature(w, "hc.roles", "Family roles");
    if (role === ("owner" as FamilyRole)) throw forbidden("The owner always has every permission.");
    const bad = permissions.filter((p) => OWNER_ONLY.includes(p) || !ALL.includes(p));
    if (bad.length) throw validation([{ field: "permissions", code: "owner_only", message: "Managing members and billing stay with the owner." }]);
    householdsDb().rolePerms.set(`${householdId}~${role}`, [...new Set(permissions)]);
    const members = [...householdsDb().members.values()].filter((m) => m.householdId === householdId && m.role === role);
    return { role, permissions: permissionsOf(w.h, role), editable: true, memberCount: members.length };
  },

  async properties(session, householdId) {
    await delay();
    return propertyList(who(session, householdId));
  },

  async addProperty(session, householdId, input, key) {
    await delay();
    const w = who(session, householdId);
    need(w, "properties.manage");
    const count = [...householdsDb().properties.values()].filter((p) => p.householdId === householdId).length;
    if (count > 0) feature(w, "hc.multi_property", "Multiple properties");
    const limit = subscriptionOf(w.h).limits.properties;
    if (limit !== null && count >= limit) throw conflict("property_limit", `Your plan includes ${limit} ${limit === 1 ? "property" : "properties"}. Choose a larger plan to add another.`);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter a name, like Main house." });
    if (!has(input.city)) errors.push({ field: "city", code: "required", message: "Enter the town or city." });
    if (errors.length) throw validation(errors);
    return once(`property:${key}`, () => {
      const p: StoredProperty = { id: nextId("prop"), householdId, name: input.name.trim(), kind: input.kind, city: input.city.trim(), primary: count === 0, staffIds: [], taskCount: 0, version: 1 };
      householdsDb().properties.set(p.id, p);
      return propertyList(w).find((x) => x.id === p.id)!;
    });
  },

  async householdTasks(session, householdId, query) {
    await delay();
    const w = who(session, householdId);
    const all = taskList(w);
    return query.propertyId ? all.filter((t) => t.propertyId === query.propertyId) : all;
  },

  async assignTaskProperty(session, householdId, taskId, propertyId, version) {
    await delay();
    const w = who(session, householdId);
    need(w, "tasks.manage");
    feature(w, "hc.multi_property", "Multiple properties");
    const db = householdsDb();
    if (db.properties.get(propertyId)?.householdId !== w.h.id) throw validation([{ field: "propertyId", code: "invalid", message: "Choose one of your properties." }]);
    const t = hcDb().tasks.get(taskId);
    if (!t || t.householdId !== w.h.id) throw notFound();
    checkVersion(t.version, version);
    t.propertyId = propertyId;
    t.version++;
    return taskList(w).find((t) => t.id === taskId)!;
  },

  async householdStaff(session, householdId) {
    await delay();
    return staffList(who(session, householdId));
  },

  async householdStaffMember(session, householdId, staffId) {
    await delay();
    const s = staffList(who(session, householdId)).find((x) => x.id === staffId);
    if (!s) throw notFound();
    return s;
  },

  async inviteHouseholdStaff(session, householdId, input, key) {
    await delay();
    const w = who(session, householdId);
    need(w, "staff.manage");
    feature(w, "hc.roles", "Full staff management");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter their name." });
    if (!has(input.email) && !has(input.phone)) errors.push({ field: "email", code: "contact_required", message: "Enter an email or a phone number so we can send the invitation." });
    if (has(input.email) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email!)) errors.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
    const props = propertyList(w);
    if (input.propertyIds.some((id) => !props.some((p) => p.id === id))) errors.push({ field: "propertyIds", code: "invalid", message: "Choose one of your properties." });
    if (errors.length) throw validation(errors);
    checkStaffLimit(w);
    return once(`staff:${key}`, () => toLiteStaff(w, createStaffRecord(w, { ...input, startDate: w.today, action: "Invitation sent" })));
  },

  async updateHouseholdStaff(session, householdId, staffId, patch, version) {
    await delay();
    const w = who(session, householdId);
    need(w, "staff.manage");
    feature(w, "hc.roles", "Full staff management");
    if (patch.propertyIds) {
      const props = propertyList(w);
      if (!patch.propertyIds.length || patch.propertyIds.some((id) => !props.some((p) => p.id === id))) throw validation([{ field: "propertyIds", code: "invalid", message: "Choose at least one of your properties." }]);
      if (patch.propertyIds.length > 1) feature(w, "hc.multi_property", "Multiple properties");
    }
    if (patch.status === "on_leave" && (!patch.leaveUntil || patch.leaveUntil < w.today)) throw validation([{ field: "leaveUntil", code: "required", message: "Choose the date they're back." }]);
    if (patch.schedule?.some((d) => d.end <= d.start)) throw validation([{ field: "schedule", code: "invalid", message: "Each day must end after it starts." }]);
    const db = householdsDb();
    const lite = hcDb().staff.get(staffId);
    if (!lite || lite.householdId !== w.h.id) throw notFound();
    const o = db.liteOverlay.get(staffId) ?? { documents: [], version: 0 };
    checkVersion(lite.version * 1000 + o.version, version);
    const wasEnded = lite.status === "ended" || Boolean(lite.employment.endDate && lite.employment.endDate <= w.today);
    if (wasEnded && patch.status && patch.status !== "ended") throw conflict("staff_ended", "This employment has ended. Invite them again to start a new one.");
    if (patch.jobRole || patch.jobTitle !== undefined || patch.employmentType || patch.schedule || patch.status === "ended") {
      lite.employment = {
        ...lite.employment,
        jobRole: patch.jobRole ?? lite.employment.jobRole,
        jobTitle: patch.jobTitle !== undefined ? patch.jobTitle || undefined : lite.employment.jobTitle,
        employmentType: patch.employmentType ?? lite.employment.employmentType,
        ...(patch.status === "ended" ? { endDate: w.today, endReason: patch.endReason?.trim() || undefined } : {}),
      };
      if (patch.schedule) lite.schedule = patch.schedule;
      if (patch.status === "ended") lite.status = "ended";
      lite.history.unshift({ id: `${staffId}_m3_${lite.version}`, at: new Date().toISOString(), actor: w.person.name, action: patch.status === "ended" ? "Employment ended" : "Role or schedule changed", detail: "Changed in HomeConnect" });
      lite.version++;
    }
    // "On leave" is an approved leave record from today, so their tasks follow the leave rules (Batch 2).
    const hc = hcDb();
    const pid = lite.personId ?? lite.id;
    const current = leaveOn(w.h.id, pid, w.today);
    if (patch.status === "on_leave") {
      if (current?.status === "approved") {
        const l = hc.leave.get(current.id)!;
        l.endDate = patch.leaveUntil!;
        l.version++;
      } else {
        const id = `lv_${nextId("m3")}`;
        hc.leave.set(id, { id, staffId: lite.id, householdId: w.h.id, type: "annual", startDate: w.today, endDate: patch.leaveUntil!, partOfDay: "full", status: "approved", createdAt: new Date().toISOString(), decidedBy: w.person.name, decidedAt: new Date().toISOString(), version: 1 });
      }
      lite.history.unshift({ id: `${staffId}_lv_${Date.now()}`, at: new Date().toISOString(), actor: w.person.name, action: "Leave approved", detail: `Until ${patch.leaveUntil}` });
    } else if (patch.status === "active" && current?.status === "approved") {
      const l = hc.leave.get(current.id)!;
      // Back today: the leave ends yesterday (or is cancelled if it only started today).
      if (l.startDate >= w.today) l.status = "cancelled";
      else l.endDate = addDaysToLocalDate(w.today, -1);
      l.version++;
    }
    db.liteOverlay.set(staffId, { ...o, propertyIds: patch.propertyIds ?? o.propertyIds, version: o.version + 1 });
    return toLiteStaff(w, lite);
  },

  async inviteStaffLogin(session, householdId, staffId, input, key) {
    await delay();
    const w = who(session, householdId);
    need(w, "staff.manage");
    feature(w, "hc.roles", "Full staff management");
    const lite = hcDb().staff.get(staffId);
    if (!lite || lite.householdId !== w.h.id) throw notFound();
    if (lite.status === "ended" || (lite.employment.endDate && lite.employment.endDate <= w.today)) throw conflict("staff_ended", "This employment has ended, so they can't get a login.");
    if (lite.login.state === "active") throw conflict("already_active", `${lite.name.split(" ")[0]} already has a login.`);
    const errors: { field: string; code: string; message: string }[] = [];
    if (input.via === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email?.trim() ?? "")) errors.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
    if (input.via === "phone" && !/^\+?[0-9 ()-]{7,20}$/.test(input.phone?.trim() ?? "")) errors.push({ field: "phone", code: "invalid", message: "Enter a phone number with the country code, like +1 415 555 0100." });
    if (input.via !== "email" && input.via !== "phone") errors.push({ field: "via", code: "required", message: "Choose how to send the invitation." });
    if (errors.length) throw validation(errors);
    return once(`login:${key}`, () => {
      const resend = lite.login.state === "invited";
      lite.login = { state: "invited", via: input.via, invitedAt: new Date().toISOString() };
      lite.invite = { name: lite.name, email: input.via === "email" ? input.email!.trim() : lite.invite?.email, phone: input.via === "phone" ? input.phone!.trim() : lite.invite?.phone };
      lite.history.unshift({ id: `${staffId}_login_${Date.now()}`, at: new Date().toISOString(), actor: w.person.name, action: resend ? "Login invitation resent" : "Login invitation sent", detail: input.via === "email" ? input.email!.trim() : input.phone!.trim() });
      lite.version++;
      return toLiteStaff(w, lite);
    });
  },

  async addStaffDocument(session, householdId, staffId, input, key) {
    await delay();
    const w = who(session, householdId);
    need(w, "staff.manage");
    feature(w, "hc.staff_documents", "Staff documents");
    const lite = hcDb().staff.get(staffId);
    if (!lite || lite.householdId !== w.h.id) throw notFound();
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name) || input.name.length > 120) errors.push({ field: "name", code: "required", message: "Choose a file." });
    if (!["contract", "id", "certificate", "other"].includes(input.kind)) errors.push({ field: "kind", code: "required", message: "Choose what kind of document this is." });
    if (!/\.(pdf|jpe?g|png|heic|docx?)$/i.test(input.name)) errors.push({ field: "file", code: "type", message: "Upload a PDF, Word document or photo." });
    if (!(input.sizeBytes > 0) || input.sizeBytes > 10 * 1024 * 1024) errors.push({ field: "file", code: "size", message: "Choose a file up to 10 MB." });
    const upload = store().uploads.get(input.uploadId);
    if (!upload || upload.campId !== `hh:${w.h.id}` || upload.status !== "ready") errors.push({ field: "file", code: "upload_missing", message: "The file didn't finish uploading. Try again." });
    if (input.expiresOn && (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn) || input.expiresOn < w.today)) errors.push({ field: "expiresOn", code: "range", message: "Choose today or a later date." });
    if (errors.length) throw validation(errors);
    return once(`doc:${key}`, () => {
      const db = householdsDb();
      const o = db.liteOverlay.get(staffId) ?? { documents: [], version: 0 };
      const doc: StaffDocument = { id: nextId("doc"), name: input.name.trim(), kind: input.kind, uploadedOn: w.today, expiresOn: input.expiresOn || undefined };
      db.liteOverlay.set(staffId, { ...o, documents: [doc, ...o.documents], version: o.version + 1 });
      lite.history.unshift({ id: `${staffId}_doc_${doc.id}`, at: new Date().toISOString(), actor: w.person.name, action: "Document uploaded", detail: doc.name });
      return toLiteStaff(w, lite);
    });
  },

  async removeStaffDocument(session, householdId, staffId, documentId, version) {
    await delay();
    const w = who(session, householdId);
    need(w, "staff.manage");
    feature(w, "hc.staff_documents", "Staff documents");
    const lite = hcDb().staff.get(staffId);
    if (!lite || lite.householdId !== w.h.id) throw notFound();
    const db = householdsDb();
    const o = db.liteOverlay.get(staffId) ?? { documents: [], version: 0 };
    checkVersion(lite.version * 1000 + o.version, version);
    if (!o.documents.some((d) => d.id === documentId)) throw notFound();
    db.liteOverlay.set(staffId, { ...o, documents: o.documents.filter((d) => d.id !== documentId), version: o.version + 1 });
    return toLiteStaff(w, lite);
  },

  async staffMessages(session, householdId, staffId) {
    await delay();
    const w = who(session, householdId);
    need(w, "staff.message");
    if (!staffList(w).some((s) => s.id === staffId)) throw notFound();
    const db = householdsDb();
    return db.messages
      .filter((m) => m.householdId === householdId && m.staffId === staffId)
      .map(({ householdId: _h, staffId: _s, fromId, ...m }) => {
        void _h;
        void _s;
        const name = personName(fromId);
        return { ...m, from: { ...m.from, name }, mine: fromId === w.person.id };
      })
      .sort((a, b) => a.at.localeCompare(b.at));
  },

  async sendStaffMessage(session, householdId, staffId, body, key) {
    await delay();
    const w = who(session, householdId);
    need(w, "staff.message");
    const s = staffList(w).find((x) => x.id === staffId);
    if (!s) throw notFound();
    if (s.status === "ended") throw conflict("staff_ended", `${s.name}'s employment has ended, so messages are closed.`);
    if (!has(body) || body.length > 2000) throw validation([{ field: "body", code: "required", message: "Write a message (up to 2,000 characters)." }]);
    return once(`msg:${key}`, () => {
      const m = { id: nextId("hmsg"), householdId, staffId, fromId: w.person.id, from: { id: w.person.id, name: w.person.name, kind: "member" as const }, body: body.trim(), at: new Date().toISOString(), mine: true };
      householdsDb().messages.push(m);
      const { householdId: _h, staffId: _s, fromId: _f, ...out } = m;
      void _h;
      void _s;
      void _f;
      return out;
    });
  },

  async householdBilling(session, householdId) {
    await delay();
    const w = who(session, householdId);
    need(w, "billing.manage");
    return { subscription: subscriptionOf(w.h), plans: planOptions(w.h), invoices: householdsDb().invoices.filter((i) => i.householdId === householdId).map(({ householdId: _h, ...i }) => (void _h, i)) };
  },

  async householdInvoices(session, householdId) {
    await delay();
    const w = who(session, householdId);
    need(w, "billing.manage");
    return householdsDb().invoices.filter((i) => i.householdId === householdId).map(({ householdId: _h, ...i }) => (void _h, i));
  },

  async householdCheckout(session, householdId, input) {
    await delay();
    const w = who(session, householdId);
    need(w, "billing.manage");
    if (!catalogOf(input.plan)) throw validation([{ field: "plan", code: "invalid", message: "Choose a plan." }]);
    if (isLite(w.h) && w.h.sub.plan === "lite") throw conflict("upgrade_required", "Upgrade from HomeConnect Lite first, so your records stay with the household.");
    const used = propertyList(w).length;
    const limit = catalogOf(input.plan)!.properties;
    if (limit !== null && used > limit) throw conflict("over_limit", `This household has ${used} properties; the ${catalogOf(input.plan)!.name} plan includes ${limit}. Nothing is deleted, but choose a plan that fits.`);
    const sessionId = nextId("hcs");
    householdsDb().checkout.set(sessionId, { householdId, plan: input.plan, interval: input.interval });
    const ret = /^\/homeconnect\/[a-z0-9-]+\/billing$/.test(input.returnUrl) ? input.returnUrl : `/homeconnect/${w.h.slug}/billing`;
    return { url: `/provider/checkout?session=${sessionId}&household=${encodeURIComponent(householdId)}&return=${encodeURIComponent(ret)}` };
  },

  async completeHouseholdCheckout(session, householdId, sessionId, outcome) {
    await delay();
    const w = who(session, householdId);
    need(w, "billing.manage");
    const db = householdsDb();
    const c = db.checkout.get(sessionId);
    if (!c || c.householdId !== householdId) throw notFound();
    db.checkout.delete(sessionId);
    if (outcome === "success") {
      const cat = catalogOf(c.plan)!;
      const today = w.today;
      const wasTrial = w.h.sub.status === "trialing" && w.h.sub.trialEndsOn && w.h.sub.trialEndsOn > today;
      w.h.sub = {
        plan: c.plan,
        interval: c.interval,
        // Paying during a trial keeps the trial; billing starts when it ends.
        status: wasTrial ? "trialing" : "active",
        trialEndsOn: wasTrial ? w.h.sub.trialEndsOn : undefined,
        renewsOn: wasTrial ? w.h.sub.trialEndsOn : addDaysToLocalDate(today, c.interval === "annual" ? 365 : 30),
        paymentMethod: { brand: "Visa", last4: "4242", expMonth: 12, expYear: 2029 },
        version: w.h.sub.version + 1,
      };
      if (!wasTrial) {
        const n = db.invoices.filter((i) => i.householdId === householdId).length + 1;
        db.invoices.unshift({
          id: nextId("hinv"),
          householdId,
          number: `HC-${householdId.slice(4, 8).toUpperCase()}-${1000 + n}`,
          issuedOn: today,
          periodFrom: today,
          periodTo: w.h.sub.renewsOn!,
          amount: { amountMinor: c.interval === "annual" ? cat.annualMinor : cat.monthlyMinor, currency: w.h.currency },
          status: "paid",
          pdfUrl: "/mock/admin/invoice-sample.pdf",
          description: `${cat.name} plan, ${c.interval}`,
        });
      }
    }
    return subscriptionOf(w.h);
  },

  async upgradePreview(session, householdId) {
    await delay();
    const w = who(session, householdId);
    need(w, "billing.manage");
    if (!isLite(w.h) || w.h.sub.plan !== "lite") throw conflict("not_lite", "This household already has full HomeConnect.");
    const hc = hcDb();
    const staff = liteStaffOf(householdId).filter((s) => s.status !== "ended");
    const tasks = [...hc.tasks.values()].filter((t) => t.householdId === householdId && !t.archivedAt);
    const checklists = [...hc.checklists.values()].filter((c) => c.householdId === householdId && !c.archivedAt);
    const groceries = [...hc.groceries.values()].filter((g) => g.householdId === householdId);
    const lists = [...hc.lists.values()].filter((l) => l.householdId === householdId);
    const members = [...householdsDb().members.values()].filter((m) => m.householdId === householdId);
    const camp = campOf(w.h);
    return {
      householdId,
      camp: camp ? { name: camp.name, houseNumber: camp.houseNumber } : undefined,
      kept: [
        { label: "Staff", count: staff.length, examples: staff.slice(0, 3).map((s) => s.name) },
        { label: "Tasks", count: tasks.length, examples: tasks.slice(0, 3).map((t) => t.title) },
        { label: "Checklists", count: checklists.length, examples: checklists.slice(0, 2).map((c) => c.revisions.at(-1)!.title) },
        { label: "Grocery items", count: groceries.length, examples: groceries.slice(0, 3).map((g) => g.name) },
        { label: "Shopping lists", count: lists.length, examples: lists.slice(0, 2).map((l) => l.title) },
        { label: "Family members", count: members.length, examples: members.slice(0, 3).map((m) => toMember(w, m).name) },
      ],
      plans: planOptions(w.h),
    };
  },

  async upgradeHousehold(session, householdId, input, key) {
    await delay();
    const w = who(session, householdId);
    need(w, "billing.manage");
    if (!isLite(w.h)) throw conflict("not_lite", "This household already has full HomeConnect.");
    if (!catalogOf(input.plan)) throw validation([{ field: "plan", code: "invalid", message: "Choose a plan." }]);
    return once(`upgrade:${key}`, () => {
      if (w.h.sub.plan !== "lite") throw conflict("already_upgraded", "This household was upgraded a moment ago.");
      // Same household id; the Lite records stay where they are. Only the subscription changes.
      startTrial(w.h, input.plan, input.interval);
      w.h.upgradedOn = w.today;
      w.h.version++;
      return { household: toHousehold(who(session, householdId)) };
    });
  },

  // ---- Staff workspace (Batch 4) ----
  async myStaffWorkplaces(session) {
    await delay();
    const person = personFrom(session);
    return [...hcDb().staff.values()]
      .filter((s) => s.accountId === person.id && s.login.state === "active" && householdsDb().households.has(s.householdId))
      .map((s) => workplaceOf(s))
      .sort((a, b) => Number(a.status === "ended") - Number(b.status === "ended") || a.name.localeCompare(b.name));
  },

  async staffSelfProfile(session, householdId) {
    await delay();
    const { s, h } = selfWho(session, householdId);
    const overlay = householdsDb().liteOverlay.get(s.id);
    const props = [...householdsDb().properties.values()].filter((p) => p.householdId === h.id);
    const mine = overlay?.propertyIds ?? props.filter((p) => p.primary).map((p) => p.id);
    return {
      workplace: workplaceOf(s),
      startDate: s.employment.startDate,
      schedule: s.schedule,
      properties: props.filter((p) => mine.includes(p.id)).map((p) => ({ id: p.id, name: p.name, city: p.city })),
      email: s.invite?.email,
      phone: s.invite?.phone,
      employers: employersOf(h),
    };
  },

  async staffSelfMessages(session, householdId) {
    await delay();
    const { s, h } = selfWho(session, householdId, true);
    return {
      employers: employersOf(h),
      messages: householdsDb()
        .messages.filter((m) => m.householdId === h.id && m.staffId === s.id)
        .map((m) => ({ id: m.id, from: { id: m.fromId, name: m.fromId === s.id ? s.name : personName(m.fromId), kind: m.fromId === s.id ? ("staff" as const) : ("member" as const) }, body: m.body, at: m.at, mine: m.fromId === s.id }))
        .sort((a, b) => a.at.localeCompare(b.at)),
    };
  },

  async sendStaffSelfMessage(session, householdId, body, key) {
    await delay();
    const { s, h } = selfWho(session, householdId, true);
    if (!has(body) || body.length > 2000) throw validation([{ field: "body", code: "required", message: "Write a message (up to 2,000 characters)." }]);
    if (!employersOf(h).length) throw forbidden("Nobody in this household can receive staff messages yet. Ask your employer to turn on “Message staff” for their role.");
    return once(`selfmsg:${key}`, () => {
      const m = { id: nextId("hmsg"), householdId: h.id, staffId: s.id, fromId: s.id, from: { id: s.id, name: s.name, kind: "staff" as const }, body: body.trim(), at: new Date().toISOString(), mine: true };
      householdsDb().messages.push(m);
      return { id: m.id, from: m.from, body: m.body, at: m.at, mine: true };
    });
  },
};

// ---- Staff workspace helpers (Batch 4) -----------------------------------------------------------------------------

/** The account's own staff record in a standalone household. Anyone else gets 404, like a household that doesn't exist. */
function staffAccountOf(session: Session, householdId: string) {
  const person = personFrom(session);
  const db = householdsDb();
  const h = db.households.get(householdId) ?? [...db.households.values()].find((x) => x.slug === householdId);
  const s = h ? [...hcDb().staff.values()].find((x) => x.householdId === h.id && x.accountId === person.id && x.login.state === "active") : undefined;
  if (!h || !s) throw notFound();
  return { h, s, person, today: todayIn(h.timeZone) };
}

function selfWho(session: Session, householdId: string, open = false) {
  const a = staffAccountOf(session, householdId);
  const ended = a.s.status === "ended" || Boolean(a.s.employment.endDate && a.s.employment.endDate <= a.today);
  if (ended && open) throw forbidden(`Your work with ${a.h.name} has ended, so messages are closed.`);
  return a;
}

function workplaceOf(s: StoredStaff): StaffWorkplace {
  const h = householdsDb().households.get(s.householdId)!;
  const today = todayIn(h.timeZone);
  const ended = s.status === "ended" || Boolean(s.employment.endDate && s.employment.endDate <= today);
  const leave = ended ? undefined : leaveOn(h.id, s.personId ?? s.id, today);
  return {
    householdId: h.id,
    slug: h.slug,
    name: h.name,
    timeZone: h.timeZone,
    currency: h.currency,
    staffId: s.id,
    jobRole: s.employment.jobRole,
    jobTitle: s.employment.jobTitle,
    employmentType: s.employment.employmentType,
    status: ended ? "ended" : leave?.status === "approved" ? "on_leave" : "active",
    endDate: s.employment.endDate,
  };
}

/** Family members whose role includes "Message staff": the only people a staff member can write to. */
function employersOf(h: StoredHousehold): AuthorizedEmployer[] {
  return [...householdsDb().members.values()]
    .filter((m) => m.householdId === h.id && m.status === "active" && permissionsOf(h, m.role).includes("staff.message"))
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
    .map((m) => ({ personId: m.personId, name: store().people.find((p) => p.id === m.personId)?.name ?? m.name ?? "Household member", role: m.role }));
}

// ---- Standalone scope for the shared HomeConnect adapter (Batch 2) --------------------------------------------------

const STAFF_ROLES: HouseholdPermission[] = ["staff.manage"];
registerStandalone({
  who(session, householdId) {
    const w = who(session, householdId);
    // A camp Lite household stays read-only here until it upgrades (it keeps working in the camp).
    if (isLite(w.h) && w.h.sub.plan === "lite") throw problem(423, "plan_locked", "Full HomeConnect", "Upgrade this household to use full HomeConnect here. HomeConnect Lite keeps working in your camp.", { feature: "hc.core" } as never);
    if (!w.features.includes("hc.core")) throw problem(423, "plan_locked", "Plan ended", "Your household's plan has ended. Choose a plan to use HomeConnect again. Your records are kept.", { feature: "hc.core" } as never);
    return {
      personId: w.person.id,
      name: w.person.name,
      householdId: w.h.id,
      manager: STAFF_ROLES.every((p) => w.perms.includes(p)),
      permissions: w.perms,
      features: w.features,
      tz: w.h.timeZone,
      today: w.today,
      currency: w.h.currency,
    };
  },
  adults(householdId) {
    const db = householdsDb();
    const h = db.households.get(householdId);
    if (!h || isLite(h)) return undefined;
    return [...db.members.values()].filter((m) => m.householdId === householdId && m.status === "active" && m.role !== "viewer").map((m) => m.personId);
  },
  liteRole(householdId, personId) {
    const db = householdsDb();
    const h = db.households.get(householdId);
    const m = db.members.get(`${householdId}~${personId}`);
    return h && m && permissionsOf(h, m.role).includes("staff.manage") ? "manager" : "contributor";
  },
  properties(householdId) {
    return [...householdsDb().properties.values()].filter((p) => p.householdId === householdId).map((p) => p.id);
  },
  tz(householdId) {
    return householdsDb().households.get(householdId)?.timeZone;
  },
  currency(householdId) {
    return householdsDb().households.get(householdId)?.currency;
  },
  name(householdId) {
    return householdsDb().households.get(householdId)?.name;
  },
  staffAccount(session, householdId) {
    const { s, h, today } = staffAccountOf(session, householdId);
    return { staffId: s.id, name: s.name, tz: h.timeZone, today };
  },
});
