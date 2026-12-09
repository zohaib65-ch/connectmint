// ADM-01…06 mock: overview and headcount, users and roles, invitations and codes, households and residents,
// CSV import and correction requests. Writes change the core store, so access, the shell and headcount follow.

import "server-only";
import type { AdminApi } from "./contract";
import type {
  AdminHousehold,
  AdminResident,
  AdminUser,
  Correction,
  EnrollmentCode,
  ImportJob,
  ImportRow,
  Invitation,
  UserStatus,
} from "./types";
import type { RoleKey } from "../../types";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { headcount } from "../../mock/derive";
import { isBlocked, memberKey, overrides } from "../../mock/overrides";
import { emit, store } from "../../mock/store";
import type { SeedHousehold, SeedPerson } from "@/demo-data/people";
import { childrenHiddenHouseholds, correctionDecidedElsewhere, lastActiveMinutes } from "@/demo-data/admin";
import { roleLabels } from "@/lib/permissions/keys";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { delegationDb } from "../delegations/mock-shared";
import {
  adminDb,
  adminWho,
  bump,
  campById,
  checkVersion,
  dateDays,
  isoDays,
  nextAdminId,
  nowIso,
  paginate,
  personById,
  recordAudit,
  splitName,
  versionOf,
  writable,
} from "./mock-shared";

// ---------------------------------------------------------------- helpers

const membershipOf = (p: SeedPerson, campId: string) => p.memberships.find((m) => m.campId === campId);
const campPeople = (campId: string) => store().people.filter((p) => membershipOf(p, campId));
const householdsIn = (campId: string) => store().households.filter((h) => h.campId === campId);
const householdById = (campId: string, id: string) => {
  const h = store().households.find((x) => x.id === id && x.campId === campId);
  if (!h) throw notFound();
  return h;
};
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const houseOk = (n: string) => /^[A-Za-z0-9-]{1,10}$/.test(n);

function emitHeadcount(campId: string) {
  emit(campId, { topic: "camp:headcount", type: "headcount.updated", occurredAt: nowIso(), data: headcount(campId) });
}

function activeAdmins(campId: string) {
  return campPeople(campId).filter((p) => membershipOf(p, campId)?.roles.includes("camp_admin") && !isBlocked(campId, p.id));
}
function guardLastAdmin(campId: string, personId: string) {
  const admins = activeAdmins(campId);
  if (admins.length === 1 && admins[0]?.id === personId)
    throw conflict("last_admin", "This is the camp's only admin. Make someone else an admin first.");
}

function signOut(campId: string, personId: string) {
  emit(campId, { topic: `user:${personId}`, type: "user.access", occurredAt: nowIso(), data: { reason: "membership_changed" } });
}

const statusOfUser = (campId: string, p: SeedPerson): UserStatus =>
  isBlocked(campId, p.id) ? "suspended" : membershipOf(p, campId)?.status === "pending_verification" ? "pending_verification" : "active";

function toUser(campId: string, p: SeedPerson, selfId: string): AdminUser {
  const m = membershipOf(p, campId);
  const house = m?.householdId ? store().households.find((h) => h.id === m.householdId)?.houseNumber : undefined;
  const scoped: AdminUser["scoped"] = [];
  for (const c of store().committees.filter((x) => x.campId === campId)) {
    if (c.chairId === p.id) scoped.push({ kind: "committee", label: `Chair, ${c.name}`, href: `/committees/${c.id}/members` });
  }
  for (const d of delegationDb().delegations.filter((x) => x.campId === campId && x.personId === p.id && x.status === "active"))
    scoped.push({ kind: "delegation", label: `Coordinator, ${d.customName ?? d.areaLabel}`, href: `/admin/delegations/${d.id}` });
  const minutes = lastActiveMinutes[p.id];
  return {
    id: p.id,
    name: p.name,
    email: p.email,
    ...(house ? { house } : {}),
    roles: m?.roles ?? [],
    scoped,
    status: statusOfUser(campId, p),
    ...(minutes !== undefined ? { lastActiveAt: new Date(Date.now() - minutes * 60_000).toISOString() } : {}),
    isSelf: p.id === selfId,
    version: versionOf(`user:${p.id}`),
  };
}

/** Roles managed on ADM-02. Committee roles live on COM-05 and coordinator roles on ADM-13…15. */
const CAMP_ROLES: RoleKey[] = [
  "resident",
  "guardian",
  "finance_officer",
  "camp_admin",
  "bus_volunteer",
  "maintenance_crew",
  "household_staff",
];
const roleDescriptions: Partial<Record<RoleKey, string>> = {
  resident: "Lives in the camp: home, directory, events, groups and the Camp Guide.",
  guardian: "Manages children's details and bus enrolment for their household.",
  finance_officer: "Approves and records spending, budgets and payments.",
  camp_admin: "Runs the camp: people, content, delegations, settings and billing.",
  bus_volunteer: "Claims bus duty shifts.",
  maintenance_crew: "Works maintenance requests assigned to them.",
  household_staff: "Works for a household through HomeConnect.",
  committee_member: "Joins a committee to help plan its events.",
};

/** Users who staleness-test the role editor: their first save answers 412 (ADM-02 scenario). */
const staleOnce = new Set(["user:u_karim"]);

function toHousehold(campId: string, h: SeedHousehold): AdminHousehold {
  const db = adminDb();
  const primaryId = db.primary.get(h.id) ?? h.adultIds[0];
  const primary = primaryId ? personById(primaryId) : undefined;
  return {
    id: h.id,
    houseNumber: h.houseNumber,
    ...(primary ? { primaryContact: { id: primary.id, name: primary.name } } : {}),
    adults: h.adultIds.length,
    status: h.status,
    since: db.householdSince.get(h.id) ?? dateDays(-400 + (Number.parseInt(h.houseNumber, 10) % 300 || 50)),
    version: versionOf(`household:${h.id}`),
  };
}

function toResident(campId: string, p: SeedPerson): AdminResident {
  const m = membershipOf(p, campId);
  const h = m?.householdId ? store().households.find((x) => x.id === m.householdId) : undefined;
  const { firstName, lastName } = splitName(p.name);
  const status =
    isBlocked(campId, p.id) || h?.status === "inactive"
      ? "inactive"
      : m?.status === "pending_verification" || h?.status === "pending_verification"
        ? "pending_verification"
        : "active";
  return {
    id: p.id,
    name: p.name,
    firstName,
    lastName,
    email: p.email,
    ...(p.phone ? { phone: p.phone } : {}),
    ...(h ? { householdId: h.id, house: h.houseNumber } : {}),
    verified: !m?.unverified && m?.status !== "pending_verification",
    status,
    primary: !!h && (adminDb().primary.get(h.id) ?? h.adultIds[0]) === p.id,
    isAdmin: !!m?.roles.includes("camp_admin"),
    version: versionOf(`resident:${p.id}`),
  };
}

