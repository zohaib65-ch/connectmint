// Connect Marketplace mock (M4 Batch 5). One store for the shared marketplace: provider profiles (on top of the Batch 4
// directory listing), requests, integration grants, moderation and transport links. Each side resolves its caller
// first (camp, household, business or platform), then sees only what a request or grant allows:
// - a business sees its own requests, never camp member lists or other household data; the address only while the
//   grant is active; internal notes stay on its side;
// - a camp or household sees its own requests, only updates the provider marked as shared, first names of the
//   assigned staff, and never another resident's requests;
// - a transport provider sees stops, pickup times and rider counts for its routes, never names, ages or guardians.

import "server-only";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay, personFrom } from "../../mock/core";
import { store } from "../../mock/store";
import type { Session } from "../../contract";
import { busRiders, busRouteSeed } from "@/demo-data/bus";
import {
  CONNECT_CATEGORIES,
  connectSpendLimits,
  seedConnectRequests,
  seedGrants,
  seedListingReports,
  seedMarketProfiles,
  seedModeration,
  seedProviderReviews,
  seedTransportLinks,
  seedVehicles,
} from "@/demo-data/connect";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import { linkDb } from "../camp-link/mock";
import { listingsAll } from "../businesses/mock-ops";
import { businessesDb, who as bizWho } from "../businesses/mock";
import { householdsDb, who as hhWho } from "../households/mock";
import type { ConnectApi } from "./contract";
import { AFTER_REVOKE, REQUEST_FLOW, REQUEST_SCOPES, REQUEST_TRANSITION, TRANSPORT_SCOPES } from "./rules";
import type {
  AssignOptions,
  ConnectSide,
  Grant,
  GrantEvent,
  GrantScope,
  GrantsView,
  ListingVisibility,
  MarketProfile,
  ModerationItem,
  ModerationStatus,
  ModerationView,
  Provider,
  ProviderDetail,
  ProviderKind,
  RequestKind,
  RequestStatus,
  RequestSummary,
  RequestUpdate,
  Review,
  ServiceRequest,
  Suite,
  TransportLink,
  TransportView,
  VerificationStatus,
} from "./types";

const TZ = "Asia/Dubai";
const today = () => localDateInZone(new Date(), TZ);
const dayOf = (d: number) => addDaysToLocalDate(today(), d);
const atOf = (d: number, hour = 10) => new Date(`${dayOf(d)}T${String(hour).padStart(2, "0")}:00:00+04:00`).toISOString();
const shortName = (name: string) => {
  const [first, ...rest] = name.split(" ");
  return rest.length ? `${first} ${rest[rest.length - 1]![0]}.` : (first ?? name);
};
const personName = (id: string) => store().people.find((p) => p.id === id)?.name ?? "Someone";

type StoredProfile = { categories: string[]; visibility: ListingVisibility[]; photos: string[]; kind: ProviderKind; verification: VerificationStatus; version: number };
type StoredModeration = { status: ModerationStatus; submittedOn: string; version: number };
type StoredReport = { id: string; slug: string; audience: string; reason: string; by: string; byId?: string; at: string };
type StoredRequest = {
  id: string;
  number: string;
  kind: RequestKind;
  providerSlug: string;
  suite: "campconnect" | "homeconnect";
  tenantId: string;
  requesterId: string;
  title: string;
  category: string;
  details: string;
  scope: string[];
  preferredOn: string;
  recurring: ServiceRequest["recurring"];
  address?: string;
  event?: { title: string; date: string; budgetMinor: number; committedMinor: number; closed: boolean };
  status: RequestStatus;
  quote?: { amountMinor: number; note: string; validUntil: string; at: string };
  booking?: { date: string; start: string; end: string; staffIds: string[]; resourceIds: string[] };
  updates: RequestUpdate[];
  invoice?: { number: string; amountMinor: number; issuedOn: string; status: "sent" | "paid"; paidOn?: string; method?: string };
  reviewId?: string;
  grantId: string;
  currency: string;
  updatedAt: string;
  history: ServiceRequest["history"];
  version: number;
};
type StoredGrant = Omit<Grant, "source" | "destination" | "canRevoke" | "manageHref"> & { source: { suite: Suite; tenantId: string }; destination: { suite: Suite; tenantId: string }; authorisedById: string };
type StoredLink = { id: string; campId: string; routeId: string; routeName: string; providerId: string; grantId: string; days: string; driverId?: string; vehicleId?: string; invoices: TransportLink["invoices"]; version: number };
type StoredVehicle = { id: string; businessId: string; name: string; plate: string; seats: number; lastService: string; nextService: string; status: "ok" | "due" | "off_road"; log: { at: string; kind: string; note: string; by: string }[]; version: number };

