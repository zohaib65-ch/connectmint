// Staff hiring mock (M3 Batch 4). Listings are public and the same for every household; applications are keyed by
// household and only ever returned to that household (another employer's notes, interview, checks and offers stay
// private). Stage moves happen only through the matching action, each called by a person. Assigning creates the
// household staff record through the households domain, so the new person shows in Staff, Tasks and Payroll.

import "server-only";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { defineDomainStore, delay } from "../../mock/core";
import type { Session } from "../../contract";
import { seedApplications, seedListings, seedProviders, type SeedListing } from "@/demo-data/staff-hiring";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import { personName } from "../home-connect/mock-shared";
import { checkStaffLimit, checkVersion, createStaffRecord, feature, householdsDb, isLite, need, propertyList, who, type Who } from "../households/mock";
import type { StaffHiringApi } from "./contract";
import type { Application, ApplicationSummary, HiringCheck, HiringEvent, Provider, WorkerListing } from "./types";

type StoredApplication = Omit<Application, "listing" | "contact"> & { householdId: string; listingId: string };

function build() {
  const households = householdsDb().households;
  const now = Date.now();
  const apps = new Map<string, StoredApplication>();
  for (const a of seedApplications) {
    const tz = households.get(a.householdId)?.timeZone ?? "UTC";
    const today = localDateInZone(new Date(now), tz);
    const day = (d: number) => addDaysToLocalDate(today, d);
    const at = (d: number, time = "10:00") => new Date(`${day(d)}T${time}:00Z`).toISOString();
    const listing = seedListings.find((l) => l.id === a.listingId)!;
    const history: HiringEvent[] = [{ id: `${a.id}_e1`, at: at(a.requestedD), actor: personName(a.requestedBy), action: "Contact request sent", detail: `Through ${seedProviders.find((p) => p.id === listing.providerId)!.name}` }];
    if (a.consent?.status === "granted") history.push({ id: `${a.id}_e2`, at: at(a.consent.d ?? a.requestedD, "12:00"), actor: personName(a.requestedBy), action: "Candidate agreed to share details", detail: "Recorded from the provider's confirmation" });
    if (a.interview) {
      history.push({ id: `${a.id}_e3`, at: at(a.interview.d - 2), actor: personName(a.requestedBy), action: "Interview scheduled", detail: `${day(a.interview.d)} at ${a.interview.time}` });
      if (a.interview.outcome) history.push({ id: `${a.id}_e4`, at: at(a.interview.d, "19:00"), actor: personName(a.requestedBy), action: "Interview passed" });
    }
    for (const [i, c] of (a.checks ?? []).entries()) if (c.status === "verified") history.push({ id: `${a.id}_c${i}`, at: at(c.d ?? -1, "15:00"), actor: personName(a.requestedBy), action: "Check verified", detail: c.label });
    apps.set(a.id, {
      id: a.id,
      householdId: a.householdId,
      listingId: a.listingId,
      stage: a.stage,
      status: "open",
      requestedOn: day(a.requestedD),
      requestedBy: personName(a.requestedBy),
      message: a.message,
      consent: { status: a.consent?.status ?? "pending", on: a.consent?.d !== undefined ? day(a.consent.d) : undefined },
      interview: a.interview ? { date: day(a.interview.d), time: a.interview.time, mode: a.interview.mode, location: a.interview.location, outcome: a.interview.outcome, notes: a.interview.notes } : undefined,
      checks: (a.checks ?? []).map((c, i) => ({ id: `${a.id}_chk${i + 1}`, kind: c.kind, label: c.label, status: c.status, detail: c.detail, checkedOn: c.d !== undefined ? day(c.d) : undefined, checkedBy: c.status === "verified" ? personName(a.requestedBy) : undefined })),
      notes: a.notes.map((n, i) => ({ id: `${a.id}_n${i + 1}`, by: personName(n.by), body: n.body, at: at(n.d, "20:00") })),
      history: history.sort((x, y) => y.at.localeCompare(x.at)),
      version: 1,
    });
  }
  return { apps, idempotency: new Map<string, unknown>(), seq: 0 };
}

const hiringDb = defineDomainStore("staff-hiring", build);
const nextId = (p: string) => `${p}_${++hiringDb().seq}`;
function once<T>(key: string, fn: () => T): T {
  const db = hiringDb();
  if (db.idempotency.has(key)) return db.idempotency.get(key) as T;
  const r = fn();
  db.idempotency.set(key, r);
  return r;
}
const bad = (field: string, message: string) => validation([{ field, code: "invalid", message }]);