const formerHousehold = new Map<string, string>();

function codeStatus(c: ReturnType<typeof adminDb>["codes"][number]): EnrollmentCode["status"] {
  if (c.revoked) return "revoked";
  if (Date.parse(c.expiresAt) < Date.now()) return "expired";
  if (c.maxUses !== undefined && c.uses >= c.maxUses) return "exhausted";
  return "active";
}
const toCode = (c: ReturnType<typeof adminDb>["codes"][number]): EnrollmentCode => ({
  id: c.id,
  label: c.label,
  code: c.code,
  uses: c.uses,
  ...(c.maxUses !== undefined ? { maxUses: c.maxUses } : {}),
  ...(c.house ? { house: c.house } : {}),
  expiresAt: c.expiresAt,
  status: codeStatus(c),
  adminVerifies: c.adminVerifies,
  joinUrl: `https://app.collabmint.example/join/${c.code}`,
  qrImageUrl: "/mock/admin/enrollment-qr.svg",
});

function invitationStatus(i: ReturnType<typeof adminDb>["invitations"][number]): Invitation["status"] {
  if (i.status === "pending" && Date.parse(i.expiresAt) < Date.now()) return "expired";
  return i.status;
}
const toInvitation = (i: ReturnType<typeof adminDb>["invitations"][number]): Invitation => ({
  id: i.id,
  email: i.email,
  role: i.role,
  ...(i.house ? { house: i.house } : {}),
  invitedBy: personById(i.invitedById)?.name ?? "A camp admin",
  status: invitationStatus(i),
  expiresAt: i.expiresAt,
  createdAt: i.createdAt,
});

const actor = (w: ReturnType<typeof adminWho>) => ({ name: w.person.name, roleLabel: w.roleLabel });

// ---------------------------------------------------------------- CSV import (ADM-05)

const IMPORT_FIRST = [
  "Amal",
  "Bilal",
  "Chloe",
  "Dev",
  "Elif",
  "Farid",
  "Greta",
  "Hugo",
  "Iman",
  "Jonas",
  "Kira",
  "Luis",
  "Maya",
  "Nils",
  "Omar",
  "Pia",
  "Rami",
  "Sara",
  "Theo",
  "Uma",
  "Vera",
  "Wael",
  "Yara",
  "Zaid",
  "Anya",
  "Ben",
  "Cleo",
  "Dana",
  "Emil",
  "Faye",
  "Gil",
  "Hana",
  "Ivo",
  "Jada",
  "Kai",
  "Lena",
  "Milo",
  "Nora",
  "Otto",
  "Rhea",
];
const IMPORT_LAST = ["Aziz", "Berg", "Costa", "Duarte", "Evans", "Farah", "Grant", "Holm", "Ito", "Jansen"];

/** The ADM-05 scenario preview: 34 ready, 3 warnings, 2 errors, 1 duplicate and 1 child row (rejected). */
function scenarioRows(mode: "add_only" | "add_update"): ImportRow[] {
  const rows: ImportRow[] = IMPORT_FIRST.map((first, i) => {
    const last = IMPORT_LAST[i % 10] ?? "Aziz";
    const house = String(400 + Math.floor(i / 2));
    return {
      row: i + 2,
      house,
      name: `${first} ${last}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@alder.example`,
      action: "create",
      kind: "ok",
      issues: [],
    };
  });
  const set = (i: number, patch: Partial<ImportRow>) => {
    const r = rows[i];
    if (r) rows[i] = { ...r, ...patch };
  };
  set(7, { house: "", action: "skip", kind: "error", issues: [{ column: "house_number", message: "House number is missing." }] });
  set(12, {
    email: "maya.holm@alder",
    action: "skip",
    kind: "error",
    issues: [{ column: "email", message: '"maya.holm@alder" isn\'t a valid email address.' }],
  });
  set(20, {
    email: "noor.haddad@alder.example",
    name: "Noor Haddad",
    house: "214",
    action: mode === "add_update" ? "update" : "skip",
    kind: "duplicate",
    issues: [
      {
        column: "email",
        message:
          mode === "add_update" ? "Already a member. Their details will be updated." : 'Already a member. Skipped in "Add new only" mode.',
      },
    ],
  });
  for (const i of [3, 15, 28])
    set(i, { kind: "warning", issues: [{ column: "phone", message: "Phone has no country code. It's saved as +971." }] });
  rows.push({
    row: 42,
    house: "418",
    name: "Child row",
    email: "",
    action: "skip",
    kind: "error",
    issues: [{ column: "first_name", message: "Children can't be imported. Guardians add children from My household." }],
  });
  return rows;
}

function countsOf(rows: ImportRow[]) {
  const creates = rows.filter((r) => r.action === "create");
  const houses = new Set(creates.map((r) => r.house));
  return {
    rows: rows.length,
    ready: rows.filter((r) => r.kind === "ok").length,
    warnings: rows.filter((r) => r.kind === "warning").length,
    errors: rows.filter((r) => r.kind === "error").length,
    duplicates: rows.filter((r) => r.kind === "duplicate").length,
    newHouseholds: houses.size,
    newResidents: creates.length,
    updates: rows.filter((r) => r.action === "update").length,
  };
}

/** Moves a job through validating → ready and committing → committed on read, as polling would see it. */
function tickImport(job: NonNullable<ReturnType<ReturnType<typeof adminDb>["imports"]["get"]>>) {
  const now = Date.now();
  if (job.status === "validating") {
    const elapsed = now - job.startedAt;
    job.progress = Math.min(job.counts.rows, Math.round((elapsed / 4000) * job.counts.rows));
    if (elapsed >= 4000) {
      job.status = job.fileName.toLowerCase().includes("broken") ? "failed" : "ready";
      job.progress = job.counts.rows;
    }
  }
  if ((job.status === "ready" || job.status === "validating") && Date.parse(job.expiresAt) < now) job.status = "expired";
  if (job.status === "committing" && job.commitAt && now - job.commitAt >= 3000) {
    commitRows(job);
    job.status = "committed";
  }
}