function build() {
  const profiles = new Map<string, StoredProfile>(Object.entries(seedMarketProfiles).map(([slug, p]) => [slug, { ...p, categories: [...p.categories], visibility: [...p.visibility], photos: [...p.photos], version: 1 }]));
  const moderation = new Map<string, StoredModeration>(seedModeration.map(([slug, aud, status, d]) => [`${slug}~${aud}`, { status, submittedOn: dayOf(d), version: 1 }]));
  const reports: StoredReport[] = seedListingReports.map(([id, slug, audience, reason, by, d]) => ({ id, slug, audience, reason, by, at: atOf(d, 18) }));
  const reviews = new Map<string, Review & { slug: string }>(seedProviderReviews.map(([id, slug, author, rating, text, d, suite]) => [id, { id, slug, author, rating, text, at: atOf(d, 19), suite }]));
  const requests = new Map<string, StoredRequest>();
  for (const r of seedConnectRequests) {
    if (r.review) reviews.set(r.review.id, { id: r.review.id, slug: r.providerSlug, author: r.review.author, rating: r.review.rating, text: r.review.text, at: atOf(r.review.d, 20), suite: r.suite });
    const history: ServiceRequest["history"] = [{ at: atOf(r.createdD, 9), actor: personName(r.requesterId), action: "Sent the request with consent to share" }];
    if (r.quote) history.unshift({ at: atOf(r.quote.d, 15), actor: "Harbor & Pine Cleaning", action: "Sent a quote" });
    if (r.booking) history.unshift({ at: atOf(r.quote ? r.quote.d + 1 : r.createdD, 11), actor: personName(r.requesterId), action: "Approved the quote" });
    if (r.invoice) history.unshift({ at: atOf(r.invoice.issuedD, 16), actor: "Harbor & Pine Cleaning", action: `Sent invoice ${r.invoice.number}` });
    if (r.invoice?.paidD !== undefined) history.unshift({ at: atOf(r.invoice.paidD, 12), actor: personName(r.requesterId), action: "Recorded the payment" });
    requests.set(r.id, {
      id: r.id,
      number: r.number,
      kind: r.kind,
      providerSlug: r.providerSlug,
      suite: r.suite,
      tenantId: r.tenantId,
      requesterId: r.requesterId,
      title: r.title,
      category: r.category,
      details: r.details,
      scope: [...r.scope],
      preferredOn: dayOf(r.preferredD),
      recurring: r.recurring,
      address: r.address,
      event: r.event ? { title: r.event.title, date: dayOf(r.event.d), budgetMinor: r.event.budgetMinor, committedMinor: r.event.committedMinor, closed: false } : undefined,
      status: r.status,
      quote: r.quote ? { amountMinor: r.quote.amountMinor, note: r.quote.note, validUntil: dayOf(r.quote.validD), at: atOf(r.quote.d, 15) } : undefined,
      booking: r.booking ? { date: dayOf(r.booking.d), start: r.booking.start, end: r.booking.end, staffIds: [...r.booking.staffIds], resourceIds: [...r.booking.resourceIds] } : undefined,
      updates: r.updates.map(([d, by, text, shared], i) => ({ id: `${r.id}_u${i}`, at: atOf(d, 9 + i), by, text, shared })),
      invoice: r.invoice ? { number: r.invoice.number, amountMinor: r.invoice.amountMinor, issuedOn: dayOf(r.invoice.issuedD), status: r.invoice.status, paidOn: r.invoice.paidD === undefined ? undefined : dayOf(r.invoice.paidD), method: r.invoice.method } : undefined,
      reviewId: r.review?.id,
      grantId: r.grantId,
      currency: "AED",
      updatedAt: atOf(Math.max(r.createdD, r.updates.length ? r.updates[r.updates.length - 1]![0] : r.createdD), 12),
      history,
      version: 1,
    });
  }
  const grants = new Map<string, StoredGrant>();
  const events: GrantEvent[] = [];
  for (const g of seedGrants) {
    const by = personName(g.authorisedBy);
    grants.set(g.id, {
      id: g.id,
      purpose: g.purpose,
      source: { ...g.source },
      destination: { ...g.destination },
      scopes: [...g.scopes],
      authorisedBy: by,
      authorisedById: g.authorisedBy,
      authorisedOn: dayOf(g.authorisedD),
      expiresOn: g.expiresD === undefined ? undefined : dayOf(g.expiresD),
      status: g.revoked ? "revoked" : "active",
      revoked: g.revoked ? { on: dayOf(g.revoked.d), by: g.revoked.by, reason: g.revoked.reason } : undefined,
      requestIds: [...g.requestIds],
      version: 1,
    });
    events.push({ id: `${g.id}_e1`, grantId: g.id, at: atOf(g.authorisedD, 9), actor: by, action: `Authorised: ${g.scopes.length} scopes` });
    if (g.revoked) events.push({ id: `${g.id}_e2`, grantId: g.id, at: atOf(g.revoked.d, 17), actor: g.revoked.by, action: "Revoked: future exchange stopped" });
  }
  events.push({ id: "gr_tr_1_e3", grantId: "gr_tr_1", at: atOf(-58, 8), actor: "Yusra Haddad", action: "Shared driver and vehicle for the North loop" });
  const links = new Map<string, StoredLink>(seedTransportLinks.map((l) => [l.id, { ...l, invoices: l.invoices.map(([number, period, amt, status]) => ({ number, period, amount: { amountMinor: amt, currency: "AED" }, status })), version: 1 }]));
  const vehicles = new Map<string, StoredVehicle>(
    seedVehicles.map((v) => [v.id, { id: v.id, businessId: v.businessId, name: v.name, plate: v.plate, seats: v.seats, lastService: dayOf(v.lastD), nextService: dayOf(v.nextD), status: v.status, log: v.log.map(([d, kind, note, by]) => ({ at: atOf(d, 14), kind, note, by })), version: 1 }]),
  );
  return { profiles, moderation, reports, reviews, requests, grants, events, links, vehicles, idempotency: new Map<string, unknown>(), seq: 2101 };
}
const db = defineDomainStore("connect", build);

function once<T>(key: string, fn: () => T): T {
  const d = db();
  if (d.idempotency.has(key)) return d.idempotency.get(key) as T;
  const r = fn();
  d.idempotency.set(key, r);
  return r;
}
function checkVersion(current: number, version: number) {
  if (current !== version) throw problem(412, "precondition_failed", "Changed elsewhere", "Someone else changed this while you were looking. We've loaded the latest version.");
}

// ---- Who is asking ---------------------------------------------------------------------------------------------------

type Viewer = {
  suite: Suite | "platform";
  tenantId: string;
  tenantName: string;
  personId: string;
  personName: string;
  campAdmin: boolean;
  coordinator: boolean;
  busCoordinator: boolean;
  resident: boolean;
  /** Household: staff.manage. Business: bookings.manage. */
  canAct: boolean;
  bizPerms: string[];
  slug?: string;
};

function viewer(session: Session, side: ConnectSide): Viewer {
  if (side.suite === "campconnect") {
    const { person, camp } = accessIn(session, side.tenantId);
    const m = person.memberships.find((x) => x.campId === camp.id)!;
    const campAdmin = m.roles.includes("camp_admin");
    const coordinator = m.roles.includes("coordinator");
    return { suite: "campconnect", tenantId: camp.id, tenantName: camp.name, personId: person.id, personName: person.name, campAdmin, coordinator, busCoordinator: campAdmin || (coordinator && m.coordinatorArea === "bus"), resident: m.roles.includes("resident"), canAct: true, bizPerms: [], slug: camp.slug };
  }
  if (side.suite === "homeconnect") {
    const w = hhWho(session, side.tenantId);
    return { suite: "homeconnect", tenantId: w.h.id, tenantName: w.h.name, personId: w.person.id, personName: w.person.name, campAdmin: false, coordinator: false, busCoordinator: false, resident: false, canAct: w.perms.includes("staff.manage"), bizPerms: [], slug: w.h.slug };
  }
  if (side.suite === "businessconnect") {
    const w = bizWho(session, side.tenantId);
    if (!w.perms.includes("bookings.view")) throw forbidden("Your role doesn't include marketplace requests. Ask the owner or an admin.");
    return { suite: "businessconnect", tenantId: w.b.id, tenantName: w.b.name, personId: w.person.id, personName: w.person.name, campAdmin: false, coordinator: false, busCoordinator: false, resident: false, canAct: w.perms.includes("bookings.manage"), bizPerms: w.perms, slug: w.b.slug };
  }
  const person = personFrom(session);
  if (!person.memberships.some((m) => m.roles.includes("platform_admin"))) throw notFound();
  return { suite: "platform", tenantId: "platform", tenantName: "CollabMint", personId: person.id, personName: person.name, campAdmin: false, coordinator: false, busCoordinator: false, resident: false, canAct: true, bizPerms: [], slug: undefined };
}
const visibilityOf = (v: Viewer): ListingVisibility => (v.suite === "homeconnect" ? "homeconnect" : "campconnect");
const audienceOf = (v: Viewer) => (v.suite === "campconnect" ? v.tenantId : "homeconnect");