function hiringWho(session: Session, householdId: string): Who {
  const w = who(session, householdId);
  if (isLite(w.h) && w.h.sub.plan === "lite") throw problem(423, "plan_locked", "Full HomeConnect", "Upgrade this household to hire through HomeConnect.", { feature: "hc.roles" } as never);
  need(w, "staff.manage");
  feature(w, "hc.roles", "Hiring");
  return w;
}

// ---- Listings ------------------------------------------------------------------------------------------------------

const providerOf = (id: string) => seedProviders.find((p) => p.id === id && p.authorized);
function providerDto(w: Who, id: string): Provider {
  const p = providerOf(id)!;
  return { id: p.id, name: p.name, kind: p.kind, city: p.city, verifiedOn: addDaysToLocalDate(w.today, p.verifiedD) };
}
/** Only listings from authorized providers exist as far as a household can tell. */
const listings = () => seedListings.filter((l) => providerOf(l.providerId));

function listingDto(w: Who, l: SeedListing): WorkerListing {
  const mine = [...hiringDb().apps.values()].filter((a) => a.householdId === w.h.id && a.listingId === l.id).sort((a, b) => Number(a.status !== "open") - Number(b.status !== "open") || b.requestedOn.localeCompare(a.requestedOn))[0];
  return {
    id: l.id,
    name: l.name,
    headline: l.headline,
    jobRoles: l.jobRoles,
    availability: l.availability,
    city: l.city,
    yearsExperience: l.yearsExperience,
    languages: l.languages,
    skills: l.skills,
    about: l.about,
    rateFrom: { amountMinor: l.rateFromMinor, currency: w.h.currency },
    listedOn: addDaysToLocalDate(w.today, l.listedD),
    provider: providerDto(w, l.providerId),
    referenceCount: l.references.length,
    qualifications: l.qualifications,
    application: mine ? { id: mine.id, stage: mine.stage, status: mine.status } : undefined,
  };
}

// ---- Applications --------------------------------------------------------------------------------------------------

function appOf(w: Who, id: string): StoredApplication {
  const a = hiringDb().apps.get(id);
  // Another household's record answers exactly like one that doesn't exist.
  if (!a || a.householdId !== w.h.id) throw notFound();
  return a;
}
function toApp(w: Who, a: StoredApplication): Application {
  const l = seedListings.find((x) => x.id === a.listingId)!;
  const { householdId: _h, listingId: _l, ...rest } = a;
  void _h;
  void _l;
  const full = listingDto(w, l);
  return {
    ...rest,
    listing: { id: full.id, name: full.name, headline: full.headline, jobRoles: full.jobRoles, provider: full.provider, rateFrom: full.rateFrom, availability: full.availability },
    contact: a.consent.status === "granted" ? l.contact : undefined,
  };
}
function summary(w: Who, a: StoredApplication): ApplicationSummary {
  const x = toApp(w, a);
  return { id: x.id, listing: x.listing, stage: x.stage, status: x.status, closeReason: x.closeReason, requestedOn: x.requestedOn, version: x.version, checksDone: x.checks.filter((c) => c.status === "verified").length, checksTotal: x.checks.length };
}
function at(w: Who, a: StoredApplication, stage: StoredApplication["stage"], version: number) {
  checkVersion(a.version, version);
  if (a.status !== "open") throw conflict("closed", a.status === "hired" ? "This candidate has already joined your household." : "This hiring record is closed.");
  if (a.stage !== stage) throw conflict("wrong_stage", "This step isn't open yet, or it's already done. We've loaded the latest version.");
  void w;
}
function log(w: Who, a: StoredApplication, action: string, detail?: string) {
  a.history.unshift({ id: nextId("hev"), at: new Date().toISOString(), actor: w.person.name, action, detail });
  a.version++;
}