function commitRows(job: NonNullable<ReturnType<ReturnType<typeof adminDb>["imports"]["get"]>>) {
  const s = store();
  let households = 0;
  let residents = 0;
  let updated = 0;
  for (const r of job.rows) {
    if (r.action === "update") {
      updated += 1;
      continue;
    }
    if (r.action !== "create") continue;
    let h = s.households.find((x) => x.campId === job.campId && x.houseNumber === r.house && x.status !== "inactive");
    if (!h) {
      h = {
        id: nextAdminId("hh"),
        campId: job.campId,
        houseNumber: r.house,
        name: `${r.name.split(" ").at(-1)} household`,
        adultIds: [],
        children: [],
        busStatus: "not_eligible",
        status: "active",
      };
      s.households.push(h);
      adminDb().householdSince.set(h.id, dateDays(0));
      households += 1;
    }
    const id = nextAdminId("u_imp");
    s.people.push({
      id,
      name: r.name,
      email: r.email,
      directoryVisible: true,
      memberships: [{ campId: job.campId, roles: ["resident"], householdId: h.id }],
    });
    h.adultIds.push(id);
    residents += 1;
  }
  job.result = { households, residents, updated, skipped: job.rows.filter((r) => r.action === "skip").length };
  emitHeadcount(job.campId);
}

const publicJob = (j: ImportJob & { campId: string }): ImportJob => {
  const { campId: _campId, ...rest } = j as ImportJob & { campId: string; rows?: unknown; startedAt?: unknown; commitAt?: unknown };
  void _campId;
  const { rows: _r, startedAt: _s, commitAt: _c, ...out } = rest as ImportJob & { rows?: unknown; startedAt?: unknown; commitAt?: unknown };
  void _r;
  void _s;
  void _c;
  return out;
};

// ---------------------------------------------------------------- corrections

function toCorrection(c: ReturnType<typeof adminDb>["corrections"][number]): Correction {
  const h = store().households.find((x) => x.id === c.householdId);
  return {
    id: c.id,
    householdId: c.householdId,
    house: h?.houseNumber ?? "",
    requestedBy: { id: c.requestedById, name: personById(c.requestedById)?.name ?? "A resident" },
    fieldLabel: c.fieldLabel,
    ...(c.concernsChild ? {} : { current: c.current, requested: c.requested }),
    ...(c.note ? { note: c.note } : {}),
    concernsChild: c.concernsChild,
    status: c.status,
    createdAt: c.createdAt,
    ...(c.decidedBy ? { decidedBy: c.decidedBy, decidedAt: c.decidedAt, reason: c.reason } : {}),
    version: c.version,
  };
}

// ---------------------------------------------------------------- the API

export const adminPeopleMock: Pick<
  AdminApi,
  | "adminOverview"
  | "adminHeadcount"
  | "adminUsers"
  | "adminUser"
  | "assignableRoles"
  | "saveUserRoles"
  | "suspendUser"
  | "restoreUser"
  | "invitations"
  | "sendInvitations"
  | "resendInvitation"
  | "revokeInvitation"
  | "enrollmentCodes"
  | "createEnrollmentCode"
  | "revokeEnrollmentCode"
  | "adminHouseholds"
  | "adminHousehold"
  | "householdChildren"
  | "addHousehold"
  | "setPrimaryContact"
  | "verifyHousehold"
  | "moveHousehold"
  | "deactivateHousehold"
  | "reactivateHousehold"
  | "adminResidents"
  | "addResident"
  | "updateResident"
  | "verifyResident"
  | "moveResident"
  | "deactivateResident"
  | "reactivateResident"
  | "residentImports"
  | "startResidentImport"
  | "residentImport"
  | "residentImportRows"
  | "commitResidentImport"
  | "cancelResidentImport"
  | "corrections"
  | "approveCorrection"
  | "rejectCorrection"
  | "householdHistory"
