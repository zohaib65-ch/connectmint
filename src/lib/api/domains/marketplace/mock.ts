import "server-only";
import { camps } from "@/demo-data/people";
import { contactRequestSeeds, listingSeeds, staffSeeds, type ContactRequestSeed, type ListingSeed, type StaffSeed } from "@/demo-data/marketplace";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { hasRole } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { adminMarketplace } from "../admin/shared-content";
import type { MarketplaceApi } from "./contract";
import type { ContactRequest, ListingDetail, ListingSummary, StaffEntry } from "./types";

const TZ = camps.find((c) => c.id === "camp_alder")!.timeZone;
const today = () => localDateInZone(new Date(), TZ);
const at = (d: number, time = "10:00") => zonedToUtc(addDaysToLocalDate(today(), d), time, TZ);
const personName = (id: string) => store().people.find((p) => p.id === id)?.name ?? "Household adult";
const EXPIRY_DAYS = 14;

type StoredRequest = Omit<ContactRequestSeed, "sentD" | "decidedD" | "startD"> & { sentAt: string; decidedAt?: string; startDate?: string; version: number };

const db = defineDomainStore("marketplace", () => {
  const started = Date.now();
  return {
    started,
    requests: contactRequestSeeds.map<StoredRequest>((r) => ({ ...r, sentAt: at(r.sentD), decidedAt: r.decidedD !== undefined ? at(r.decidedD) : undefined, startDate: r.startD !== undefined ? addDaysToLocalDate(today(), r.startD) : undefined, version: 1 })),
    // One-shot scenarios: a 429 on the first send to lst_6 and another adult's request racing the first send to lst_7.
    rateLimitOnce: new Set(["lst_6"]),
    raceOnce: new Set(["lst_7"]),
    idem: new Map<string, unknown>(),
    seq: 1,
  };
});
const newId = (p: string) => `${p}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;
function once<T>(key: string, run: () => T): T {
  const hit = db().idem.get(key);
  if (hit) return hit as T;
  const out = run();
  db().idem.set(key, out);
  return out;
}

function viewer(session: Session, campId: string, area: "listings" | "directory" = "listings") {
  const { person, camp, access } = accessIn(session, campId);
  if (!(featuresForPlan(camp.plan) as readonly string[]).includes("marketplace"))
    throw problem(423, "plan_locked", "Plus feature", "The staff marketplace is part of the Plus plan.", { feature: "marketplace" } as never);
  const m = person.memberships.find((x) => x.campId === campId)!;
  const resident = m.roles.includes("resident");
  const admin = hasRole(access, "camp_admin");
  if (area === "listings" && !resident && !admin) throw forbidden("The staff marketplace is for resident households.");
  if (area === "directory" && !resident && !admin) throw forbidden("The staff directory is for residents and camp admins.");
  return { person, camp, admin, householdId: resident ? m.householdId : undefined };
}
type Viewer = ReturnType<typeof viewer>;

/** Verified and not lapsed. A lapse during the session makes the listing disappear on the next fetch. */
const current = (s: StaffSeed | undefined) => Boolean(s && s.verified && (s.expiresInMinutes === undefined || Date.now() < db().started + s.expiresInMinutes * 60_000));
/** Seed staff and listings plus listings verified in admin (ADM-16, D-078). */
const allStaff = (): StaffSeed[] => [...staffSeeds, ...adminMarketplace().staff];
const allListings = (): ListingSeed[] => [...listingSeeds, ...adminMarketplace().listings];
const staffOf = (l: ListingSeed) => allStaff().find((s) => s.id === l.staffId);
const visibleListings = (campId: string) => allListings().filter((l) => l.active && staffOf(l)?.campId === campId && current(staffOf(l)));

const summary = (l: ListingSeed): ListingSummary => {
  const s = staffOf(l)!;
  return { id: l.id, staff: { id: s.id, displayName: s.displayName, photoUrl: s.photoUrl }, headline: l.headline, services: l.services, languages: s.languages, availability: { weekdays: l.weekdays, timesOfDay: l.timesOfDay }, verifiedAt: at(s.verifiedD), listedAt: at(l.listedD) };
};

function toRequest(r: StoredRequest): ContactRequest {
  const l = allListings().find((x) => x.id === r.listingId)!;
  const s = staffOf(l)!;
  const expiresAt = new Date(new Date(r.sentAt).getTime() + EXPIRY_DAYS * 86_400_000).toISOString();
  return {
    id: r.id,
    listing: { id: l.id, displayName: s.displayName, headline: l.headline },
    service: r.service,
    weekdays: r.weekdays,
    startDate: r.startDate,
    message: r.message,
    status: r.status,
    sentBy: { id: r.sentById, name: personName(r.sentById) },
    sentAt: r.sentAt,
    expiresAt,
    decidedAt: r.decidedAt,
    conversationId: r.status === "accepted" ? r.conversationId : undefined,
    version: r.version,
  };
}

const householdRequests = (v: Viewer) => db().requests.filter((r) => v.householdId && r.householdId === v.householdId);
const norm = (s: string) => s.toLowerCase();

export const marketplaceMock: MarketplaceApi = {
  async marketplaceListings(session, campId, q) {
    await delay();
    viewer(session, campId);
    const text = q.q ? norm(q.q) : "";
    const all = visibleListings(campId)
      .filter((l) => {
        const s = staffOf(l)!;
        if (text && !norm(`${s.displayName} ${l.headline} ${l.services.join(" ")} ${l.about}`).includes(text)) return false;
        if (q.service?.length && !q.service.some((x) => l.services.includes(x))) return false;
        if (q.language?.length && !q.language.some((x) => s.languages.includes(x))) return false;
        if (q.weekday?.length && !q.weekday.some((x) => l.weekdays.includes(Number(x)))) return false;
        if (q.timeOfDay?.length && !q.timeOfDay.some((x) => (l.timesOfDay as string[]).includes(x))) return false;
        return true;
      })
      .sort((a, b) => staffOf(b)!.verifiedD - staffOf(a)!.verifiedD);
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map(summary), total: all.length };
  },

  async marketplaceListing(session, campId, listingId) {
    await delay();
    const v = viewer(session, campId);
    const l = visibleListings(campId).find((x) => x.id === listingId);
    if (!l || l.withdrawnOnDetail) throw notFound();
    const s = staffOf(l)!;
    const mine = householdRequests(v)
      .filter((r) => r.listingId === l.id)
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    const open = mine.find((r) => r.status === "sent") ?? mine[0];
    const detail: ListingDetail = { ...summary(l), about: l.about, experienceYears: l.experienceYears, verification: { verifiedAt: at(s.verifiedD), verifiedByRole: "Camp admin", checks: s.checks }, myRequest: open ? toRequest(open) : undefined };
    return detail;
  },

  async sendContactRequest(session, campId, listingId, input, key) {
    await delay();
    const v = viewer(session, campId);
    if (!v.householdId) throw forbidden("Only resident households can contact staff.");
    return once(`${v.person.id}:${key}`, () => {
      const l = visibleListings(campId).find((x) => x.id === listingId);
      if (!l || l.withdrawnOnDetail) throw conflict("listing_unavailable", "This listing isn't available. It may have been withdrawn, or its verification has expired.");
      const errors: { field: string; code: string; message: string }[] = [];
      const first = staffOf(l)!.displayName.split(" ")[0];
      if (!l.services.includes(input.service)) errors.push({ field: "service", code: "required", message: "Pick the service you need." });
      const msg = input.message.trim();
      if (msg.length < 20 || msg.length > 1000) errors.push({ field: "message", code: "length", message: `Tell ${first} what you need, in 20 to 1000 characters.` });
      if (input.startDate && input.startDate < today()) errors.push({ field: "startDate", code: "past", message: "Pick today or a later date." });
      if (errors.length) throw validation(errors);
      if (db().rateLimitOnce.delete(l.id)) throw problem(429, "rate_limited", "Too many requests", "You've sent several requests in a short time. Try again in 10 minutes.", { current: { retryAfterSeconds: 600 } });
      if (db().raceOnce.delete(l.id)) {
        const other = store().households.find((h) => h.id === v.householdId)?.adultIds.find((id) => id !== v.person.id) ?? v.person.id;
        db().requests.push({ id: newId("cr"), householdId: v.householdId!, listingId: l.id, service: input.service, message: "We'd like to talk about help at home a few days a week.", status: "sent", sentById: other, sentAt: new Date(Date.now() - 60_000).toISOString(), version: 1 });
      }
      const open = householdRequests(v).find((r) => r.listingId === l.id && r.status === "sent");
      if (open) throw conflict("duplicate", "Your household already has an open request to this person.", toRequest(open));
      const r: StoredRequest = { id: newId("cr"), householdId: v.householdId!, listingId: l.id, service: input.service, weekdays: input.weekdays?.length ? input.weekdays : undefined, startDate: input.startDate || undefined, message: msg, status: "sent", sentById: v.person.id, sentAt: new Date().toISOString(), version: 1 };
      db().requests.push(r);
      return toRequest(r);
    });
  },

  async myContactRequests(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const all = householdRequests(v).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    const filtered = all.filter((r) => !q.status || r.status === q.status);
    return { items: filtered.slice((q.page - 1) * q.limit, q.page * q.limit).map(toRequest), total: filtered.length, openCount: all.filter((r) => r.status === "sent").length };
  },

  async withdrawContactRequest(session, campId, requestId, version, key) {
    await delay();
    const v = viewer(session, campId);
    return once(`${v.person.id}:${key}`, () => {
      const r = householdRequests(v).find((x) => x.id === requestId);
      if (!r) throw notFound();
      const name = staffOf(allListings().find((l) => l.id === r.listingId)!)!.displayName;
      if (r.status !== "sent") throw conflict("already_decided", `${name} already replied to this request.`, toRequest(r));
      if (r.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This request changed since you opened it.");
      r.status = "withdrawn";
      r.decidedAt = new Date().toISOString();
      r.version += 1;
      return toRequest(r);
    });
  },

  async marketplaceStaff(session, campId, q) {
    await delay();
    const v = viewer(session, campId, "directory");
    const text = q.q ? norm(q.q) : "";
    const listed = new Map(visibleListings(campId).filter((l) => !l.withdrawnOnDetail).map((l) => [l.staffId, l.id]));
    const all = allStaff()
      .filter((s) => s.campId === campId && current(s))
      .filter((s) => (!text || norm(s.displayName).includes(text)) && (!q.role || s.roles.includes(q.role)) && (!q.language || s.languages.includes(q.language)))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
    const items: StaffEntry[] = all.slice((q.page - 1) * q.limit, q.page * q.limit).map((s) => ({
      id: s.id,
      displayName: s.displayName,
      photoUrl: s.photoUrl,
      roles: s.roles,
      languages: s.languages,
      verification: { verifiedAt: at(s.verifiedD), checks: s.checks, expiresAt: v.admin && s.expiresD !== undefined ? addDaysToLocalDate(today(), s.expiresD) : undefined },
      listingId: listed.get(s.id),
    }));
    return { items, total: all.length };
  },

  async marketplaceFacets(session, campId) {
    await delay();
    viewer(session, campId, "directory");
    const staff = allStaff().filter((s) => s.campId === campId && current(s));
    const listings = visibleListings(campId);
    const uniq = (xs: string[]) => [...new Set(xs)].sort();
    return { services: uniq(listings.flatMap((l) => l.services)), languages: uniq(staff.flatMap((s) => s.languages)), roles: uniq(staff.flatMap((s) => s.roles)) };
  },
};
