// Delegations mock (ADM-13…15, COO-01/02). Every change re-derives the coordinator's delegated keys
// (overrides.delegatedKeys), writes the admin audit log and emits `user:{id}` "access.changed", so an open
// coordinator page refreshes and revoked tools disappear at once.

import "server-only";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, delay } from "../../mock/core";
import { toMembership } from "../../mock/derive";
import { memberKey, overrides } from "../../mock/overrides";
import { emit, store } from "../../mock/store";
import { can } from "@/lib/permissions/access";
import { areaByKey, delegationAreas, functionLabels, grantKeysFor, type FunctionKey } from "@/lib/permissions/delegation-keys";
import { adminWho, recordAudit, writable } from "../admin/mock-shared";
import { financeDb, financeDelegationUsed } from "../finance/mock";
import type { DelegationsApi } from "./contract";
import { delegationDb, type StoredDelegation } from "./mock-shared";
import type { CoordinatorTile, Delegation, DelegationStatus } from "./types";

const db = () => delegationDb();
const nowIso = () => new Date().toISOString();
const PAGE = 20;

const campOf = (campId: string) => store().camps.find((c) => c.id === campId);
const personOf = (id: string) => store().people.find((p) => p.id === id);
const houseOf = (campId: string, personId: string) => {
  const m = personOf(personId)?.memberships.find((x) => x.campId === campId);
  return store().households.find((h) => h.id === m?.householdId)?.houseNumber;
};

/** Moves scheduled delegations whose start passed to active and active ones past expiry to expired. */
function refresh(campId: string) {
  const now = Date.now();
  const touched = new Set<string>();
  for (const d of db().delegations.filter((x) => x.campId === campId)) {
    if (d.status === "scheduled" && Date.parse(d.startsAt) <= now) {
      d.status = "active";
      d.history.push({ id: `${d.id}_auto${d.version}`, at: d.startsAt, actor: "System", action: "Started" });
      touched.add(d.personId);
    }
    if (d.status === "active" && d.expiresAt && Date.parse(d.expiresAt) < now) {
      d.status = "expired";
      d.endedAt = d.expiresAt;
      d.history.push({ id: `${d.id}_exp${d.version}`, at: d.expiresAt, actor: "System", action: "Expired" });
      touched.add(d.personId);
    }
  }
  for (const p of touched) sync(campId, p);
}

/** Re-derives a person's delegated keys from their active delegations and tells their open pages. */
function sync(campId: string, personId: string) {
  const active = db().delegations.filter((d) => d.campId === campId && d.personId === personId && d.status === "active");
  const keys = new Set<string>();
  for (const d of active) for (const k of grantKeysFor(d.area, d.keys)) keys.add(k);
  overrides().delegatedKeys.set(memberKey(campId, personId), [...keys]);
  const m = personOf(personId)?.memberships.find((x) => x.campId === campId);
  if (m && !active.length) delete m.coordinatorArea;
  // Finance's own delegation record follows: no active finance-linked delegation means no spending limit.
  if (!active.some((d) => d.keys.includes("finance.request")))
    for (const fd of financeDb().delegations.filter((x) => x.campId === campId && x.personId === personId)) fd.revoked = true;
  emit(campId, { topic: `user:${personId}`, type: "access.changed", occurredAt: nowIso(), data: { reason: "delegation_changed" } });
}

function usedMinor(d: StoredDelegation) {
  if (d.financeLinked) return financeDelegationUsed(d.personId, d.campId);
  return d.usedMinor ?? 0;
}

function toDelegation(d: StoredDelegation): Delegation {
  const currency = campOf(d.campId)?.currency ?? "AED";
  const committee = d.committeeId ? store().committees.find((c) => c.id === d.committeeId) : undefined;
  return {
    id: d.id,
    person: { id: d.personId, name: personOf(d.personId)?.name ?? "Former member", house: houseOf(d.campId, d.personId) },
    area: d.area,
    areaLabel: d.areaLabel,
    customName: d.customName,
    committee: committee ? { id: committee.id, name: committee.name } : undefined,
    mode: d.mode,
    keys: [...d.keys],
    limit: d.limitMinor !== undefined ? { amountMinor: d.limitMinor, currency } : undefined,
    used: d.limitMinor !== undefined ? { amountMinor: usedMinor(d), currency } : undefined,
    startsAt: d.startsAt,
    expiresAt: d.expiresAt,
    status: d.status,
    appointedBy: d.appointedBy,
    parentId: d.parentId,
    allowAssistants: d.allowAssistants,
    assistants: db()
      .delegations.filter((a) => a.parentId === d.id)
      .map((a) => ({ id: a.id, name: personOf(a.personId)?.name ?? "Former member", status: a.status })),
    endReason: d.endReason,
    endedAt: d.endedAt,
    version: d.version,
  };
}