export const staffHiringMock: StaffHiringApi = {
  async hiringDirectory(session, householdId, q) {
    await delay();
    const w = hiringWho(session, householdId);
    const text = q.q?.trim().toLowerCase();
    const all = listings();
    const items = all
      .filter((l) => !q.role || l.jobRoles.includes(q.role))
      .filter((l) => !q.availability || l.availability === q.availability)
      .filter((l) => !q.providerId || l.providerId === q.providerId)
      .filter((l) => !text || [l.name, l.headline, l.city, ...l.skills, ...l.languages].some((v) => v.toLowerCase().includes(text)))
      .sort((a, b) => b.listedD - a.listedD)
      .map((l) => listingDto(w, l));
    const providers = [...new Set(all.map((l) => l.providerId))].map((id) => providerDto(w, id));
    return { items, providers, total: all.length };
  },

  async hiringListing(session, householdId, listingId) {
    await delay();
    const w = hiringWho(session, householdId);
    const l = listings().find((x) => x.id === listingId);
    if (!l) throw notFound();
    return listingDto(w, l);
  },

  async hiringApplications(session, householdId) {
    await delay();
    const w = hiringWho(session, householdId);
    const rank = { open: 0, hired: 1, closed: 2 } as const;
    return [...hiringDb().apps.values()]
      .filter((a) => a.householdId === w.h.id)
      .map((a) => summary(w, a))
      .sort((a, b) => rank[a.status] - rank[b.status] || b.requestedOn.localeCompare(a.requestedOn));
  },

  async hiringApplication(session, householdId, applicationId) {
    await delay();
    const w = hiringWho(session, householdId);
    return toApp(w, appOf(w, applicationId));
  },

  async requestContact(session, householdId, listingId, input, key) {
    await delay();
    const w = hiringWho(session, householdId);
    const l = listings().find((x) => x.id === listingId);
    if (!l) throw notFound();
    const message = input.message?.trim() ?? "";
    if (message.length < 10 || message.length > 1000) throw bad("message", "Say what the work is, in 10 to 1,000 characters.");
    return once(`contact:${w.h.id}:${key}`, () => {
      if ([...hiringDb().apps.values()].some((a) => a.householdId === w.h.id && a.listingId === l.id && a.status === "open")) throw conflict("already_open", `You're already in touch with ${l.name}. Open their hiring record instead.`);
      const a: StoredApplication = {
        id: nextId("app"),
        householdId: w.h.id,
        listingId: l.id,
        stage: "consent",
        status: "open",
        requestedOn: w.today,
        requestedBy: w.person.name,
        message,
        consent: { status: "pending" },
        checks: [],
        notes: [],
        history: [],
        version: 0,
      };
      hiringDb().apps.set(a.id, a);
      log(w, a, "Contact request sent", `Through ${providerOf(l.providerId)!.name}`);
      return toApp(w, a);
    });
  },

  async recordConsent(session, householdId, applicationId, decision, version) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    at(w, a, "consent", version);
    if (decision !== "granted" && decision !== "declined") throw bad("decision", "Choose what the candidate said.");
    a.consent = { status: decision, on: w.today };
    if (decision === "granted") {
      a.stage = "interview";
      log(w, a, "Candidate agreed to share details", "Contact details and references are now visible to your household");
    } else {
      a.status = "closed";
      a.closeReason = "candidate_declined";
      log(w, a, "Candidate declined", "Nothing about them is kept beyond this record");
    }
    return toApp(w, a);
  },

  async scheduleInterview(session, householdId, applicationId, input, version) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    at(w, a, "interview", version);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date < w.today) throw bad("date", "Choose today or a later date.");
    if (!/^\d{2}:\d{2}$/.test(input.time)) throw bad("time", "Choose a time.");
    if (!["in_person", "video", "phone"].includes(input.mode)) throw bad("mode", "Choose how you'll meet.");
    const again = Boolean(a.interview);
    a.interview = { date: input.date, time: input.time, mode: input.mode, location: input.location?.trim() || undefined };
    log(w, a, again ? "Interview moved" : "Interview scheduled", `${input.date} at ${input.time}`);
    return toApp(w, a);
  },

  async recordInterview(session, householdId, applicationId, input, version) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    at(w, a, "interview", version);
    if (!a.interview) throw conflict("no_interview", "Schedule the interview first.");
    if (a.interview.date > w.today) throw conflict("not_yet", "Record the result after the interview has happened.");
    if ((input.notes?.length ?? 0) > 1000) throw bad("notes", "Keep notes under 1,000 characters.");
    a.interview = { ...a.interview, outcome: input.outcome, notes: input.notes?.trim() || undefined };
    if (input.outcome === "passed") {
      const l = seedListings.find((x) => x.id === a.listingId)!;
      if (!a.checks.length)
        a.checks = [
          ...l.references.map((r): HiringCheck => ({ id: nextId("chk"), kind: "reference", label: `${r.name} (${r.relation.toLowerCase()})`, status: "pending" })),
          ...l.qualifications.map((q): HiringCheck => ({ id: nextId("chk"), kind: "qualification", label: q, status: "pending" })),
        ];
      a.stage = a.checks.length ? "checks" : "offer";
      log(w, a, "Interview passed", a.checks.length ? `${a.checks.length} checks to do` : "No references or qualifications to check");
    } else {
      a.status = "closed";
      a.closeReason = "not_selected";
      log(w, a, "Not selected after interview");
    }
    return toApp(w, a);
  },

  async recordCheck(session, householdId, applicationId, checkId, input, version) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    at(w, a, "checks", version);
    const c = a.checks.find((x) => x.id === checkId);
    if (!c) throw notFound();
    const detail = input.detail?.trim() ?? "";
    if (detail.length < 3 || detail.length > 500) throw bad("detail", "Say what you checked, in 3 to 500 characters.");
    if (input.status !== "verified" && input.status !== "failed") throw bad("status", "Choose a result.");
    Object.assign(c, { status: input.status, detail, checkedOn: w.today, checkedBy: w.person.name });
    log(w, a, input.status === "verified" ? "Check verified" : "Check failed", c.label);
    if (a.checks.every((x) => x.status === "verified")) {
      a.stage = "offer";
      a.history[0]!.detail = `${c.label}. All checks done`;
    }
    return toApp(w, a);
  },

  async sendOffer(session, householdId, applicationId, input, version) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    if (a.stage === "checks" && a.status === "open") throw conflict("checks_incomplete", "Finish every reference and qualification check before making an offer.");
    at(w, a, "offer", version);
    if (a.offer?.status === "sent") throw conflict("offer_sent", "The offer is already with the candidate. Record their answer.");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) || input.startDate < w.today) errors.push({ field: "startDate", code: "range", message: "Choose today or a later start date." });
    if (!Number.isInteger(input.payMinor) || input.payMinor <= 0 || input.payMinor > 100_000_000) errors.push({ field: "payMinor", code: "range", message: "Enter the pay you're offering." });
    const props = propertyList(w);
    if (!input.propertyIds.length || input.propertyIds.some((id) => !props.some((p) => p.id === id))) errors.push({ field: "propertyIds", code: "invalid", message: "Choose at least one of your properties." });
    if (errors.length) throw validation(errors);
    a.offer = { jobRole: input.jobRole, employmentType: input.employmentType, startDate: input.startDate, pay: { amountMinor: input.payMinor, currency: w.h.currency }, payPer: input.payPer, propertyIds: input.propertyIds, status: "sent", sentOn: w.today };
    log(w, a, "Offer sent", `Starting ${input.startDate}`);
    return toApp(w, a);
  },

  async recordOfferAnswer(session, householdId, applicationId, decision, version) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    at(w, a, "offer", version);
    if (a.offer?.status !== "sent") throw conflict("no_offer", "Send an offer first.");
    a.offer = { ...a.offer, status: decision, answeredOn: w.today };
    if (decision === "accepted") {
      a.stage = "assignment";
      log(w, a, "Offer accepted", "Assign them to your household to finish");
    } else {
      a.status = "closed";
      a.closeReason = "offer_declined";
      log(w, a, "Offer declined");
    }
    return toApp(w, a);
  },

  async assignCandidate(session, householdId, applicationId, version, key) {
    await delay();
    const w = hiringWho(session, householdId);
    return once(`assign:${w.h.id}:${key}`, () => {
      const a = appOf(w, applicationId);
      at(w, a, "assignment", version);
      checkStaffLimit(w);
      const l = seedListings.find((x) => x.id === a.listingId)!;
      const o = a.offer!;
      const s = createStaffRecord(w, {
        name: l.name,
        jobRole: o.jobRole,
        employmentType: o.employmentType,
        email: l.contact.email,
        phone: l.contact.phone,
        propertyIds: o.propertyIds,
        startDate: o.startDate,
        action: "Hired through HomeConnect",
        detail: `Offer accepted on ${o.answeredOn}; login invitation sent`,
      });
      a.status = "hired";
      a.assignedStaffId = s.id;
      log(w, a, "Assigned to the household", "Now household staff; they get a login invitation");
      return { application: toApp(w, a), staffId: s.id };
    });
  },

  async addHiringNote(session, householdId, applicationId, body, key) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    const text = body?.trim() ?? "";
    if (!text || text.length > 1000) throw bad("body", "Write a note (up to 1,000 characters).");
    return once(`note:${w.h.id}:${key}`, () => {
      a.notes.unshift({ id: nextId("hnote"), by: w.person.name, body: text, at: new Date().toISOString() });
      a.version++;
      return toApp(w, a);
    });
  },

  async closeApplication(session, householdId, applicationId, version) {
    await delay();
    const w = hiringWho(session, householdId);
    const a = appOf(w, applicationId);
    checkVersion(a.version, version);
    if (a.status !== "open") throw conflict("closed", "This hiring record is already closed.");
    if (!w.perms.includes("staff.manage")) throw forbidden("Your family role doesn't include managing staff.");
    a.status = "closed";
    a.closeReason = "withdrawn";
    log(w, a, "Hiring stopped", "The candidate's provider is told you're no longer hiring");
    return toApp(w, a);
  },
};