const bizBySlug = (slug: string) => [...businessesDb().businesses.values()].find((b) => b.slug === slug);
const bizById = (id: string) => businessesDb().businesses.get(id);
const tenantName = (suite: Suite, id: string) =>
  suite === "campconnect" ? (store().camps.find((c) => c.id === id)?.name ?? "Camp") : suite === "homeconnect" ? (householdsDb().households.get(id)?.name ?? "Household") : (bizById(id)?.name ?? "Business");
const tenantLabel = (suite: Suite, id: string) => (suite === "campconnect" ? `${tenantName(suite, id)} camp` : tenantName(suite, id));
const memberName = (id: string) => businessesDb().members.get(id)?.name ?? "Team member";
const moneyOf = (amountMinor: number, currency = "AED") => ({ amountMinor, currency });

// ---- Providers ---------------------------------------------------------------------------------------------------------

function moderationOf(slug: string, audience: string): StoredModeration {
  return db().moderation.get(`${slug}~${audience}`) ?? { status: "approved", submittedOn: dayOf(-30), version: 0 };
}
function ratingOf(slug: string) {
  const rs = [...db().reviews.values()].filter((r) => r.slug === slug);
  return { average: rs.length ? Math.round((rs.reduce((n, r) => n + r.rating, 0) / rs.length) * 10) / 10 : 0, count: rs.length };
}
function allProviders(): Provider[] {
  return listingsAll().flatMap((l) => {
    const p = db().profiles.get(l.slug);
    if (!p) return [];
    const biz = bizBySlug(l.slug);
    return [{ id: biz?.id ?? `ext_${l.slug}`, slug: l.slug, name: l.name, industry: l.industry, summary: l.summary, categories: [...p.categories], services: l.services, areas: l.areas, city: l.city, kind: p.kind, verified: p.verification === "verified", rating: ratingOf(l.slug), onCollabMint: l.onCollabMint, photos: [...p.photos], email: l.email, phone: l.phone, website: l.website }];
  });
}
function visibleProviders(v: Viewer): Provider[] {
  const vis = visibilityOf(v);
  const aud = audienceOf(v);
  return allProviders().filter((p) => db().profiles.get(p.slug)!.visibility.includes(vis) && moderationOf(p.slug, aud).status === "approved");
}

// ---- Grants ------------------------------------------------------------------------------------------------------------

function grantStatus(g: StoredGrant): Grant["status"] {
  if (g.status === "revoked") return "revoked";
  return g.expiresOn && g.expiresOn < today() ? "expired" : "active";
}
function addGrant(source: { suite: Suite; tenantId: string }, destination: { suite: Suite; tenantId: string }, purpose: string, scopes: GrantScope[], by: { id: string; name: string }, requestIds: string[]) {
  const id = `gr_${++db().seq}`;
  db().grants.set(id, { id, purpose, source, destination, scopes, authorisedBy: by.name, authorisedById: by.id, authorisedOn: today(), expiresOn: addDaysToLocalDate(today(), 365), status: "active", requestIds, version: 1 });
  db().events.push({ id: `${id}_e1`, grantId: id, at: new Date().toISOString(), actor: by.name, action: `Authorised with consent: ${scopes.length} scopes` });
  return id;
}

/** Grants a side can see: its own as source or destination. Camp members other than admins see the ones they authorised. */
function grantsFor(v: Viewer): StoredGrant[] {
  return [...db().grants.values()].filter((g) => {
    if (v.suite === "businessconnect") return g.destination.tenantId === v.tenantId;
    if (g.source.tenantId !== v.tenantId) return false;
    if (v.suite !== "campconnect" || g.authorisedById === v.personId) return true;
    // Camp admins see the camp's own grants (events, transport), never a resident's personal ones.
    return v.campAdmin && !g.requestIds.some((id) => db().requests.get(id)?.kind === "resident");
  });
}
function canRevoke(v: Viewer, g: StoredGrant) {
  if (grantStatus(g) !== "active") return false;
  if (v.suite === "businessconnect") return v.bizPerms.includes("workspace.manage");
  if (v.suite === "homeconnect") return v.canAct;
  return v.campAdmin || g.authorisedById === v.personId;
}
function toGrant(v: Viewer, g: StoredGrant): Grant {
  return {
    id: g.id,
    purpose: g.purpose,
    source: { ...g.source, name: tenantLabel(g.source.suite, g.source.tenantId) },
    destination: { ...g.destination, name: tenantLabel(g.destination.suite, g.destination.tenantId) },
    scopes: [...g.scopes],
    authorisedBy: g.authorisedBy,
    authorisedOn: g.authorisedOn,
    expiresOn: g.expiresOn,
    status: grantStatus(g),
    revoked: g.revoked,
    requestIds: [...g.requestIds],
    canRevoke: canRevoke(v, g),
    version: g.version,
  };
}
/** The M3 shared calendar (household → camp) as a grant row, managed on the CampConnect page. */
function calendarGrants(v: Viewer): Grant[] {
  const out: Grant[] = [];
  for (const l of linkDb().links.values()) {
    const mine = (v.suite === "homeconnect" && l.householdId === v.tenantId) || (v.suite === "campconnect" && v.campAdmin && l.campId === v.tenantId);
    if (!mine) continue;
    const h = householdsDb().households.get(l.householdId);
    out.push({
      id: `cal_${l.householdId}`,
      purpose: "Shared calendar (CampConnect + HomeConnect)",
      source: { suite: "homeconnect", tenantId: l.householdId, name: h?.name ?? "Household" },
      destination: { suite: "campconnect", tenantId: l.campId, name: tenantLabel("campconnect", l.campId) },
      scopes: [...l.shares],
      authorisedBy: personName(l.personId),
      authorisedOn: l.connectedOn,
      status: "active",
      requestIds: [],
      manageHref: v.suite === "homeconnect" && h ? `/homeconnect/${h.slug}/campconnect` : undefined,
      canRevoke: false,
      version: l.version,
    });
  }
  return out;
}
function grantsView(v: Viewer): GrantsView {
  const own = grantsFor(v);
  const ids = new Set(own.map((g) => g.id));
  const cal = calendarGrants(v);
  const calEvents: GrantEvent[] = cal.flatMap((g) => {
    const l = linkDb().links.get(g.source.tenantId);
    return (l?.history ?? []).map((h) => ({ id: h.id, grantId: g.id, at: h.at, actor: h.actor, action: h.action }));
  });
  return {
    grants: [...own.map((g) => toGrant(v, g)), ...cal].sort((a, b) => (a.status === b.status ? b.authorisedOn.localeCompare(a.authorisedOn) : a.status === "active" ? -1 : 1)),
    events: [...db().events.filter((e) => ids.has(e.grantId)), ...calEvents].sort((a, b) => b.at.localeCompare(a.at)),
  };
}

// ---- Requests ----------------------------------------------------------------------------------------------------------