function find(campId: string, id: string) {
  const d = db().delegations.find((x) => x.id === id && x.campId === campId);
  if (!d) throw notFound();
  return d;
}

function checkVersion(d: StoredDelegation, version: number) {
  if (version !== d.version)
    throw conflict("version_mismatch", "Someone else changed this delegation. Review the latest version and try again.", toDelegation(d));
}

const statusRank: Record<DelegationStatus, number> = { active: 0, scheduled: 1, expired: 2, revoked: 3 };

function end(
  campId: string,
  d: StoredDelegation,
  status: "revoked",
  actor: { name: string; roleLabel: string },
  reason: string,
  action = "Revoked",
) {
  d.status = status;
  d.endedAt = nowIso();
  d.endReason = reason;
  d.version += 1;
  d.history.push({ id: `${d.id}_h${d.version}`, at: d.endedAt, actor: actor.name, action, reason });
  recordAudit(campId, actor, {
    category: "delegations",
    action: `${action} delegation`,
    target: {
      type: "delegation",
      id: d.id,
      label: `${d.areaLabel} (${personOf(d.personId)?.name ?? "member"})`,
      href: `/admin/delegations/${d.id}`,
    },
    reason,
  });
}

function hrefFor(d: StoredDelegation, k: FunctionKey): string | undefined {
  const cm = d.committeeId ? `/committees/${d.committeeId}` : undefined;
  const bus = d.area === "bus";
  switch (k) {
    case "members.manage":
      return cm ? `${cm}/members` : "/directory";
    case "event.create":
      return "/events/new";
    case "event.publish":
      return "/events";
    case "calendar.manage":
      return d.area === "facilities" ? "/facilities" : "/calendar";
    case "requests.approve":
      return bus ? "/bus/coordinator/approvals" : d.area === "facilities" ? "/facilities" : cm ? `${cm}/members` : "/events";
    case "notices.send":
      return bus ? "/bus/coordinator/notices" : "/wall";
    case "shifts.configure":
      return bus ? "/bus/coordinator/roster" : cm ? `${cm}/volunteers` : "/calendar";
    case "documents.manage":
      return cm ? `${cm}/documents` : "/documents";
    case "assistants.assign":
      return undefined;
    case "reports.view":
      return bus ? "/bus/coordinator" : cm ? `${cm}/reports` : "/finance/reports";
    case "finance.request":
      return "/finance/requests/new";
  }
}

/** Scenario timers (demo-data/delegations.ts): each starts once per store build. */
function startTimer(key: string, ms: number, run: () => void) {
  if (db().timers.has(key)) return;
  db().timers.add(key);
  const build = db();
  setTimeout(() => {
    if (delegationDb() !== build) return; // demo data was reset meanwhile
    run();
  }, ms);
}

const by = (w: { person: { name: string }; roleLabel: string }) => ({ name: w.person.name, roleLabel: w.roleLabel });
const system = { name: "Aiko Tanaka", roleLabel: "Camp admin" };

