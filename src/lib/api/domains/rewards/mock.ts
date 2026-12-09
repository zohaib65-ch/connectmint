import "server-only";
import { camps } from "@/demo-data/people";
import { achievementSeeds, adjustmentSeeds, catalogueSeeds, completionSeeds, redemptionSeeds, rewardRuleSeeds, type CatalogueSeed } from "@/demo-data/rewards";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { can } from "@/lib/permissions/access";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import type { RewardsApi } from "./contract";
import type { CatalogueItem, LedgerEntry, Redemption } from "./types";

type StoredRedemption = Omit<Redemption, "person"> & { personId: string; campId: string };

const TZ = camps.find((c) => c.id === "camp_alder")!.timeZone;
const at = (d: number, time = "10:00") => zonedToUtc(addDaysToLocalDate(localDateInZone(new Date(), TZ), d), time, TZ);

/**
 * Builds every person's ledger from the seeds in time order. Earn entries are keyed on (source.type, source.id):
 * a completion reported twice is skipped, so points are never added twice.
 */
const db = defineDomainStore("rewards", () => {
  type Ev = { at: string; personId: string; make: () => Omit<LedgerEntry, "balanceAfter" | "personId" | "occurredAt" | "id"> & { id?: string } };
  const events: Ev[] = [];
  const seen = new Set<string>();
  for (const c of completionSeeds) {
    const k = `${c.personId}:${c.type}:${c.id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const pts = rewardRuleSeeds.camp_alder!.find((r) => r.type === c.type)!.points;
    const earnId = `le_${c.type}_${c.id}`;
    events.push({ at: at(c.d), personId: c.personId, make: () => ({ id: earnId, type: "earn", points: pts, source: { type: c.type, id: c.id, label: c.label, href: c.href } }) });
    if (c.reversed)
      events.push({ at: at(c.reversed.d), personId: c.personId, make: () => ({ id: `${earnId}_rev`, type: "reversal", points: -pts, source: { type: c.type, id: c.id, label: c.label }, reversesEntryId: earnId, reason: c.reversed!.reason, actor: { id: "u_aiko", name: "Aiko Tanaka" } }) });
  }
  adjustmentSeeds.forEach((a, i) =>
    events.push({ at: at(a.d), personId: a.personId, make: () => ({ id: `le_adj_${i}`, type: "adjustment", points: a.points, source: { type: "manual", label: a.reason }, reason: a.reason, actor: { id: a.actorId, name: a.actorName } }) }),
  );
  const redemptions: StoredRedemption[] = [];
  for (const r of redemptionSeeds) {
    const item = catalogueSeeds.find((c) => c.id === r.itemId)!;
    const entryId = `le_rd_${r.id}`;
    events.push({ at: at(r.d, "12:00"), personId: r.personId, make: () => ({ id: entryId, type: "redemption", points: -r.pointsCost, source: { type: "redemption", id: r.id, label: `Redeemed: ${item.name}` } }) });
    if (r.status === "declined" || r.status === "cancelled")
      events.push({
        at: at(r.decidedD ?? r.d + 1, "12:30"),
        personId: r.personId,
        make: () => ({ id: `${entryId}_rev`, type: "reversal", points: r.pointsCost, source: { type: "redemption", id: r.id, label: r.status === "declined" ? `Declined: ${item.name}` : `Cancelled: ${item.name}` }, reversesEntryId: entryId, reason: r.reason }),
      });
    redemptions.push({
      id: r.id,
      campId: item.campId,
      personId: r.personId,
      item: { id: item.id, name: item.name },
      pointsCost: r.pointsCost,
      status: r.status,
      requestedAt: at(r.d, "12:00"),
      decidedAt: r.decidedD !== undefined ? at(r.decidedD, "12:30") : r.status === "cancelled" ? at(r.d + 1, "12:30") : undefined,
      decidedBy: r.decidedBy ? { name: r.decidedBy } : undefined,
      reason: r.reason,
      note: r.note,
      ledgerEntryId: entryId,
      version: 1,
    });
  }
  events.sort((a, b) => a.at.localeCompare(b.at));
  const ledger = new Map<string, LedgerEntry[]>();
  for (const e of events) {
    const list = ledger.get(e.personId) ?? [];
    const raw = e.make();
    const balance = (list.at(-1)?.balanceAfter ?? 0) + raw.points;
    const entry: LedgerEntry = { ...raw, id: raw.id ?? `le_${list.length}`, personId: e.personId, occurredAt: e.at, balanceAfter: balance };
    if (entry.reversesEntryId) {
      const target = list.find((x) => x.id === entry.reversesEntryId);
      if (target) target.reversedByEntryId = entry.id;
    }
    list.push(entry);
    ledger.set(e.personId, list);
  }
  const catalogue = catalogueSeeds.map((c) => ({ ...c, version: 1 }));
  return { ledger, redemptions, catalogue, idem: new Map<string, unknown>(), seq: 1 };
});

const newId = (p: string) => `${p}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;
function once<T>(key: string, run: () => T): T {
  const hit = db().idem.get(key);
  if (hit) return hit as T;
  const out = run();
  db().idem.set(key, out);
  return out;
}

function viewer(session: Session, campId: string) {
  const { person, camp } = accessIn(session, campId);
  if (!(featuresForPlan(camp.plan) as readonly string[]).includes("rewards"))
    throw problem(423, "plan_locked", "Plus feature", "Rewards are part of the Plus plan.", { feature: "rewards" } as never);
  const m = person.memberships.find((x) => x.campId === campId)!;
  if (!m.roles.includes("resident")) throw forbidden("Rewards are for residents.");
  const house = m.householdId ? store().households.find((h) => h.id === m.householdId)?.houseNumber : undefined;
  return { person, camp, house };
}
type Viewer = ReturnType<typeof viewer>;

const ledgerOf = (personId: string) => db().ledger.get(personId) ?? [];
const balanceOf = (personId: string) => ledgerOf(personId).at(-1)?.balanceAfter ?? 0;
const heldOf = (personId: string, campId: string) => db().redemptions.filter((r) => r.personId === personId && r.campId === campId && (r.status === "pending" || r.status === "approved")).reduce((n, r) => n + r.pointsCost, 0);
const lifetimeOf = (personId: string) => ledgerOf(personId).filter((e) => (e.type === "earn" || (e.type === "adjustment" && e.points > 0)) && !e.reversedByEntryId).reduce((n, e) => n + e.points, 0);

function append(personId: string, raw: Omit<LedgerEntry, "balanceAfter" | "personId" | "occurredAt">): LedgerEntry {
  const list = ledgerOf(personId);
  const entry: LedgerEntry = { ...raw, personId, occurredAt: new Date().toISOString(), balanceAfter: balanceOf(personId) + raw.points };
  if (entry.reversesEntryId) {
    const t = list.find((x) => x.id === entry.reversesEntryId);
    if (t) t.reversedByEntryId = entry.id;
  }
  db().ledger.set(personId, [...list, entry]);
  return entry;
}

const toRedemption = (r: StoredRedemption, v: Viewer): Redemption => {
  const { id, item, pointsCost, status, requestedAt, decidedAt, decidedBy, reason, note, ledgerEntryId, version } = r;
  return { id, item, pointsCost, status, requestedAt, decidedAt, decidedBy, reason, note, ledgerEntryId, version, person: { id: v.person.id, name: v.person.name, houseNumber: v.house } };
};
function manager(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  if (!(featuresForPlan(camp.plan) as readonly string[]).includes("rewards"))
    throw problem(423, "plan_locked", "Plus feature", "Rewards are part of the Plus plan.", { feature: "rewards" } as never);
  if (!can(access, "rewards.manage")) throw forbidden("Handling redemptions needs the rewards management permission.");
  return { person, camp };
}
function managedRedemption(r: StoredRedemption): Redemption {
  const { personId, campId: _camp, ...rest } = r;
  void _camp;
  const p = store().people.find((x) => x.id === personId);
  const hh = p?.memberships.find((m) => m.campId === r.campId)?.householdId;
  const house = hh ? store().households.find((h) => h.id === hh)?.houseNumber : undefined;
  return { ...rest, person: { id: personId, name: p?.name ?? "Resident", houseNumber: house } };
}

const usedOf = (personId: string, itemId: string) => db().redemptions.filter((r) => r.personId === personId && r.item.id === itemId && r.status !== "declined" && r.status !== "cancelled").length;

function itemFor(c: CatalogueSeed & { version: number }, v: Viewer): CatalogueItem {
  const remaining = c.perPersonLimit === null ? null : Math.max(0, c.perPersonLimit - usedOf(v.person.id, c.id));
  const reason = c.stock === 0 ? "out_of_stock" : remaining === 0 ? "limit_reached" : balanceOf(v.person.id) < c.pointsCost ? "insufficient_points" : undefined;
  return {
    id: c.id,
    name: c.name,
    description: c.description,
    imageUrl: c.imageUrl,
    pointsCost: c.pointsCost,
    stock: c.stock,
    perPersonLimit: c.perPersonLimit,
    remainingForMe: remaining,
    requiresApproval: c.requiresApproval,
    active: c.active,
    available: !reason,
    unavailableReason: reason,
    version: c.version,
  };
}

const localDay = (iso: string) => localDateInZone(new Date(iso), TZ);

export const rewardsMock: RewardsApi = {
  async rewardsMe(session, campId) {
    await delay();
    const v = viewer(session, campId);
    return { balance: balanceOf(v.person.id), heldPoints: heldOf(v.person.id, campId), lifetimeEarned: lifetimeOf(v.person.id) };
  },

  async rewardsLedger(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const items = ledgerOf(v.person.id)
      .filter((e) => (!q.type || e.type === q.type) && (!q.from || localDay(e.occurredAt) >= q.from) && (!q.to || localDay(e.occurredAt) <= q.to))
      .map((e) => ({ ...e, source: { ...e.source, href: e.source.href ? `/c/${v.camp.slug}${e.source.href}` : undefined } }))
      .reverse();
    return { items: items.slice((q.page - 1) * q.limit, q.page * q.limit), total: items.length };
  },

  async rewardsAchievements(session, campId) {
    await delay();
    const v = viewer(session, campId);
    const items = achievementSeeds
      .filter((a) => a.campId === campId)
      .map((a) => {
        const d = a.earnedD?.[v.person.id];
        return d !== undefined
          ? { id: a.id, name: a.name, description: a.description, icon: a.icon, earnedAt: at(d) }
          : { id: a.id, name: a.name, description: a.description, icon: a.icon, progress: { current: Math.min(a.count(v.person.id), a.target), target: a.target } };
      });
    return { items };
  },

  async myRedemptions(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const all = db()
      .redemptions.filter((r) => r.personId === v.person.id && r.campId === campId && (!q.status || r.status === q.status))
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map((r) => toRedemption(r, v)), total: all.length };
  },

  async rewardsCatalogue(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const all = db().catalogue.filter((c) => c.campId === campId && c.active);
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map((c) => itemFor(c, v)), total: all.length };
  },

  async redeemReward(session, campId, input, key) {
    await delay();
    const v = viewer(session, campId);
    // A replay with the same key returns the first response; no second debit.
    return once(`${v.person.id}:${key}`, () => {
      const c = db().catalogue.find((x) => x.id === input.itemId && x.campId === campId);
      if (!c) throw notFound();
      if (!c.active) throw conflict("item_inactive", "This reward is no longer offered.");
      if (c.raceOutOfStock) {
        c.raceOutOfStock = false;
        c.stock = 0;
        c.version += 1;
      }
      if (c.priceChangeTo !== undefined) {
        c.pointsCost = c.priceChangeTo;
        c.priceChangeTo = undefined;
        c.version += 1;
      }
      if (c.stock === 0) throw conflict("out_of_stock", "This reward just ran out.");
      if (c.pointsCost !== input.expectedCost) throw conflict("price_changed", `The cost changed to ${c.pointsCost} points. Check and confirm again.`, { pointsCost: c.pointsCost });
      if (c.perPersonLimit !== null && usedOf(v.person.id, c.id) >= c.perPersonLimit) throw conflict("limit_reached", "You've reached the limit for this reward.");
      const balance = balanceOf(v.person.id);
      if (balance < c.pointsCost) throw conflict("insufficient_points", `You now have ${balance} points, which isn't enough for this reward.`, { balance });
      const id = newId("rd");
      const entry = append(v.person.id, { id: newId("le"), type: "redemption", points: -c.pointsCost, source: { type: "redemption", id, label: `Redeemed: ${c.name}` } });
      if (c.stock !== null) c.stock -= 1;
      const r: StoredRedemption = {
        id,
        campId,
        personId: v.person.id,
        item: { id: c.id, name: c.name },
        pointsCost: c.pointsCost,
        status: c.requiresApproval ? "pending" : "fulfilled",
        requestedAt: entry.occurredAt,
        decidedAt: c.requiresApproval ? undefined : entry.occurredAt,
        ledgerEntryId: entry.id,
        version: 1,
      };
      db().redemptions.push(r);
      return { redemption: toRedemption(r, v), balance: balanceOf(v.person.id), heldPoints: heldOf(v.person.id, campId) };
    });
  },

  async cancelRedemption(session, campId, redemptionId, version, key) {
    await delay();
    const v = viewer(session, campId);
    return once(`${v.person.id}:${key}`, () => {
      const r = db().redemptions.find((x) => x.id === redemptionId && x.campId === campId);
      if (!r || r.personId !== v.person.id) throw notFound();
      if (r.status !== "pending") throw conflict("already_decided", `This redemption was already ${r.status === "approved" ? "approved" : r.status}.`, { status: r.status });
      if (r.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This redemption changed since you opened it.");
      append(v.person.id, { id: newId("le"), type: "reversal", points: r.pointsCost, source: { type: "redemption", id: r.id, label: `Cancelled: ${r.item.name}` }, reversesEntryId: r.ledgerEntryId });
      const c = db().catalogue.find((x) => x.id === r.item.id);
      if (c && c.stock !== null) c.stock += 1;
      r.status = "cancelled";
      r.decidedAt = new Date().toISOString();
      r.version += 1;
      return { redemption: toRedemption(r, v), balance: balanceOf(v.person.id) };
    });
  },

  async rewardRules(session, campId) {
    await delay();
    viewer(session, campId);
    return { sources: (rewardRuleSeeds[campId] ?? []).map((s) => ({ ...s })), version: 1 };
  },

  async manageRedemptions(session, campId, q) {
    await delay();
    manager(session, campId);
    const order = { pending: 0, approved: 1, fulfilled: 2, declined: 3, cancelled: 4 } as const;
    const all = db()
      .redemptions.filter((r) => r.campId === campId && (!q.status || r.status === q.status))
      .sort((a, b) => order[a.status] - order[b.status] || a.requestedAt.localeCompare(b.requestedAt));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map(managedRedemption), total: all.length };
  },

  async decideRedemption(session, campId, redemptionId, input, version, key) {
    await delay();
    const m = manager(session, campId);
    return once(`${m.person.id}:${key}`, () => {
      const r = db().redemptions.find((x) => x.id === redemptionId && x.campId === campId);
      if (!r) throw notFound();
      const allowed = input.decision === "approve" ? r.status === "pending" : input.decision === "fulfil" ? r.status === "pending" || r.status === "approved" : r.status === "pending" || r.status === "approved";
      if (!allowed) throw conflict("already_decided", `This redemption was already ${r.status}.`, { status: r.status });
      if (r.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This redemption changed since you opened it.");
      if (r.personId === m.person.id) throw problem(403, "self_adjustment_prohibited", "Not allowed", "You can't decide your own redemption. Ask another camp admin.");
      const reason = input.reason?.trim();
      if (input.decision === "decline" && (!reason || reason.length < 5 || reason.length > 300)) throw validation([{ field: "reason", code: "length", message: "Give a reason of 5 to 300 characters." }]);
      if (input.decision === "decline") {
        append(r.personId, { id: newId("le"), type: "reversal", points: r.pointsCost, source: { type: "redemption", id: r.id, label: `Declined: ${r.item.name}` }, reversesEntryId: r.ledgerEntryId, reason, actor: { id: m.person.id, name: m.person.name } });
        const c = db().catalogue.find((x) => x.id === r.item.id);
        if (c && c.stock !== null) c.stock += 1;
        r.reason = reason;
      }
      r.status = input.decision === "approve" ? "approved" : input.decision === "fulfil" ? "fulfilled" : "declined";
      r.decidedAt = new Date().toISOString();
      r.decidedBy = { name: m.person.name };
      r.version += 1;
      return managedRedemption(r);
    });
  },
};