function roleIn(v: Viewer, r: StoredRequest): "requester" | "provider" | null {
  if (v.suite === "businessconnect") return bizById(v.tenantId)?.slug === r.providerSlug ? "provider" : null;
  if (v.suite !== r.suite || v.tenantId !== r.tenantId) return null;
  if (v.suite === "homeconnect") return "requester";
  // In a camp: the person who sent it, and coordinators and camp admins for event vendor requests. A resident's own
  // request stays private to them: not other residents, not camp admins.
  if (r.requesterId === v.personId || (r.kind === "event_vendor" && (v.coordinator || v.campAdmin))) return "requester";
  return null;
}
function requestOf(v: Viewer, id: string) {
  const r = db().requests.get(id);
  const role = r ? roleIn(v, r) : null;
  if (!r || !role) throw notFound();
  return { r, role };
}
const limitFor = (v: Viewer, r: StoredRequest) => (r.kind === "event_vendor" && !v.campAdmin ? connectSpendLimits[v.personId] : undefined);

function nextOf(v: Viewer, r: StoredRequest, role: "requester" | "provider"): ServiceRequest["next"] {
  const g = db().grants.get(r.grantId);
  const live = g ? grantStatus(g) === "active" : false;
  const actions = REQUEST_FLOW[r.status][role] ?? [];
  const out: ServiceRequest["next"] = [];
  for (const a of actions) {
    if (a === "close_budget" && (r.kind !== "event_vendor" || r.event?.closed)) continue;
    if (a === "review" && (r.reviewId || r.requesterId !== v.personId)) continue;
    let blockedBy: string | undefined;
    if (!v.canAct) blockedBy = role === "provider" ? "Your role can view requests but not act on them." : "Your role can't act on service requests.";
    else if (!live && !AFTER_REVOKE.includes(a)) blockedBy = "The integration grant has ended, so no more information is exchanged for this request.";
    else if (a === "approve_quote" && r.quote) {
      const limit = limitFor(v, r);
      if (r.quote.validUntil < today()) blockedBy = "This quote has expired. Ask the provider for a new one.";
      else if (r.kind === "event_vendor" && !v.campAdmin && limit === undefined) blockedBy = "You don't have a delegated spending limit for vendor quotes.";
      else if (limit !== undefined && r.quote.amountMinor > limit) blockedBy = `This is above your delegated spending limit of ${r.currency} ${(limit / 100).toLocaleString("en-GB")}. A camp admin can approve it.`;
    } else if (a === "start" && !r.booking?.staffIds.length) blockedBy = "Assign staff first.";
    out.push({ action: a, blockedBy });
  }
  return out;
}

function toSummary(v: Viewer, r: StoredRequest): RequestSummary {
  const p = listingsAll().find((l) => l.slug === r.providerSlug);
  const g = db().grants.get(r.grantId);
  const provider = v.suite === "businessconnect";
  return {
    id: r.id,
    number: r.number,
    kind: r.kind,
    title: r.title,
    status: r.status,
    provider: { id: bizBySlug(r.providerSlug)?.id ?? r.providerSlug, slug: r.providerSlug, name: p?.name ?? "Provider" },
    requester: { tenant: tenantLabel(r.suite, r.tenantId), name: provider && r.kind === "household" ? tenantName(r.suite, r.tenantId) : shortName(personName(r.requesterId)), suite: r.suite },
    preferredDate: r.preferredOn,
    amount: r.invoice ? moneyOf(r.invoice.amountMinor, r.currency) : r.quote ? moneyOf(r.quote.amountMinor, r.currency) : undefined,
    updatedAt: r.updatedAt,
    exchangeStopped: !g || grantStatus(g) !== "active",
  };
}
function toRequest(v: Viewer, r: StoredRequest, role: "requester" | "provider"): ServiceRequest {
  const g = db().grants.get(r.grantId);
  const live = g ? grantStatus(g) === "active" : false;
  const review = r.reviewId ? db().reviews.get(r.reviewId) : undefined;
  const limit = limitFor(v, r);
  return {
    ...toSummary(v, r),
    category: r.category,
    details: r.details,
    scope: [...r.scope],
    recurring: r.recurring,
    // The provider sees the service address only while the grant is active and includes it.
    address: role === "requester" || (live && g?.scopes.includes("service_address")) ? r.address : undefined,
    event: r.event ? { title: r.event.title, date: r.event.date, budget: moneyOf(r.event.budgetMinor, r.currency), committed: moneyOf(r.event.committedMinor, r.currency), closed: r.event.closed } : undefined,
    quote: r.quote ? { amount: moneyOf(r.quote.amountMinor, r.currency), note: r.quote.note, validUntil: r.quote.validUntil, at: r.quote.at } : undefined,
    booking: r.booking
      ? {
          date: r.booking.date,
          start: r.booking.start,
          end: r.booking.end,
          // The requester sees first names only, and no equipment or vehicles.
          staff: r.booking.staffIds.map((id) => (role === "provider" ? memberName(id) : memberName(id).split(" ")[0]!)),
          resources: role === "provider" ? r.booking.resourceIds.map((id) => (businessesDb().sales.resources.get(id)?.name ?? "Resource")) : [],
          visits: r.recurring ? [0, 1, 2, 3].map((i) => addDaysToLocalDate(r.booking!.date, i * (r.recurring === "weekly" ? 7 : r.recurring === "fortnightly" ? 14 : 28))) : [r.booking.date],
        }
      : undefined,
    updates: r.updates.filter((u) => role === "provider" || u.shared).map((u) => ({ ...u })),
    invoice: r.invoice ? { number: r.invoice.number, amount: moneyOf(r.invoice.amountMinor, r.currency), issuedOn: r.invoice.issuedOn, status: r.invoice.status, paidOn: r.invoice.paidOn, method: r.invoice.method } : undefined,
    review: review ? { id: review.id, author: review.author, rating: review.rating, text: review.text, at: review.at, suite: review.suite } : undefined,
    grant: g ? { id: g.id, status: grantStatus(g), scopes: [...g.scopes] } : null,
    role,
    next: nextOf(v, r, role),
    approvalLimit: limit === undefined ? undefined : moneyOf(limit, r.currency),
    history: r.history.map((h) => ({ ...h })),
    version: r.version,
  };
}
function assignOptions(r: StoredRequest): AssignOptions {
  const b = bizBySlug(r.providerSlug)!;
  const staff = [...businessesDb().members.values()].filter((m) => m.businessId === b.id && m.status === "active" && ["employee", "contractor", "manager"].includes(m.role));
  const resources = [...businessesDb().sales.resources.values()].filter((x) => x.businessId === b.id);
  return { staff: staff.map((m) => ({ id: m.id, name: m.name, title: m.jobTitle })), resources: resources.map((x) => ({ id: x.id, name: x.name })) };
}

const OPEN: RequestStatus[] = ["requested", "quoted", "booked", "in_progress", "completed", "verified", "invoiced"];

// ---- Moderation ------------------------------------------------------------------------------------------------------