> = {
  async adminOverview(session, campId) {
    await delay();
    const w = adminWho(session, campId);
    const db = adminDb();
    const features = featuresForPlan(w.camp.plan);
    const soon = Date.now() + 14 * 86_400_000;
    const attention = [
      { key: "corrections" as const, count: db.corrections.filter((c) => c.campId === campId && c.status === "open").length },
      { key: "pending_households" as const, count: householdsIn(campId).filter((h) => h.status === "pending_verification").length },
      ...(features.includes("marketplace")
        ? [{ key: "staff_listings" as const, count: db.listings.filter((l) => l.campId === campId && l.status === "pending").length }]
        : []),
      { key: "moderation" as const, count: campId === "camp_alder" ? 2 : 0 },
      {
        key: "expiring_delegations" as const,
        count: delegationDb().delegations.filter(
          (d) => d.campId === campId && d.status === "active" && d.expiresAt && Date.parse(d.expiresAt) < soon,
        ).length,
      },
      {
        key: "failed_imports" as const,
        count: [...db.imports.values()].filter((j) => j.campId === campId && j.status === "failed").length,
      },
    ].filter((a) => a.count > 0);
    const camp = campById(campId);
    const setupIncomplete = [
      ...(!camp?.mapImageUrl ? [{ key: "map", label: "Publish your camp map", href: "/admin/map" }] : []),
      ...(!store().committees.some((c) => c.campId === campId)
        ? [{ key: "committees", label: "Create your first committee", href: "/committees/new" }]
        : []),
    ];
    const st = overrides().campStatus.get(campId);
    return {
      campStatus: st?.status ?? "active",
      ...(st?.graceEndsAt ? { graceEndsAt: st.graceEndsAt } : {}),
      setupIncomplete,
      attention,
      headcount: headcount(campId),
    };
  },

  async adminHeadcount(session, campId) {
    await delay();
    adminWho(session, campId);
    return headcount(campId);
  },

  async adminUsers(session, campId, q) {
    await delay();
    const w = adminWho(session, campId, "admin.access", "Only camp admins can manage users and roles.");
    let list = campPeople(campId);
    if (q.eligibleFor === "delegation")
      list = list.filter((p) => {
        const m = membershipOf(p, campId);
        return !!m?.roles.includes("resident") && !m.unverified && m.status !== "pending_verification" && !isBlocked(campId, p.id);
      });
    const text = q.q?.trim().toLowerCase();
    let users = list.map((p) => toUser(campId, p, w.person.id));
    if (text) users = users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(text));
    if (q.role) users = users.filter((u) => u.roles.includes(q.role as RoleKey));
    if (q.status) users = users.filter((u) => u.status === q.status);
    if (q.house) users = users.filter((u) => u.house === q.house);
    users.sort((a, b) =>
      q.sort === "-lastActiveAt"
        ? (b.lastActiveAt ?? "").localeCompare(a.lastActiveAt ?? "")
        : q.sort === "-name"
          ? b.name.localeCompare(a.name)
          : a.name.localeCompare(b.name),
    );
    return paginate(users, q.page, 20);
  },

  async adminUser(session, campId, userId) {
    await delay();
    const w = adminWho(session, campId);
    const p = personById(userId);
    if (!p || !membershipOf(p, campId)) throw notFound();
    return toUser(campId, p, w.person.id);
  },

  async assignableRoles(session, campId) {
    await delay();
    const w = adminWho(session, campId, "members.manage", "Only camp admins and coordinators who manage members can send invitations.");
    const roles: RoleKey[] = w.isAdmin ? [...CAMP_ROLES, "committee_member"] : ["committee_member", "resident"];
    return roles.map((role) => ({ role, label: roleLabels[role], description: roleDescriptions[role] ?? "" }));
  },

  async saveUserRoles(session, campId, userId, roles, version) {
    await delay();
    const w = adminWho(session, campId, "admin.access", "Only camp admins can manage users and roles.");
    writable(campId);
    const p = personById(userId);
    const m = p ? membershipOf(p, campId) : undefined;
    if (!p || !m) throw notFound();
    const key = `user:${userId}`;
    if (staleOnce.delete(key)) {
      bump(key);
      throw problem(412, "precondition_failed", "Changed by someone else", "Another admin changed these roles. We loaded the current set.");
    }
    checkVersion(key, version);
    const campRoles = roles.filter((r) => CAMP_ROLES.includes(r));
    if (!campRoles.length && !isBlocked(campId, userId))
      throw validation([{ field: "roles", code: "required", message: "Pick at least one role, or suspend access instead." }]);
    if (m.roles.includes("camp_admin") && !campRoles.includes("camp_admin")) guardLastAdmin(campId, userId);
    const before = m.roles.map((r) => roleLabels[r]).join(", ");
    const kept = m.roles.filter((r) => !CAMP_ROLES.includes(r));
    m.roles = [...new Set([...campRoles, ...kept])];
    bump(key);
    recordAudit(campId, actor(w), {
      category: "roles",
      action: "Changed roles",
      target: { type: "user", id: userId, label: p.name, href: `/admin/users?q=${encodeURIComponent(p.name)}` },
      before: { Roles: before },
      after: { Roles: m.roles.map((r) => roleLabels[r]).join(", ") },
    });
    emit(campId, { topic: `user:${userId}`, type: "access.changed", occurredAt: nowIso(), data: {} });
    return toUser(campId, p, w.person.id);
  },

  async suspendUser(session, campId, userId, reason) {
    await delay();
    const w = adminWho(session, campId, "admin.access", "Only camp admins can manage users and roles.");
    writable(campId);
    const p = personById(userId);
    if (!p || !membershipOf(p, campId)) throw notFound();
    if (userId === w.person.id) throw forbidden("You can't suspend your own access.");
    if (reason.trim().length < 5 || reason.length > 500)
      throw validation([{ field: "reason", code: "length", message: "Add a reason so other admins know why access was suspended." }]);
    guardLastAdmin(campId, userId);
    overrides().blocked.add(memberKey(campId, userId));
    bump(`user:${userId}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Suspended access",
      target: { type: "user", id: userId, label: p.name },
      reason,
      before: { Status: "Active" },
      after: { Status: "Suspended" },
    });
    signOut(campId, userId);
    return toUser(campId, p, w.person.id);
  },

  async restoreUser(session, campId, userId) {
    await delay();
    const w = adminWho(session, campId, "admin.access", "Only camp admins can manage users and roles.");
    writable(campId);
    const p = personById(userId);
    if (!p || !membershipOf(p, campId)) throw notFound();
    overrides().blocked.delete(memberKey(campId, userId));
    bump(`user:${userId}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Restored access",
      target: { type: "user", id: userId, label: p.name },
      before: { Status: "Suspended" },
      after: { Status: "Active" },
    });
    return toUser(campId, p, w.person.id);
  },

  async invitations(session, campId, q) {
    await delay();
    const w = adminWho(session, campId, "members.manage", "Only camp admins and coordinators who manage members can send invitations.");
    let list = adminDb()
      .invitations.filter((i) => i.campId === campId && (w.isAdmin || i.invitedById === w.person.id))
      .map(toInvitation);
    if (q.status) list = list.filter((i) => i.status === q.status);
    const text = q.q?.trim().toLowerCase();
    if (text) list = list.filter((i) => i.email.toLowerCase().includes(text));
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(list, q.page, 20);
  },

  async sendInvitations(session, campId, input) {
    await delay();
    const w = adminWho(session, campId, "members.manage", "Only camp admins and coordinators who manage members can send invitations.");
    writable(campId);
    const allowed: RoleKey[] = w.isAdmin ? [...CAMP_ROLES, "committee_member"] : ["committee_member", "resident"];
    if (!allowed.includes(input.role))
      throw problem(403, "out_of_scope", "Outside your delegation", "You can only invite people to roles inside your delegation.");
    const emails = [...new Set(input.emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
    if (!emails.length) throw validation([{ field: "emails", code: "required", message: "Enter at least one email address." }]);
    if (emails.length > 100) throw validation([{ field: "emails", code: "too_many", message: "Invite up to 100 people at a time." }]);
    const bad = emails.find((e) => !emailOk(e));
    if (bad) throw validation([{ field: "emails", code: "invalid", message: `"${bad}" isn't a valid email address.` }]);
    if (input.role === "resident") {
      if (!input.house) throw validation([{ field: "house", code: "required", message: "Choose the house these residents live in." }]);
      if (!householdsIn(campId).some((h) => h.houseNumber === input.house && h.status !== "inactive"))
        throw validation([
          { field: "house", code: "unknown", message: `House ${input.house} isn't set up yet. Add it in Residents and households first.` },
        ]);
    }
    const recent = adminDb().invitations.filter((i) => i.campId === campId && Date.now() - Date.parse(i.createdAt) < 3_600_000).length;
    if (recent + emails.length > 200)
      throw problem(429, "rate_limited", "Too many invitations", "You've sent a lot of invitations. Try again in 30 minutes.");
    const skipped: { email: string; reason: string }[] = [];
    let sent = 0;
    for (const email of emails) {
      if (campPeople(campId).some((p) => p.email.toLowerCase() === email)) {
        skipped.push({ email, reason: "Already a member" });
        continue;
      }
      if (adminDb().invitations.some((i) => i.campId === campId && i.email === email && invitationStatus(i) === "pending")) {
        skipped.push({ email, reason: "Already invited" });
        continue;
      }
      adminDb().invitations.unshift({
        id: nextAdminId("inv"),
        campId,
        email,
        role: input.role,
        ...(input.house ? { house: input.house } : {}),
        invitedById: w.person.id,
        status: "pending",
        createdDay: 0,
        expiresDay: 7,
        createdAt: nowIso(),
        expiresAt: isoDays(7),
      });
      sent += 1;
    }
    if (sent)
      recordAudit(campId, actor(w), {
        category: "people",
        action: `Sent ${sent} invitation${sent === 1 ? "" : "s"}`,
        target: { type: "invitation", id: "batch", label: roleLabels[input.role], href: "/admin/invitations" },
      });
    return { sent, skipped };
  },

  async resendInvitation(session, campId, invitationId) {
    await delay();
    const w = adminWho(session, campId, "members.manage");
    writable(campId);
    const inv = adminDb().invitations.find(
      (i) => i.id === invitationId && i.campId === campId && (w.isAdmin || i.invitedById === w.person.id),
    );
    if (!inv) throw notFound();
    // ADM-03 scenario: inv_6 is accepted just before the resend lands.
    if (inv.id === "inv_6" && inv.status === "pending") {
      inv.status = "accepted";
      throw conflict("invitation_used", "This invitation was just accepted.");
    }
    if (invitationStatus(inv) !== "pending") throw conflict("invitation_used", "This invitation was just accepted.");
    inv.expiresAt = isoDays(7);
    return toInvitation(inv);
  },

  async revokeInvitation(session, campId, invitationId) {
    await delay();
    const w = adminWho(session, campId, "members.manage");
    writable(campId);
    const inv = adminDb().invitations.find(
      (i) => i.id === invitationId && i.campId === campId && (w.isAdmin || i.invitedById === w.person.id),
    );
    if (!inv) throw notFound();
    if (invitationStatus(inv) !== "pending") throw conflict("already_decided", "This invitation isn't pending any more.");
    inv.status = "revoked";
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Revoked invitation",
      target: { type: "invitation", id: inv.id, label: inv.email },
    });
    return toInvitation(inv);
  },

  async enrollmentCodes(session, campId) {
    await delay();
    adminWho(session, campId, "members.manage");
    return adminDb()
      .codes.filter((c) => c.campId === campId)
      .map(toCode);
  },

  async createEnrollmentCode(session, campId, input) {
    await delay();
    const w = adminWho(session, campId, "members.manage");
    writable(campId);
    const errors: { field: string; code: string; message: string }[] = [];
    if (input.label.trim().length < 3 || input.label.length > 60)
      errors.push({ field: "label", code: "length", message: 'Give the code a name, such as "Spring move-ins".' });
    if (input.house && !householdsIn(campId).some((h) => h.houseNumber === input.house))
      errors.push({ field: "house", code: "unknown", message: `House ${input.house} isn't set up yet.` });
    if (input.maxUses !== undefined && (!Number.isInteger(input.maxUses) || input.maxUses < 1 || input.maxUses > 1000))
      errors.push({ field: "maxUses", code: "range", message: "Enter a whole number between 1 and 1,000." });
    const today = dateDays(0);
    if (!input.expiresOn || input.expiresOn <= today || input.expiresOn > dateDays(90))
      errors.push({ field: "expiresOn", code: "range", message: "Pick an expiry date within the next 90 days." });
    if (errors.length) throw validation(errors);
    const slug = campById(campId)?.slug.toUpperCase() ?? "CAMP";
    const code = {
      id: nextAdminId("code"),
      campId,
      label: input.label.trim(),
      code: `${slug}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      uses: 0,
      ...(input.maxUses ? { maxUses: input.maxUses } : {}),
      ...(input.house ? { house: input.house } : {}),
      expiresDay: 0,
      expiresAt: `${input.expiresOn}T20:00:00.000Z`,
      revoked: false,
      adminVerifies: w.isAdmin ? input.adminVerifies : true,
    };
    adminDb().codes.unshift(code);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Created enrollment code",
      target: { type: "enrollment_code", id: code.id, label: code.label, href: "/admin/invitations?tab=codes" },
    });
    return toCode(code);
  },

  async revokeEnrollmentCode(session, campId, codeId) {
    await delay();
    const w = adminWho(session, campId, "members.manage");
    writable(campId);
    const c = adminDb().codes.find((x) => x.id === codeId && x.campId === campId);
    if (!c) throw notFound();
    c.revoked = true;
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Revoked enrollment code",
      target: { type: "enrollment_code", id: c.id, label: c.label },
    });
    return toCode(c);
  },

  async adminHouseholds(session, campId, q) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can manage residents and households.");
    let list = householdsIn(campId).map((h) => toHousehold(campId, h));
    const text = q.q?.trim().toLowerCase();
    if (text) list = list.filter((h) => `${h.houseNumber} ${h.primaryContact?.name ?? ""}`.toLowerCase().includes(text));
    if (q.status) list = list.filter((h) => h.status === q.status);
    list.sort((a, b) =>
      q.sort === "-since" ? b.since.localeCompare(a.since) : a.houseNumber.localeCompare(b.houseNumber, undefined, { numeric: true }),
    );
    return paginate(list, q.page, 20);
  },

  async adminHousehold(session, campId, householdId) {
    await delay();
    adminWho(session, campId);
    const h = householdById(campId, householdId);
    const residents = store()
      .people.filter((p) => membershipOf(p, campId)?.householdId === h.id || formerHousehold.get(p.id) === h.id)
      .map((p) => toResident(campId, p));
    const history = adminDb()
      .audit.filter((a) => a.target.type === "household" && a.target.id === h.id && (a as { campId?: string }).campId === campId)
      .slice(0, 10)
      .map((a) => ({ id: a.id, actor: a.actor.name, action: a.action, at: a.at, reason: a.reason }));
    const verifiedOn = adminDb().householdVerifiedOn.get(h.id) ?? (h.status === "active" ? toHousehold(campId, h).since : undefined);
    return { ...toHousehold(campId, h), ...(verifiedOn ? { verifiedOn } : {}), residents, history };
  },

  async householdChildren(session, campId, householdId) {
    await delay();
    adminWho(session, campId);
    const h = householdById(campId, householdId);
    if (childrenHiddenHouseholds.includes(h.id) || !h.children.length)
      return { items: [], hiddenByGuardian: childrenHiddenHouseholds.includes(h.id) };
    return { items: h.children.map((c) => ({ id: c.id, firstName: c.firstName, grade: c.grade })), hiddenByGuardian: false };
  },

  async householdHistory(session, campId, householdId) {
    await delay();
    adminWho(session, campId);
    householdById(campId, householdId);
    return adminDb()
      .audit.filter((a) => a.target.type === "household" && a.target.id === householdId)
      .map((a) => ({ id: a.id, actor: a.actor.name, action: a.action, at: a.at, reason: a.reason }));
  },

  async addHousehold(session, campId, houseNumber) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const n = houseNumber.trim();
    if (!houseOk(n))
      throw validation([{ field: "houseNumber", code: "format", message: "Enter the house number as it appears on the house." }]);
    const existing = householdsIn(campId).find((h) => h.houseNumber.toLowerCase() === n.toLowerCase() && h.status !== "inactive");
    if (existing) throw conflict("duplicate", `House ${n} already has an active household. Open it instead.`, { householdId: existing.id });
    const h = {
      id: nextAdminId("hh"),
      campId,
      houseNumber: n,
      name: `House ${n}`,
      adultIds: [],
      children: [],
      busStatus: "not_eligible" as const,
      status: "active" as const,
    };
    store().households.push(h);
    adminDb().householdSince.set(h.id, dateDays(0));
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Added household",
      target: { type: "household", id: h.id, label: `House ${n}`, href: "/admin/residents" },
    });
    emitHeadcount(campId);
    return toHousehold(campId, h);
  },

  async setPrimaryContact(session, campId, householdId, residentId, version) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const h = householdById(campId, householdId);
    checkVersion(`household:${h.id}`, version);
    if (!h.adultIds.includes(residentId))
      throw validation([{ field: "residentId", code: "not_member", message: "Choose an adult in this household." }]);
    const before = personById(adminDb().primary.get(h.id) ?? h.adultIds[0] ?? "")?.name ?? "None";
    adminDb().primary.set(h.id, residentId);
    bump(`household:${h.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Changed primary contact",
      target: { type: "household", id: h.id, label: `House ${h.houseNumber}`, href: "/admin/residents" },
      before: { "Primary contact": before },
      after: { "Primary contact": personById(residentId)?.name ?? "" },
    });
    return toHousehold(campId, h);
  },

  async verifyHousehold(session, campId, householdId) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const h = householdById(campId, householdId);
    if (h.status !== "pending_verification") throw conflict("already_decided", "Another admin verified this a moment ago.");
    h.status = "active";
    for (const id of h.adultIds) {
      const m = personById(id)?.memberships.find((x) => x.campId === campId);
      if (m) delete m.status;
    }
    adminDb().householdVerifiedOn.set(h.id, dateDays(0));
    bump(`household:${h.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Verified household",
      target: { type: "household", id: h.id, label: `House ${h.houseNumber}`, href: "/admin/residents" },
    });
    emitHeadcount(campId);
    return toHousehold(campId, h);
  },

  async moveHousehold(session, campId, householdId, houseNumber, effectiveOn) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const h = householdById(campId, householdId);
    const n = houseNumber.trim();
    if (!houseOk(n))
      throw validation([{ field: "houseNumber", code: "format", message: "Enter the house number as it appears on the house." }]);
    if (effectiveOn < dateDays(0) || effectiveOn > dateDays(60))
      throw validation([{ field: "effectiveOn", code: "range", message: "Pick a date between today and 60 days from now." }]);
    if (householdsIn(campId).some((x) => x.id !== h.id && x.houseNumber === n && x.status !== "inactive"))
      throw conflict("house_occupied", `House ${n} already has an active household. Deactivate or move that household first.`);
    const before = h.houseNumber;
    h.houseNumber = n;
    bump(`household:${h.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Moved household",
      target: { type: "household", id: h.id, label: `House ${n}`, href: "/admin/residents" },
      before: { House: before },
      after: { House: n, "Effective on": effectiveOn },
    });
    return toHousehold(campId, h);
  },

  async deactivateHousehold(session, campId, householdId, reason, effectiveOn) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const h = householdById(campId, householdId);
    if (reason.trim().length < 5)
      throw validation([{ field: "reason", code: "length", message: "Add a reason so other admins know why." }]);
    if (effectiveOn < dateDays(0) || effectiveOn > dateDays(60))
      throw validation([{ field: "effectiveOn", code: "range", message: "Pick a date between today and 60 days from now." }]);
    for (const id of h.adultIds)
      if (
        personById(id)
          ?.memberships.find((m) => m.campId === campId)
          ?.roles.includes("camp_admin")
      )
        guardLastAdmin(campId, id);
    h.status = "inactive";
    for (const id of h.adultIds) {
      overrides().blocked.add(memberKey(campId, id));
      signOut(campId, id);
    }
    bump(`household:${h.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Deactivated household",
      target: { type: "household", id: h.id, label: `House ${h.houseNumber}`, href: "/admin/residents" },
      reason,
    });
    emitHeadcount(campId);
    return toHousehold(campId, h);
  },

  async reactivateHousehold(session, campId, householdId) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const h = householdById(campId, householdId);
    if (householdsIn(campId).some((x) => x.id !== h.id && x.houseNumber === h.houseNumber && x.status !== "inactive"))
      throw conflict("house_occupied", `House ${h.houseNumber} already has an active household. Deactivate or move that household first.`);
    h.status = "active";
    for (const id of h.adultIds) overrides().blocked.delete(memberKey(campId, id));
    bump(`household:${h.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Reactivated household",
      target: { type: "household", id: h.id, label: `House ${h.houseNumber}`, href: "/admin/residents" },
    });
    emitHeadcount(campId);
    return toHousehold(campId, h);
  },

  async adminResidents(session, campId, q) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can manage residents and households.");
    let list = campPeople(campId)
      .filter((p) => {
        const m = membershipOf(p, campId);
        return m?.roles.includes("resident") || !!m?.householdId || formerHousehold.has(p.id);
      })
      .map((p) => toResident(campId, p));
    const text = q.q?.trim().toLowerCase();
    if (text) list = list.filter((r) => `${r.name} ${r.email}`.toLowerCase().includes(text));
    if (q.status) list = list.filter((r) => r.status === q.status);
    if (q.house) list = list.filter((r) => r.house === q.house);
    list.sort((a, b) => a.name.localeCompare(b.name));
    return paginate(list, q.page, 20);
  },

  async addResident(session, campId, input) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.firstName.trim()) errors.push({ field: "firstName", code: "required", message: "Enter the resident's first name." });
    if (!input.lastName.trim()) errors.push({ field: "lastName", code: "required", message: "Enter the resident's last name." });
    if (input.sendInvite && !input.email)
      errors.push({ field: "email", code: "required", message: "Enter an email so we can send the invitation." });
    if (input.email && !emailOk(input.email)) errors.push({ field: "email", code: "invalid", message: "Enter a valid email address." });
    if (input.phone && !/^\+?[0-9 ]{8,18}$/.test(input.phone))
      errors.push({ field: "phone", code: "invalid", message: "Enter the phone number with its country code, such as +971 50 123 4567." });
    const h = householdsIn(campId).find((x) => x.id === input.householdId);
    if (!h) errors.push({ field: "householdId", code: "required", message: "Choose the household this resident belongs to." });
    if (errors.length || !h) throw validation(errors);
    const email = (input.email ?? `${input.firstName}.${input.lastName}@pending.example`).toLowerCase();
    if (campPeople(campId).some((p) => p.email.toLowerCase() === email))
      throw conflict("duplicate", `${email} is already a member of this camp.`);
    const id = nextAdminId("u_res");
    const person: SeedPerson = {
      id,
      name: `${input.firstName.trim()} ${input.lastName.trim()}`,
      email,
      ...(input.phone ? { phone: input.phone } : {}),
      directoryVisible: true,
      memberships: [{ campId, roles: ["resident"], householdId: h.id }],
    };
    store().people.push(person);
    h.adultIds.push(id);
    if (input.primary) adminDb().primary.set(h.id, id);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Added resident",
      target: { type: "household", id: h.id, label: `House ${h.houseNumber}`, href: "/admin/residents" },
      after: { Resident: person.name },
    });
    emitHeadcount(campId);
    return { resident: toResident(campId, person), invited: input.sendInvite };
  },

  async updateResident(session, campId, residentId, input, version) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const p = personById(residentId);
    if (!p || !membershipOf(p, campId)) throw notFound();
    checkVersion(`resident:${p.id}`, version);
    if (input.email && !emailOk(input.email))
      throw validation([{ field: "email", code: "invalid", message: "Enter a valid email address." }]);
    const before = { Name: p.name, Email: p.email, Phone: p.phone ?? "" };
    p.name = `${input.firstName.trim()} ${input.lastName.trim()}`;
    if (input.email) p.email = input.email.toLowerCase();
    if (input.phone !== undefined) p.phone = input.phone || undefined;
    const h = store().households.find((x) => x.id === membershipOf(p, campId)?.householdId);
    if (h && input.primary) adminDb().primary.set(h.id, p.id);
    bump(`resident:${p.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Edited resident",
      target: { type: h ? "household" : "user", id: h?.id ?? p.id, label: h ? `House ${h.houseNumber}` : p.name, href: "/admin/residents" },
      before,
      after: { Name: p.name, Email: p.email, Phone: p.phone ?? "" },
    });
    return toResident(campId, p);
  },

  async verifyResident(session, campId, residentId) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const p = personById(residentId);
    const m = p ? membershipOf(p, campId) : undefined;
    if (!p || !m) throw notFound();
    if (!m.unverified && m.status !== "pending_verification")
      throw conflict("already_decided", "Another admin verified this a moment ago.");
    delete m.unverified;
    delete m.status;
    bump(`resident:${p.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Verified resident",
      target: { type: "user", id: p.id, label: p.name, href: "/admin/residents?tab=residents" },
    });
    emit(campId, { topic: `user:${p.id}`, type: "access.changed", occurredAt: nowIso(), data: {} });
    return toResident(campId, p);
  },

  async moveResident(session, campId, residentId, householdId, effectiveOn) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const p = personById(residentId);
    const m = p ? membershipOf(p, campId) : undefined;
    if (!p || !m) throw notFound();
    const target = householdsIn(campId).find((h) => h.id === householdId && h.status !== "inactive");
    if (!target) throw validation([{ field: "householdId", code: "required", message: "Choose the household this resident belongs to." }]);
    if (effectiveOn < dateDays(0) || effectiveOn > dateDays(60))
      throw validation([{ field: "effectiveOn", code: "range", message: "Pick a date between today and 60 days from now." }]);
    const from = store().households.find((h) => h.id === m.householdId);
    if (from) from.adultIds = from.adultIds.filter((id) => id !== p.id);
    target.adultIds.push(p.id);
    m.householdId = target.id;
    bump(`resident:${p.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Moved resident",
      target: { type: "household", id: target.id, label: `House ${target.houseNumber}`, href: "/admin/residents" },
      before: { House: from?.houseNumber ?? "None" },
      after: { House: target.houseNumber, "Effective on": effectiveOn, Resident: p.name },
    });
    emitHeadcount(campId);
    return toResident(campId, p);
  },

  async deactivateResident(session, campId, residentId, reason, effectiveOn) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const p = personById(residentId);
    const m = p ? membershipOf(p, campId) : undefined;
    if (!p || !m) throw notFound();
    if (reason.trim().length < 5)
      throw validation([{ field: "reason", code: "length", message: "Add a reason so other admins know why." }]);
    if (effectiveOn < dateDays(0) || effectiveOn > dateDays(60))
      throw validation([{ field: "effectiveOn", code: "range", message: "Pick a date between today and 60 days from now." }]);
    if (m.roles.includes("camp_admin")) guardLastAdmin(campId, p.id);
    overrides().blocked.add(memberKey(campId, p.id));
    const h = store().households.find((x) => x.id === m.householdId);
    if (h) {
      h.adultIds = h.adultIds.filter((id) => id !== p.id);
      formerHousehold.set(p.id, h.id);
    }
    bump(`resident:${p.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Deactivated resident",
      target: { type: "household", id: h?.id ?? p.id, label: h ? `House ${h.houseNumber}` : p.name, href: "/admin/residents" },
      reason,
      after: { Resident: p.name },
    });
    signOut(campId, p.id);
    emitHeadcount(campId);
    return toResident(campId, p);
  },

  async reactivateResident(session, campId, residentId) {
    await delay();
    const w = adminWho(session, campId);
    writable(campId);
    const p = personById(residentId);
    const m = p ? membershipOf(p, campId) : undefined;
    if (!p || !m) throw notFound();
    overrides().blocked.delete(memberKey(campId, p.id));
    const h = store().households.find((x) => x.id === (formerHousehold.get(p.id) ?? m.householdId));
    if (h && !h.adultIds.includes(p.id)) h.adultIds.push(p.id);
    formerHousehold.delete(p.id);
    bump(`resident:${p.id}`);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Reactivated resident",
      target: { type: "household", id: h?.id ?? p.id, label: h ? `House ${h.houseNumber}` : p.name, href: "/admin/residents" },
      after: { Resident: p.name },
    });
    emitHeadcount(campId);
    return toResident(campId, p);
  },

  async residentImports(session, campId) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can import residents.");
    const jobs = [...adminDb().imports.values()].filter((j) => j.campId === campId);
    jobs.forEach(tickImport);
    const prior = adminDb().importsPrior.filter((j) => j.campId === campId);
    if (!prior.length && campId === "camp_alder")
      adminDb().importsPrior.push({
        id: "imp_old",
        campId,
        fileName: "autumn-arrivals.csv",
        mode: "add_only",
        status: "expired",
        createdAt: isoDays(-3),
        expiresAt: isoDays(-2),
        progress: 18,
        counts: { rows: 18, ready: 18, warnings: 0, errors: 0, duplicates: 0, newHouseholds: 7, newResidents: 18, updates: 0 },
        version: 1,
      });
    return [
      ...jobs.map(publicJob),
      ...adminDb()
        .importsPrior.filter((j) => j.campId === campId)
        .map(publicJob),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async startResidentImport(session, campId, input) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can import residents.");
    writable(campId);
    const upload = store().uploads.get(input.uploadId);
    if (!upload || upload.campId !== campId) throw validation([{ field: "file", code: "required", message: "Choose a CSV file." }]);
    if (!/\.csv$/i.test(input.fileName)) throw validation([{ field: "file", code: "type", message: "Only CSV files can be imported." }]);
    const rows = scenarioRows(input.mode);
    const job = {
      id: nextAdminId("imp"),
      campId,
      fileName: input.fileName,
      mode: input.mode,
      status: "validating" as const,
      createdAt: nowIso(),
      expiresAt: isoDays(1),
      progress: 0,
      counts: countsOf(rows),
      version: 1,
      rows,
      startedAt: Date.now(),
    };
    adminDb().imports.set(job.id, job);
    return publicJob(job);
  },

  async residentImport(session, campId, importId) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can import residents.");
    const job = adminDb().imports.get(importId);
    const prior = adminDb().importsPrior.find((j) => j.id === importId && j.campId === campId);
    if (prior) return publicJob(prior);
    if (!job || job.campId !== campId) throw notFound();
    tickImport(job);
    return publicJob(job);
  },

  async residentImportRows(session, campId, importId, filter, page) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can import residents.");
    const job = adminDb().imports.get(importId);
    if (!job || job.campId !== campId) throw notFound();
    const filterKind = { all: null, error: "error", warning: "warning", duplicate: "duplicate", ok: "ok" }[filter];
    const rows = filterKind ? job.rows.filter((r) => r.kind === filterKind) : job.rows;
    return paginate(rows, page, 25);
  },

  async commitResidentImport(session, campId, importId, input, version) {
    await delay();
    const w = adminWho(session, campId, "admin.access", "Only camp admins can import residents.");
    writable(campId);
    const job = adminDb().imports.get(importId);
    if (!job || job.campId !== campId) throw notFound();
    tickImport(job);
    if (job.status === "expired") throw conflict("preview_expired", "This preview expired. Upload the file again to check it.");
    if (job.status === "validating")
      throw conflict("import_not_ready", "We're still checking this file. Try again when the preview is ready.");
    if (job.status !== "ready") throw conflict("import_not_ready", "This import isn't waiting to be committed.");
    if (version !== job.version) throw problem(412, "precondition_failed", "Changed", "This preview changed. Review it again.");
    if (job.counts.errors > 0 && !input.skipErrors)
      throw validation([{ field: "skipErrors", code: "errors_present", message: "Fix the errors or choose to skip those rows." }]);
    job.status = "committing";
    job.commitAt = Date.now();
    job.version += 1;
    recordAudit(
      campId,
      { name: w.person.name, roleLabel: w.roleLabel },
      {
        category: "people",
        action: "Imported residents",
        target: { type: "import", id: job.id, label: job.fileName, href: `/admin/residents/import?import=${job.id}` },
        after: { Rows: String(job.counts.rows), "Invitations sent": input.sendInvites ? "Yes" : "No" },
      },
    );
    return publicJob(job);
  },

  async cancelResidentImport(session, campId, importId) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can import residents.");
    const job = adminDb().imports.get(importId);
    if (!job || job.campId !== campId) throw notFound();
    tickImport(job);
    if (job.status === "committing" || job.status === "committed")
      throw conflict("import_committing", "This import has already started and can't be cancelled.");
    job.status = "cancelled";
  },

  async corrections(session, campId, q) {
    await delay();
    adminWho(session, campId, "admin.access", "Only camp admins can review correction requests.");
    const list = adminDb()
      .corrections.filter((c) => c.campId === campId && c.status === q.status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toCorrection);
    return paginate(list, q.page, 20);
  },

  async approveCorrection(session, campId, correctionId, note, version) {
    await delay();
    const w = adminWho(session, campId, "admin.access", "Only camp admins can review correction requests.");
    writable(campId);
    const c = adminDb().corrections.find((x) => x.id === correctionId && x.campId === campId);
    if (!c) throw notFound();
    if (c.id === correctionDecidedElsewhere && !adminDb().correctionRaced) {
      adminDb().correctionRaced = true;
      Object.assign(c, { status: "approved", decidedBy: "Daniel Okafor", decidedAt: nowIso(), version: c.version + 1 });
      throw conflict("already_decided", "Another admin decided this request a moment ago.", toCorrection(c));
    }
    if (c.status !== "open") throw conflict("already_decided", "Another admin decided this request a moment ago.", toCorrection(c));
    if (c.concernsChild) throw forbidden("Only a role allowed to see this child's details can decide this request.");
    if (version !== c.version) throw problem(412, "precondition_failed", "Changed", "This request changed. Review it again.");
    if (note && note.length > 500) throw validation([{ field: "note", code: "length", message: "Keep the note under 500 characters." }]);
    const p = personById(c.requestedById);
    if (p && c.field === "name" && c.requested) p.name = c.requested;
    if (p && c.field === "phone" && c.requested) p.phone = c.requested;
    if (p && c.field === "status") {
      const m = membershipOf(p, campId);
      if (m) {
        delete m.status;
        delete m.unverified;
      }
    }
    Object.assign(c, { status: "approved", decidedBy: w.person.name, decidedAt: nowIso(), reason: note, version: c.version + 1 });
    recordAudit(
      campId,
      { name: w.person.name, roleLabel: w.roleLabel },
      {
        category: "people",
        action: "Approved correction",
        target: { type: "household", id: c.householdId, label: `House ${toCorrection(c).house}`, href: "/admin/residents/corrections" },
        before: { [c.fieldLabel]: c.current ?? "" },
        after: { [c.fieldLabel]: c.requested ?? "" },
      },
    );
    return toCorrection(c);
  },

  async rejectCorrection(session, campId, correctionId, reason, version) {
    await delay();
    const w = adminWho(session, campId, "admin.access", "Only camp admins can review correction requests.");
    writable(campId);
    const c = adminDb().corrections.find((x) => x.id === correctionId && x.campId === campId);
    if (!c) throw notFound();
    if (c.id === correctionDecidedElsewhere && !adminDb().correctionRaced) {
      adminDb().correctionRaced = true;
      Object.assign(c, { status: "approved", decidedBy: "Daniel Okafor", decidedAt: nowIso(), version: c.version + 1 });
      throw conflict("already_decided", "Another admin decided this request a moment ago.", toCorrection(c));
    }
    if (c.status !== "open") throw conflict("already_decided", "Another admin decided this request a moment ago.", toCorrection(c));
    if (version !== c.version) throw problem(412, "precondition_failed", "Changed", "This request changed. Review it again.");
    if (reason.trim().length < 5 || reason.length > 500)
      throw validation([{ field: "reason", code: "length", message: "Tell the resident why so they can correct the request." }]);
    Object.assign(c, { status: "rejected", decidedBy: w.person.name, decidedAt: nowIso(), reason, version: c.version + 1 });
    recordAudit(
      campId,
      { name: w.person.name, roleLabel: w.roleLabel },
      {
        category: "people",
        action: "Rejected correction",
        target: { type: "household", id: c.householdId, label: `House ${toCorrection(c).house}`, href: "/admin/residents/corrections" },
        reason,
      },
    );
    return toCorrection(c);
  },
};