export const delegationsMock: DelegationsApi = {
  async delegationOptions(s, campId) {
    await delay();
    const { camp } = adminWho(s, campId, "coordinator.access");
    const m = toMembership(camp, accessIn(s, campId).person);
    return {
      areas: delegationAreas.map((a) => ({
        key: a.key,
        label: a.label,
        description: a.description,
        keys: a.keys,
        requiresCommittee: a.requiresCommittee,
        locked: a.module && !(m?.features ?? []).includes(a.module) ? a.module : undefined,
      })),
      committees: store()
        .committees.filter((c) => c.campId === campId)
        .map((c) => ({ id: c.id, name: c.name })),
      currency: camp.currency,
    };
  },

  async delegations(s, campId, q) {
    await delay();
    adminWho(s, campId);
    refresh(campId);
    const all = db().delegations.filter((d) => d.campId === campId);
    const counts = { active: 0, scheduled: 0, expired: 0, revoked: 0 } as Record<DelegationStatus, number>;
    for (const d of all) counts[d.status] += 1;
    const needle = q.q?.trim().toLowerCase();
    const items = all
      .filter((d) => !q.status || d.status === q.status)
      .filter((d) => !q.area || d.area === q.area)
      .filter((d) => !needle || `${personOf(d.personId)?.name} ${d.areaLabel}`.toLowerCase().includes(needle))
      .sort((a, b) => statusRank[a.status] - statusRank[b.status] || (a.expiresAt ?? "9").localeCompare(b.expiresAt ?? "9"));
    const page = Math.max(1, q.page ?? 1);
    return { items: items.slice((page - 1) * PAGE, page * PAGE).map(toDelegation), total: items.length, page, pageSize: PAGE, counts };
  },

  async delegation(s, campId, id) {
    await delay();
    adminWho(s, campId);
    refresh(campId);
    const d = find(campId, id);
    return {
      ...toDelegation(d),
      history: [...d.history].reverse(),
      activity: db()
        .activity.filter((a) => a.delegationId === d.id)
        .sort((a, b) => b.at.localeCompare(a.at)),
    };
  },

  async appointDelegation(s, campId, input) {
    await delay();
    const ctx = accessIn(s, campId);
    const isAdmin = can(ctx.access, "admin.access");
    writable(campId);
    const area = areaByKey(input.area);
    if (!area) throw validation([{ field: "area", code: "invalid", message: "Choose an area." }]);
    // Assistants: only the parent's holder with assistants.assign, and only keys the parent holds.
    let parent: StoredDelegation | undefined;
    if (input.parentId) {
      parent = find(campId, input.parentId);
      const holder = parent.personId === ctx.person.id && parent.status === "active" && parent.allowAssistants;
      if (!isAdmin && !holder) throw forbidden("You can only appoint assistants under a delegation you hold.");
      if (input.keys.some((k) => !parent!.keys.includes(k)) || (input.limitMinor ?? 0) > (parent.limitMinor ?? 0))
        throw problem(403, "out_of_scope", "Outside your scope", "An assistant can only get tools and spending you hold yourself.");
    } else if (!isAdmin) throw forbidden("Only camp admins can appoint coordinators.");
    if (input.keys.some((k) => !area.keys.includes(k)))
      throw problem(403, "out_of_scope", "Outside the area", "Some of these tools aren't part of this area.");
    if (!input.keys.length) throw validation([{ field: "keys", code: "required", message: "Choose at least one tool." }]);
    if (area.requiresCommittee && !input.committeeId)
      throw validation([{ field: "committeeId", code: "required", message: "Choose the committee this area works with." }]);
    if (input.area === "custom" && !input.customName?.trim())
      throw validation([{ field: "customName", code: "required", message: "Name the area." }]);
    if (input.expiresOn && input.expiresOn < input.startsOn)
      throw validation([{ field: "expiresOn", code: "before_start", message: "Expiry must be after the start date." }]);
    const person = personOf(input.personId);
    const m = person?.memberships.find((x) => x.campId === campId);
    if (!person || !m) throw notFound();
    if (
      !m.roles.some((r) => r === "resident" || r === "coordinator" || r === "camp_admin") ||
      m.unverified ||
      m.status === "pending_verification"
    )
      throw problem(
        422,
        "not_eligible",
        "Not eligible",
        `${person.name} can't be appointed yet. Coordinators must be verified adult residents.`,
      );
    const dup = db().delegations.find(
      (d) =>
        d.campId === campId &&
        d.personId === person.id &&
        d.area === input.area &&
        (d.status === "active" || d.status === "scheduled") &&
        (input.area !== "custom" || d.customName === input.customName),
    );
    if (dup)
      throw conflict(
        "duplicate_delegation",
        `${person.name} already holds a ${dup.areaLabel} delegation. Change that one instead.`,
        toDelegation(dup),
      );
    const startsAt = new Date(`${input.startsOn}T00:00:00Z`).toISOString();
    const scheduled = Date.parse(startsAt) > Date.now() + 86_400_000 / 2;
    const who = isAdmin ? adminWho(s, campId) : { person: ctx.person, roleLabel: "Coordinator" };
    const d: StoredDelegation = {
      id: `dlg_${++db().seq}`,
      campId,
      personId: person.id,
      area: input.area,
      customName: input.area === "custom" ? input.customName?.trim() : undefined,
      committeeId: input.committeeId,
      mode: input.mode,
      keys: input.mode === "full" ? [...area.keys] : [...input.keys],
      limitMinor: input.keys.includes("finance.request") || input.mode === "full" ? input.limitMinor : undefined,
      usedMinor: 0,
      status: scheduled ? "scheduled" : "active",
      startsAt: scheduled ? startsAt : nowIso(),
      expiresAt: input.expiresOn ? new Date(`${input.expiresOn}T23:59:59Z`).toISOString() : undefined,
      appointedBy: who.person.name,
      parentId: input.parentId,
      note: input.note,
      areaLabel: input.area === "custom" ? input.customName!.trim() : area.label,
      allowAssistants: input.allowAssistants && (input.mode === "full" || input.keys.includes("assistants.assign")),
      version: 1,
      history: [],
    };
    d.history.push({
      id: `${d.id}_h1`,
      at: nowIso(),
      actor: who.person.name,
      action: scheduled ? "Appointed (scheduled)" : "Appointed",
      reason: input.note,
    });
    db().delegations.push(d);
    if (!m.roles.includes("coordinator")) m.roles.push("coordinator");
    recordAudit(
      campId,
      { name: who.person.name, roleLabel: who.roleLabel },
      {
        category: "delegations",
        action: parent ? "Appointed assistant" : "Appointed coordinator",
        target: { type: "delegation", id: d.id, label: `${d.areaLabel} (${person.name})`, href: `/admin/delegations/${d.id}` },
        reason: input.note,
        after: { tools: d.keys.map((k) => functionLabels[k].label).join(", "), status: d.status },
      },
    );
    if (d.status === "active") sync(campId, person.id);
    return toDelegation(d);
  },

  async activateDelegation(s, campId, id, version) {
    await delay();
    const who = adminWho(s, campId);
    writable(campId);
    const d = find(campId, id);
    checkVersion(d, version);
    if (d.status !== "scheduled") throw conflict("not_scheduled", "Only a scheduled delegation can be started early.", toDelegation(d));
    d.status = "active";
    d.startsAt = nowIso();
    d.version += 1;
    d.history.push({ id: `${d.id}_h${d.version}`, at: d.startsAt, actor: who.person.name, action: "Activated early" });
    recordAudit(campId, by(who), {
      category: "delegations",
      action: "Activated delegation",
      target: { type: "delegation", id: d.id, label: d.areaLabel, href: `/admin/delegations/${d.id}` },
    });
    sync(campId, d.personId);
    return toDelegation(d);
  },

  async updateDelegation(s, campId, id, change, version) {
    await delay();
    const who = adminWho(s, campId);
    writable(campId);
    const d = find(campId, id);
    checkVersion(d, version);
    if (d.status === "revoked" || d.status === "expired")
      throw conflict("delegation_ended", "This delegation has ended. Appoint a new one instead.", toDelegation(d));
    const area = areaByKey(d.area)!;
    const before: Record<string, string> = {};
    const after: Record<string, string> = {};
    if (change.keys) {
      if (!change.keys.length)
        throw validation([{ field: "keys", code: "required", message: "Keep at least one tool, or revoke the delegation." }]);
      if (change.keys.some((k) => !area.keys.includes(k)))
        throw problem(403, "out_of_scope", "Outside the area", "Some of these tools aren't part of this area.");
      before.tools = d.keys.map((k) => functionLabels[k].label).join(", ");
      d.keys = [...change.keys];
      d.mode = area.keys.every((k) => d.keys.includes(k)) ? "full" : "custom";
      after.tools = d.keys.map((k) => functionLabels[k].label).join(", ");
      // Assistants keep only keys their coordinator still holds.
      for (const a of db().delegations.filter((x) => x.parentId === d.id && x.status === "active")) {
        a.keys = a.keys.filter((k) => d.keys.includes(k));
        a.version += 1;
        if (!a.keys.length) end(campId, a, "revoked", by(who), "Their coordinator's tools were narrowed.", "Ended");
        sync(campId, a.personId);
      }
    }
    if (change.limitMinor !== undefined) {
      const used = usedMinor(d);
      if (change.limitMinor !== null && change.limitMinor < used)
        throw conflict("limit_below_used", "The new limit is below what's already been spent under this delegation.", { usedMinor: used });
      before.limit = String(d.limitMinor ?? "none");
      d.limitMinor = change.limitMinor ?? undefined;
      after.limit = String(d.limitMinor ?? "none");
    }
    if (change.expiresOn !== undefined) {
      before.expires = d.expiresAt?.slice(0, 10) ?? "none";
      if (change.expiresOn && change.expiresOn < new Date().toISOString().slice(0, 10))
        throw validation([{ field: "expiresOn", code: "past", message: "Choose a date from today on." }]);
      d.expiresAt = change.expiresOn ? new Date(`${change.expiresOn}T23:59:59Z`).toISOString() : undefined;
      after.expires = change.expiresOn ?? "none";
    }
    d.allowAssistants = d.allowAssistants && d.keys.includes("assistants.assign");
    d.version += 1;
    const changeText = Object.keys(after)
      .map((k) => `${k}: ${before[k]} → ${after[k]}`)
      .join("; ");
    d.history.push({
      id: `${d.id}_h${d.version}`,
      at: nowIso(),
      actor: who.person.name,
      action: "Changed",
      reason: change.reason,
      change: changeText,
    });
    recordAudit(campId, by(who), {
      category: "delegations",
      action: "Changed delegation",
      target: { type: "delegation", id: d.id, label: d.areaLabel, href: `/admin/delegations/${d.id}` },
      reason: change.reason,
      before,
      after,
    });
    if (d.status === "active") sync(campId, d.personId);
    return toDelegation(d);
  },

  async transferDelegation(s, campId, id, input, version) {
    await delay();
    const who = adminWho(s, campId);
    writable(campId);
    const d = find(campId, id);
    checkVersion(d, version);
    if (d.status === "revoked" || d.status === "expired") throw conflict("delegation_ended", "This delegation has ended.", toDelegation(d));
    if (input.toPersonId === d.personId) throw validation([{ field: "toPersonId", code: "same_person", message: "Choose someone else." }]);
    const to = personOf(input.toPersonId);
    const m = to?.memberships.find((x) => x.campId === campId);
    if (!to || !m) throw notFound();
    if (!m.roles.includes("resident") || m.unverified)
      throw problem(422, "not_eligible", "Not eligible", `${to.name} can't take over yet. Coordinators must be verified adult residents.`);
    if (db().delegations.some((x) => x.campId === campId && x.personId === to.id && x.area === d.area && x.status === "active"))
      throw conflict("duplicate_delegation", `${to.name} already holds a ${d.areaLabel} delegation.`, null);
    const fromName = personOf(d.personId)?.name ?? "member";
    end(campId, d, "revoked", by(who), input.reason, `Transferred to ${to.name}`);
    for (const a of db().delegations.filter((x) => x.parentId === d.id && x.status === "active")) a.parentId = undefined;
    const next: StoredDelegation = {
      ...structuredClone(d),
      id: `dlg_${++db().seq}`,
      personId: to.id,
      status: "active",
      startsAt: nowIso(),
      endedAt: undefined,
      endReason: undefined,
      usedMinor: 0,
      financeLinked: false,
      appointedBy: who.person.name,
      version: 1,
      history: [
        { id: `x_${db().seq}`, at: nowIso(), actor: who.person.name, action: `Transferred from ${fromName}`, reason: input.reason },
      ],
    };
    for (const a of db().delegations.filter(
      (x) =>
        x.parentId === undefined &&
        x.campId === campId &&
        x.status === "active" &&
        x.area === d.area &&
        x.id !== d.id &&
        x.personId !== to.id,
    ))
      if (a.appointedBy === fromName) a.parentId = next.id;
    db().delegations.push(next);
    if (!m.roles.includes("coordinator")) m.roles.push("coordinator");
    sync(campId, d.personId);
    sync(campId, to.id);
    return toDelegation(next);
  },

  async revokeDelegation(s, campId, id, reason, version) {
    await delay();
    const who = adminWho(s, campId);
    const d = find(campId, id);
    checkVersion(d, version);
    if (!reason.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason." }]);
    if (d.status === "revoked" || d.status === "expired")
      throw conflict("delegation_ended", "This delegation has already ended.", toDelegation(d));
    end(campId, d, "revoked", by(who), reason.trim());
    for (const a of db().delegations.filter((x) => x.parentId === d.id && (x.status === "active" || x.status === "scheduled"))) {
      end(campId, a, "revoked", by(who), "Their coordinator's delegation was revoked.", "Ended");
      sync(campId, a.personId);
    }
    sync(campId, d.personId);
    return toDelegation(d);
  },

  async myDelegations(s, campId) {
    await delay();
    const { person } = accessIn(s, campId);
    refresh(campId);
    // Test 34: Yasmin's Bus Duty delegation is revoked 30 seconds after she first opens COO-01.
    if (person.id === "u_yasmin")
      startTimer("yasmin_bus", 30_000, () => {
        const d = db().delegations.find((x) => x.id === "dlg_yasmin_bus");
        if (!d || d.status !== "active") return;
        end(campId, d, "revoked", system, "Bus Duty handed to Lucas Fernandes's team.");
        sync(campId, d.personId);
      });
    return db()
      .delegations.filter((d) => d.campId === campId && d.personId === person.id)
      .sort((a, b) => statusRank[a.status] - statusRank[b.status] || a.areaLabel.localeCompare(b.areaLabel))
      .map(toDelegation);
  },

  async assistantCandidates(s, campId, id) {
    await delay();
    const { person } = accessIn(s, campId);
    refresh(campId);
    const d = db().delegations.find((x) => x.id === id && x.campId === campId && x.personId === person.id);
    if (!d) throw notFound();
    if (d.status !== "active" || !d.allowAssistants || !d.keys.includes("assistants.assign"))
      throw forbidden("This delegation doesn't allow assistants. Ask your camp admin if you need help.");
    const taken = new Set(
      db()
        .delegations.filter((x) => x.parentId === d.id && (x.status === "active" || x.status === "scheduled"))
        .map((x) => x.personId),
    );
    return store()
      .people.filter((p) => {
        const m = p.memberships.find((x) => x.campId === campId) as { roles: string[]; unverified?: boolean; status?: string } | undefined;
        return (
          p.id !== person.id && !taken.has(p.id) && !!m?.roles.includes("resident") && !m.unverified && m.status !== "pending_verification"
        );
      })
      .map((p) => ({ id: p.id, name: p.name, house: houseOf(campId, p.id) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async myDelegation(s, campId, id) {
    await delay();
    const { person, camp } = accessIn(s, campId);
    refresh(campId);
    const d = db().delegations.find((x) => x.id === id && x.campId === campId && x.personId === person.id);
    if (!d) throw notFound();
    if (d.status !== "active")
      throw problem(
        403,
        "delegation_inactive",
        d.status === "scheduled" ? "Not started yet" : "Delegation ended",
        d.status === "scheduled"
          ? "This delegation hasn't started yet."
          : "This delegation has ended, so its tools are no longer available.",
      );
    // Social loses "Send notices" 20 seconds after COO-02 opens (scenario in demo-data/delegations.ts).
    if (d.id === "dlg_yasmin_social")
      startTimer("yasmin_social_notices", 20_000, () => {
        if (d.status !== "active" || !d.keys.includes("notices.send")) return;
        d.keys = d.keys.filter((k) => k !== "notices.send");
        d.mode = "custom";
        d.version += 1;
        d.history.push({
          id: `${d.id}_h${d.version}`,
          at: nowIso(),
          actor: system.name,
          action: "Changed",
          reason: "Notices now go through the Social chair.",
          change: "Removed Send notices",
        });
        recordAudit(campId, system, {
          category: "delegations",
          action: "Changed delegation",
          target: { type: "delegation", id: d.id, label: d.areaLabel, href: `/admin/delegations/${d.id}` },
          reason: "Notices now go through the Social chair.",
        });
        sync(campId, d.personId);
      });
    const features = toMembership(camp, person)?.features ?? [];
    const areaModule = areaByKey(d.area)?.module;
    const tiles: CoordinatorTile[] = d.keys.map((k) => ({
      key: k,
      label: functionLabels[k].label,
      description: functionLabels[k].description,
      count: d.counts?.[k],
      href: hrefFor(d, k),
      locked:
        areaModule && !features.includes(areaModule)
          ? areaModule
          : k === "finance.request" && !features.includes("finance")
            ? "finance"
            : undefined,
    }));
    return {
      ...toDelegation(d),
      tiles,
      activity: db()
        .activity.filter((a) => a.delegationId === d.id)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 8),
    };
  },
};