function moderationItems(v: Viewer): ModerationView {
  const items: ModerationItem[] = [];
  const provs = allProviders();
  const add = (p: Provider, audience: string, audienceLabel: string) => {
    const m = moderationOf(p.slug, audience);
    items.push({
      providerId: p.id,
      providerSlug: p.slug,
      providerName: p.name,
      audience,
      audienceLabel,
      status: m.status,
      verification: db().profiles.get(p.slug)!.verification,
      reports: db().reports.filter((x) => x.slug === p.slug && x.audience === audience).map((x) => ({ id: x.id, reason: x.reason, by: x.by, at: x.at })),
      submittedOn: m.submittedOn,
      version: m.version,
    });
  };
  if (v.suite === "campconnect") {
    if (!v.campAdmin) throw forbidden("Only camp admins moderate marketplace listings for the camp.");
    for (const p of provs) if (db().profiles.get(p.slug)!.visibility.includes("campconnect")) add(p, v.tenantId, `${v.tenantName} camp`);
    return { items, scope: "camp" };
  }
  if (v.suite !== "platform") throw notFound();
  for (const p of provs) {
    const prof = db().profiles.get(p.slug)!;
    if (prof.visibility.includes("homeconnect")) add(p, "homeconnect", "HomeConnect");
    const camps = new Set([...[...db().moderation.keys()].filter((k) => k.startsWith(`${p.slug}~`)).map((k) => k.split("~")[1]!), ...db().reports.filter((x) => x.slug === p.slug).map((x) => x.audience)]);
    for (const c of camps) if (c !== "homeconnect") add(p, c, `${tenantName("campconnect", c)} camp`);
    if (prof.visibility.includes("campconnect") && !camps.size) add(p, "campconnect", "All camps");
  }
  return { items, scope: "platform" };
}

// ---- Transport ---------------------------------------------------------------------------------------------------------

function toLink(l: StoredLink, side: "camp" | "provider"): TransportLink {
  const g = db().grants.get(l.grantId)!;
  const live = grantStatus(g) === "active";
  const route = busRouteSeed.find((r) => r.id === l.routeId)!;
  const b = bizById(l.providerId)!;
  const vehicle = l.vehicleId ? db().vehicles.get(l.vehicleId) : undefined;
  // Counts only: how many riders board at each stop. Names, ages, grades and guardians stay in CampConnect.
  const counts = new Map<string, number>();
  for (const rd of busRiders) if (rd.stopId) counts.set(rd.stopId, (counts.get(rd.stopId) ?? 0) + 1);
  const shareBack = live || side === "provider";
  return {
    id: l.id,
    camp: { id: l.campId, name: tenantLabel("campconnect", l.campId) },
    provider: { id: b.id, name: b.name, slug: b.slug },
    route: { id: route.id, name: route.name, days: l.days, am: route.stops[0]?.amTime ?? "", pm: route.stops[route.stops.length - 1]?.pmTime ?? "" },
    stops: side === "camp" || live ? route.stops.map((s) => ({ name: s.name, time: s.amTime, riders: counts.get(s.id) ?? 0 })) : [],
    driver: shareBack && l.driverId ? { id: l.driverId, name: side === "camp" ? memberName(l.driverId) : memberName(l.driverId) } : undefined,
    vehicle: shareBack && vehicle ? { id: vehicle.id, name: vehicle.name, plate: vehicle.plate } : undefined,
    invoices: l.invoices.map((i) => ({ ...i })),
    grant: { id: g.id, status: grantStatus(g) },
    version: l.version,
  };
}
function transportView(v: Viewer): TransportView {
  if (v.suite === "campconnect") {
    if (!v.busCoordinator) throw forbidden("Transport providers are managed by the bus coordinator and camp admins.");
    const links = [...db().links.values()].filter((l) => l.campId === v.tenantId);
    const linked = new Set(links.filter((l) => grantStatus(db().grants.get(l.grantId)!) === "active").map((l) => l.routeId));
    return {
      role: "camp",
      links: links.map((l) => toLink(l, "camp")),
      vehicles: [],
      drivers: [],
      providers: visibleProviders(v).filter((p) => p.onCollabMint && p.categories.includes("Transport")).map((p) => ({ id: p.id, name: p.name, slug: p.slug })),
      routes: busRouteSeed.filter((r) => r.campId === v.tenantId && !linked.has(r.id)).map((r) => ({ id: r.id, name: r.name })),
      canManage: true,
    };
  }
  if (v.suite !== "businessconnect") throw notFound();
  const links = [...db().links.values()].filter((l) => l.providerId === v.tenantId);
  const drivers = [...businessesDb().members.values()].filter((m) => m.businessId === v.tenantId && m.status === "active" && /driver/i.test(m.jobTitle));
  const assigned = new Set(links.map((l) => l.driverId));
  const weekday = new Date(`${today()}T12:00:00Z`).getUTCDay();
  return {
    role: "provider",
    links: links.map((l) => toLink(l, "provider")),
    vehicles: [...db().vehicles.values()].filter((x) => x.businessId === v.tenantId).map((x) => ({ ...x, log: [...x.log].sort((a, b) => b.at.localeCompare(a.at)) })),
    drivers: drivers.map((m) => ({ id: m.id, name: m.name, onShiftToday: assigned.has(m.id) && weekday >= 1 && weekday <= 5 })),
    providers: [],
    routes: [],
    canManage: v.bizPerms.includes("schedule.manage"),
  };
}

// ---- API ------------------------------------------------------------------------------------------------------------------

type Keys = keyof ConnectApi;

export const connectMock: Pick<ConnectApi, Keys> = {
  async connectMarketplace(session, side, q) {
    await delay();
    const v = viewer(session, side);
    if (v.suite !== "campconnect" && v.suite !== "homeconnect") throw notFound();
    const all = visibleProviders(v);
    const words = q.q?.trim().toLowerCase();
    const providers = all.filter(
      (p) =>
        (!words || [p.name, p.summary, ...p.services, ...p.categories].join(" ").toLowerCase().includes(words)) &&
        (!q.category || p.categories.includes(q.category)) &&
        (!q.area || p.areas.includes(q.area)) &&
        (!q.verified || p.verified),
    );
    return {
      providers: providers.sort((a, b) => Number(b.verified) - Number(a.verified) || b.rating.average - a.rating.average || a.name.localeCompare(b.name)),
      categories: [...new Set(all.flatMap((p) => p.categories))].sort(),
      areas: [...new Set(all.flatMap((p) => p.areas))].sort(),
      total: all.length,
    };
  },

  async connectProvider(session, side, slug) {
    await delay();
    const v = viewer(session, side);
    if (v.suite !== "campconnect" && v.suite !== "homeconnect") throw notFound();
    const p = visibleProviders(v).find((x) => x.slug === slug);
    if (!p) throw notFound();
    const reviews = [...db().reviews.values()].filter((r) => r.slug === slug).sort((a, b) => b.at.localeCompare(a.at));
    const mine = [...db().requests.values()].filter((r) => r.providerSlug === slug && roleIn(v, r) === "requester").map((r) => toSummary(v, r));
    let canRequest: ProviderDetail["canRequest"] = { ok: true };
    if (!p.onCollabMint) canRequest = { ok: false, reason: `${p.name} isn't on CollabMint yet, so requests go by email or phone. Nothing is shared from here.` };
    else if (!v.canAct) canRequest = { ok: false, reason: "Your family role doesn't include booking services. Ask the household owner." };
    else if (v.suite === "campconnect" && !v.resident && !v.coordinator && !v.campAdmin) canRequest = { ok: false, reason: "Requests are for residents and coordinators." };
    return { ...p, reviews: reviews.map((r) => ({ id: r.id, author: r.author, rating: r.rating, text: r.text, at: r.at, suite: r.suite })), myRequests: mine, canRequest, reported: db().reports.some((x) => x.slug === slug && x.byId === v.personId) };
  },

  async reportConnectProvider(session, side, slug, reason) {
    await delay();
    const v = viewer(session, side);
    if (v.suite !== "campconnect" && v.suite !== "homeconnect") throw notFound();
    if (!visibleProviders(v).some((p) => p.slug === slug)) throw notFound();
    const text = reason.trim();
    if (text.length < 5) throw validation([{ field: "reason", code: "too_short", message: "Tell us what's wrong (at least 5 characters)." }]);
    if (db().reports.some((x) => x.slug === slug && x.byId === v.personId)) throw conflict("already_reported", "You've already reported this listing. A moderator will look at it.");
    db().reports.push({ id: `rep_${++db().seq}`, slug, audience: audienceOf(v), reason: text.slice(0, 300), by: shortName(v.personName), byId: v.personId, at: new Date().toISOString() });
    return { reported: true };
  },

  async connectRequests(session, side, q) {
    await delay();
    const v = viewer(session, side);
    const mine = [...db().requests.values()].filter((r) => roleIn(v, r));
    const items = mine.filter((r) => !q.status || (q.status === "open" ? OPEN.includes(r.status) : r.status === q.status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { items: items.map((r) => toSummary(v, r)), openCount: mine.filter((r) => OPEN.includes(r.status)).length };
  },

  async connectRequest(session, side, requestId) {
    await delay();
    const v = viewer(session, side);
    const { r, role } = requestOf(v, requestId);
    return { request: toRequest(v, r, role), assign: role === "provider" && v.canAct ? assignOptions(r) : null };
  },

  async createConnectRequest(session, side, input, key) {
    await delay();
    const v = viewer(session, side);
    if (v.suite !== "campconnect" && v.suite !== "homeconnect") throw notFound();
    const suite = v.suite;
    return once(`${v.personId}:${key}`, () => {
      const p = visibleProviders(v).find((x) => x.slug === input.providerSlug);
      if (!p) throw notFound();
      if (!p.onCollabMint) throw conflict("not_on_collabmint", `${p.name} takes requests by email or phone.`);
      if (!v.canAct) throw forbidden("Your family role doesn't include booking services. Ask the household owner.");
      const kindOk = v.suite === "homeconnect" ? input.kind === "household" : input.kind === "resident" ? v.resident : input.kind === "event_vendor" ? v.coordinator || v.campAdmin : false;
      if (!kindOk) throw forbidden(input.kind === "event_vendor" ? "Only committee coordinators and camp admins request event vendors." : "This kind of request isn't available here.");
      if (!input.consent) throw problem(422, "consent_required", "Consent needed", "Confirm what will be shared before sending the request.", { errors: [{ field: "consent", code: "required", message: "Tick to confirm what you're sharing." }] });
      const errors: { field: string; code: string; message: string }[] = [];
      if (input.title.trim().length < 3) errors.push({ field: "title", code: "too_short", message: "Give the request a short title." });
      if (input.details.trim().length < 10) errors.push({ field: "details", code: "too_short", message: "Describe what you need (at least 10 characters)." });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.preferredDate) || input.preferredDate < today()) errors.push({ field: "preferredDate", code: "invalid", message: "Choose today or a later date." });
      if (!input.scope.length) errors.push({ field: "scope", code: "required", message: "List at least one thing in scope." });
      if (input.kind === "household" && !input.address?.trim()) errors.push({ field: "address", code: "required", message: "Add the service address." });
      if (input.kind === "event_vendor" && (!input.event?.title.trim() || !input.event.budgetMinor || input.event.budgetMinor <= 0)) errors.push({ field: "event", code: "required", message: "Name the event and its budget." });
      if (errors.length) throw validation(errors);
      const id = `cr_${++db().seq}`;
      const scopes = REQUEST_SCOPES[input.kind];
      const grantId = addGrant({ suite, tenantId: v.tenantId }, { suite: "businessconnect", tenantId: p.id }, `${input.kind === "event_vendor" ? "Event vendor" : input.kind === "household" ? "Household service" : "Resident service request"}: ${input.title.trim()}`, scopes, { id: v.personId, name: v.personName }, [id]);
      const now = new Date().toISOString();
      const r: StoredRequest = {
        id,
        number: `CR-${db().seq}`,
        kind: input.kind,
        providerSlug: p.slug,
        suite,
        tenantId: v.tenantId,
        requesterId: v.personId,
        title: input.title.trim().slice(0, 100),
        category: p.categories.includes(input.category) ? input.category : (p.categories[0] ?? "Other"),
        details: input.details.trim().slice(0, 1000),
        scope: input.scope.map((s) => s.trim()).filter(Boolean).slice(0, 12),
        preferredOn: input.preferredDate,
        recurring: input.kind === "household" ? input.recurring : null,
        address: input.kind === "household" ? input.address?.trim().slice(0, 200) : undefined,
        event: input.kind === "event_vendor" && input.event ? { title: input.event.title.trim(), date: input.event.date || input.preferredDate, budgetMinor: input.event.budgetMinor, committedMinor: 0, closed: false } : undefined,
        status: "requested",
        updates: [],
        grantId,
        currency: bizById(p.id)?.currency ?? "AED",
        updatedAt: now,
        history: [{ at: now, actor: v.personName, action: "Sent the request with consent to share" }],
        version: 1,
      };
      db().requests.set(id, r);
      return toRequest(v, r, "requester");
    });
  },

  async connectRequestStep(session, side, requestId, action, input, version, key) {
    await delay();
    const v = viewer(session, side);
    return once(`${v.personId}:${key}`, () => {
      const { r, role } = requestOf(v, requestId);
      checkVersion(r.version, version);
      const step = nextOf(v, r, role).find((n) => n.action === action);
      if (!step) throw conflict("invalid_step", "That step isn't available for this request any more. We've loaded the latest.");
      if (step.blockedBy) {
        const g = db().grants.get(r.grantId);
        if (!g || grantStatus(g) !== "active") throw conflict("grant_revoked", step.blockedBy);
        throw forbidden(step.blockedBy);
      }
      const now = new Date().toISOString();
      const actor = role === "provider" ? v.tenantName : v.personName;
      let note = "";
      switch (action) {
        case "submit_quote": {
          const amt = input.amountMinor ?? 0;
          const days = input.validDays ?? 14;
          const errs = [];
          if (!Number.isInteger(amt) || amt <= 0) errs.push({ field: "amount", code: "invalid", message: "Enter the quote amount." });
          if (days < 1 || days > 60) errs.push({ field: "validDays", code: "invalid", message: "Valid for 1 to 60 days." });
          if (errs.length) throw validation(errs);
          r.quote = { amountMinor: amt, note: (input.note ?? "").trim().slice(0, 500), validUntil: addDaysToLocalDate(today(), days), at: now };
          note = r.status === "quoted" ? "Revised the quote" : "Sent a quote";
          break;
        }
        case "approve_quote": {
          r.booking = { date: r.preferredOn < today() ? today() : r.preferredOn, start: "09:00", end: "12:00", staffIds: [], resourceIds: [] };
          if (r.event && r.quote) r.event.committedMinor += r.quote.amountMinor;
          note = r.event ? `Approved the quote within the delegated limit; ${r.currency} ${(r.quote!.amountMinor / 100).toLocaleString("en-GB")} committed to ${r.event.title}` : "Approved the quote";
          break;
        }
        case "assign": {
          const opts = assignOptions(r);
          const staffIds = (input.staffIds ?? []).filter((id) => opts.staff.some((s) => s.id === id));
          const resourceIds = (input.resourceIds ?? []).filter((id) => opts.resources.some((s) => s.id === id));
          const errs = [];
          if (!staffIds.length) errs.push({ field: "staffIds", code: "required", message: "Choose at least one person." });
          if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date < today()) errs.push({ field: "date", code: "invalid", message: "Choose today or a later date." });
          if (!input.start || !input.end || input.end <= input.start) errs.push({ field: "end", code: "invalid", message: "End after the start." });
          if (errs.length) throw validation(errs);
          r.booking = { date: input.date!, start: input.start!, end: input.end!, staffIds, resourceIds };
          note = `Scheduled ${input.date} ${input.start}–${input.end} and assigned ${staffIds.length} ${staffIds.length === 1 ? "person" : "people"}`;
          break;
        }
        case "post_update": {
          const text = (input.text ?? "").trim();
          if (text.length < 2) throw validation([{ field: "text", code: "required", message: "Write the update." }]);
          r.updates.push({ id: `${r.id}_u${r.updates.length}_${++db().seq}`, at: now, by: input.shared === false ? v.personName : v.tenantName, text: text.slice(0, 500), shared: input.shared !== false });
          note = input.shared === false ? "Added an internal note" : "Posted a status update";
          break;
        }
        case "send_invoice": {
          const amt = input.amountMinor ?? r.quote?.amountMinor ?? 0;
          if (!amt || amt <= 0) throw validation([{ field: "amount", code: "invalid", message: "Enter the invoice amount." }]);
          r.invoice = { number: `INV-${r.number.slice(3)}`, amountMinor: amt, issuedOn: today(), status: "sent" };
          note = `Sent invoice ${r.invoice.number}`;
          break;
        }
        case "record_payment": {
          if (!r.invoice) throw conflict("no_invoice", "There's no invoice to pay yet.");
          r.invoice.status = "paid";
          r.invoice.paidOn = today();
          r.invoice.method = (input.method ?? "Bank transfer").slice(0, 40);
          note = `Recorded payment of ${r.invoice.number}`;
          break;
        }
        case "close_budget":
          r.event!.closed = true;
          note = `Closed the ${r.event!.title} budget`;
          break;
        case "review": {
          const rating = input.rating ?? 0;
          if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw validation([{ field: "rating", code: "required", message: "Choose 1 to 5 stars." }]);
          const id = `rv_${++db().seq}`;
          db().reviews.set(id, { id, slug: r.providerSlug, author: shortName(v.personName), rating: rating as Review["rating"], text: (input.text ?? "").trim().slice(0, 500), at: now, suite: r.suite });
          r.reviewId = id;
          note = `Left a ${rating}-star review`;
          break;
        }
        default:
          note = { decline: "Declined the request", cancel: "Cancelled the request", decline_quote: "Declined the quote", start: "Started the work", complete: "Marked the work complete", verify: "Verified the work was completed" }[action as string] ?? action;
      }
      const to = REQUEST_TRANSITION[action];
      if (to) r.status = to;
      r.history.unshift({ at: now, actor, action: note });
      r.updatedAt = now;
      r.version++;
      return toRequest(v, r, role);
    });
  },

  async connectGrants(session, side) {
    await delay();
    const v = viewer(session, side);
    if (v.suite === "platform") throw notFound();
    return grantsView(v);
  },

  async revokeConnectGrant(session, side, grantId, reason, version) {
    await delay();
    const v = viewer(session, side);
    const g = grantsFor(v).find((x) => x.id === grantId);
    if (!g) throw notFound();
    if (!canRevoke(v, g)) throw grantStatus(g) === "active" ? forbidden("Your role can't revoke this grant.") : conflict("not_active", "This grant has already ended.");
    checkVersion(g.version, version);
    g.status = "revoked";
    g.revoked = { on: today(), by: v.personName, reason: reason.trim().slice(0, 200) || undefined };
    g.version++;
    db().events.push({ id: `${g.id}_e${++db().seq}`, grantId: g.id, at: new Date().toISOString(), actor: v.personName, action: `Revoked: future exchange stopped${g.revoked.reason ? ` (${g.revoked.reason})` : ""}` });
    return grantsView(v);
  },

  async connectModeration(session, side) {
    await delay();
    return moderationItems(viewer(session, side));
  },

  async moderateConnectListing(session, side, providerId, audience, action, version) {
    await delay();
    const v = viewer(session, side);
    const view = moderationItems(v);
    const item = view.items.find((i) => i.providerId === providerId && i.audience === audience);
    if (!item) throw notFound();
    if ((action === "verify" || action === "reject_verification") && v.suite !== "platform") throw forbidden("Only CollabMint verifies providers.");
    checkVersion(item.version, version);
    const key = `${item.providerSlug}~${audience}`;
    const cur = moderationOf(item.providerSlug, audience);
    if (action === "approve" || action === "hide") db().moderation.set(key, { status: action === "approve" ? "approved" : "hidden", submittedOn: cur.submittedOn, version: cur.version + 1 });
    else if (action === "dismiss_reports") {
      db().reports = db().reports.filter((x) => !(x.slug === item.providerSlug && x.audience === audience));
      db().moderation.set(key, { ...cur, version: cur.version + 1 });
    } else {
      const p = db().profiles.get(item.providerSlug)!;
      p.verification = action === "verify" ? "verified" : "none";
      p.version++;
      db().moderation.set(key, { ...cur, version: cur.version + 1 });
    }
    return moderationItems(v);
  },

  async connectProfile(session, businessId) {
    await delay();
    const w = bizWho(session, businessId);
    if (!w.perms.includes("bookings.view")) throw forbidden("Your role doesn't include the marketplace profile.");
    return profileOf(w.b.id, w.b.slug);
  },

  async updateConnectProfile(session, businessId, input, version) {
    await delay();
    const w = bizWho(session, businessId);
    if (!w.perms.includes("workspace.manage")) throw forbidden("Only owners and admins change the marketplace profile.");
    const cur = db().profiles.get(w.b.slug);
    checkVersion(cur?.version ?? 0, version);
    const categories = [...new Set(input.categories)].filter((c) => CONNECT_CATEGORIES.includes(c));
    const errs = [];
    if (!categories.length || categories.length > 3) errs.push({ field: "categories", code: "invalid", message: "Choose one to three categories." });
    if (input.photos.length > 6) errs.push({ field: "photos", code: "too_many", message: "Up to six photos." });
    if (errs.length) throw validation(errs);
    const visibility = (["campconnect", "homeconnect"] as const).filter((x) => input.visibility.includes(x));
    db().profiles.set(w.b.slug, { categories, visibility, photos: input.photos.map((p) => p.trim().slice(0, 80)).filter(Boolean), kind: input.kind, verification: cur?.verification ?? "none", version: (cur?.version ?? 0) + 1 });
    return profileOf(w.b.id, w.b.slug);
  },

  async requestConnectVerification(session, businessId) {
    await delay();
    const w = bizWho(session, businessId);
    if (!w.perms.includes("workspace.manage")) throw forbidden("Only owners and admins request verification.");
    const p = db().profiles.get(w.b.slug);
    if (!p) throw conflict("no_profile", "Save your marketplace profile first.");
    if (p.verification !== "none") throw conflict("already_requested", p.verification === "verified" ? "You're already verified." : "Verification is already requested.");
    p.verification = "requested";
    p.version++;
    return profileOf(w.b.id, w.b.slug);
  },

  async connectTransport(session, side) {
    await delay();
    return transportView(viewer(session, side));
  },

  async linkConnectTransport(session, campId, input, key) {
    await delay();
    const v = viewer(session, { suite: "campconnect", tenantId: campId });
    return once(`${v.personId}:${key}`, () => {
      if (!v.busCoordinator) throw forbidden("Transport providers are linked by the bus coordinator or a camp admin.");
      if (!input.consent) throw problem(422, "consent_required", "Consent needed", "Confirm what the provider will see before linking.", { errors: [{ field: "consent", code: "required", message: "Tick to confirm what you're sharing." }] });
      const view = transportView(v);
      const route = view.routes.find((r) => r.id === input.routeId);
      const p = view.providers.find((x) => x.slug === input.providerSlug);
      const errs = [];
      if (!route) errs.push({ field: "routeId", code: "invalid", message: "Choose a route that isn't linked yet." });
      if (!p) errs.push({ field: "providerSlug", code: "invalid", message: "Choose a transport provider." });
      if (errs.length) throw validation(errs);
      const grantId = addGrant({ suite: "campconnect", tenantId: v.tenantId }, { suite: "businessconnect", tenantId: p!.id }, `Bus duty transport: ${route!.name}`, TRANSPORT_SCOPES, { id: v.personId, name: v.personName }, []);
      const id = `tl_${++db().seq}`;
      db().links.set(id, { id, campId: v.tenantId, routeId: route!.id, routeName: route!.name, providerId: p!.id, grantId, days: "Mon–Fri", invoices: [], version: 1 });
      return transportView(v);
    });
  },

  async assignConnectTransport(session, businessId, linkId, input, version) {
    await delay();
    const v = viewer(session, { suite: "businessconnect", tenantId: businessId });
    if (!v.bizPerms.includes("schedule.manage")) throw forbidden("Your role doesn't include assigning drivers.");
    const l = db().links.get(linkId);
    if (!l || l.providerId !== v.tenantId) throw notFound();
    if (grantStatus(db().grants.get(l.grantId)!) !== "active") throw conflict("grant_revoked", "The camp has ended this link, so nothing more is exchanged.");
    checkVersion(l.version, version);
    const view = transportView(v);
    const veh = db().vehicles.get(input.vehicleId);
    const errs = [];
    if (!view.drivers.some((d) => d.id === input.driverId)) errs.push({ field: "driverId", code: "invalid", message: "Choose one of your drivers." });
    if (!veh || veh.businessId !== v.tenantId) errs.push({ field: "vehicleId", code: "invalid", message: "Choose one of your vehicles." });
    else if (veh.status === "off_road") errs.push({ field: "vehicleId", code: "off_road", message: `${veh.name} is off the road. Choose another vehicle.` });
    if (errs.length) throw validation(errs);
    l.driverId = input.driverId;
    l.vehicleId = input.vehicleId;
    l.version++;
    db().events.push({ id: `${l.grantId}_e${++db().seq}`, grantId: l.grantId, at: new Date().toISOString(), actor: v.personName, action: `Shared driver and vehicle for ${l.routeName}` });
    return transportView(v);
  },

  async logConnectMaintenance(session, businessId, vehicleId, input, version) {
    await delay();
    const v = viewer(session, { suite: "businessconnect", tenantId: businessId });
    if (!v.bizPerms.includes("schedule.manage")) throw forbidden("Your role doesn't include vehicle maintenance.");
    const veh = db().vehicles.get(vehicleId);
    if (!veh || veh.businessId !== v.tenantId) throw notFound();
    checkVersion(veh.version, version);
    const errs = [];
    if (input.note.trim().length < 3) errs.push({ field: "note", code: "required", message: "Describe the work." });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.nextService)) errs.push({ field: "nextService", code: "invalid", message: "Choose the next service date." });
    if (errs.length) throw validation(errs);
    veh.log.push({ at: new Date().toISOString(), kind: input.kind.slice(0, 30) || "Service", note: input.note.trim().slice(0, 300), by: v.personName });
    if (input.kind === "Service") veh.lastService = today();
    veh.nextService = input.nextService;
    veh.status = input.status;
    veh.version++;
    return transportView(v);
  },
};

function profileOf(businessId: string, slug: string): MarketProfile {
  const p = db().profiles.get(slug);
  const listing = listingsAll().find((l) => l.slug === slug);
  const audiences = [...new Set([...[...db().moderation.keys()].filter((k) => k.startsWith(`${slug}~`)).map((k) => k.split("~")[1]!), ...db().reports.filter((x) => x.slug === slug).map((x) => x.audience)])];
  return {
    businessId,
    slug,
    listed: Boolean(listing),
    categories: p ? [...p.categories] : [],
    visibility: p ? [...p.visibility] : [],
    photos: p ? [...p.photos] : [],
    kind: p?.kind ?? "company",
    verification: p?.verification ?? "none",
    moderation: audiences.map((a) => ({ audience: a === "homeconnect" ? "HomeConnect" : `${tenantName("campconnect", a)} camp`, status: moderationOf(slug, a).status, reports: db().reports.filter((x) => x.slug === slug && x.audience === a).length })),
    rating: ratingOf(slug),
    reviews: [...db().reviews.values()].filter((r) => r.slug === slug).sort((a, b) => b.at.localeCompare(a.at)).map((r) => ({ id: r.id, author: r.author, rating: r.rating, text: r.text, at: r.at, suite: r.suite })),
    allCategories: CONNECT_CATEGORIES,
    version: p?.version ?? 0,
  };
}

