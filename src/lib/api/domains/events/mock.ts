import "server-only";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { localDateInZone } from "@/lib/format/date";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import type { EventsApi } from "./contract";
import {
  buildEventsSeed,
  campAllocation,
  eventCommittees,
  facilitiesSeed,
  hash,
  spendingLimits,
  tokenFor,
  type StoredAttendee,
  type StoredEvent,
  type StoredRegistration,
  type StoredRound,
} from "@/demo-data/events";
import type {
  ApprovalView,
  EventDetail,
  EventInput,
  EventStatus,
  EventSummary,
  Participant,
  PublishedEventRef,
  Registration,
  RegistrationRow,
  Stage,
  StageKey,
  Ticket,
  VenueConflict,
} from "./types";

/** Rebuilt by Reset demo data. */
export const eventsDb = defineDomainStore("events", () => ({
  ...buildEventsSeed(Date.now()),
  seq: 1,
  idempotency: new Map<string, unknown>(),
}));
const db = () => eventsDb();
const nextId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;
const nowIso = () => new Date().toISOString();

const REVIEW: EventStatus[] = ["committee_review", "parallel_review"];
const stageLabel: Record<StageKey, string> = { committee: "Committee", finance: "Finance", facility: "Facility" };

// ---------------------------------------------------------------------------------------------------------------
// Caller

function viewerIn(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  const m = person.memberships.find((x) => x.campId === campId);
  const roles = new Set(access.roles.map((r) => r.role));
  const committees = eventCommittees.filter((c) => c.campId === campId);
  return {
    person,
    camp,
    householdId: roles.has("resident") ? m?.householdId : undefined,
    isResident: roles.has("resident") && access.flags.isVerifiedAdult,
    isAdmin: roles.has("camp_admin"),
    isFinance: roles.has("finance_officer"),
    coordArea: roles.has("coordinator") ? m?.coordinatorArea : undefined,
    chairOf: new Set(committees.filter((c) => c.chairId === person.id).map((c) => c.id)),
    memberOf: new Set(committees.filter((c) => c.memberIds.includes(person.id)).map((c) => c.id)),
    facilityApprover: facilitiesSeed.some((f) => f.campId === campId && f.approverIds.includes(person.id)),
  };
}
type Viewer = ReturnType<typeof viewerIn>;

const committee = (id?: string) => eventCommittees.find((c) => c.id === id);
const facility = (id?: string) => facilitiesSeed.find((f) => f.id === id);
const personName = (id: string) =>
  store().people.find((p) => p.id === id)?.name ?? db().registrations.find((r) => r.registrantId === id)?.registrantName ?? "Resident";
const ref = (id: string) => ({ id, name: personName(id) });

/** COO in scope: the social coordinator covers camp-hosted and Social committee events; children covers Children's. */
function coordInScope(v: Viewer, e: StoredEvent) {
  const ids = [e.hostedBy.id, ...e.coHostCommitteeIds];
  if (v.coordArea === "social") return e.hostedBy.type === "camp" || ids.includes("cmt_social");
  if (v.coordArea === "children") return ids.includes("cmt_children");
  return false;
}
const coordCanPublish = (v: Viewer, e: StoredEvent) => v.coordArea === "social" && coordInScope(v, e);
const hostChair = (v: Viewer, e: StoredEvent) => Boolean(e.hostedBy.id && v.chairOf.has(e.hostedBy.id));
const canManage = (v: Viewer, e: StoredEvent) => e.ownerId === v.person.id || hostChair(v, e) || v.isAdmin || coordInScope(v, e);
const isFacilityReviewer = (v: Viewer, e: StoredEvent) =>
  v.isAdmin || Boolean(e.venue.facilityId && facility(e.venue.facilityId)?.approverIds.includes(v.person.id));
const isCoHostChair = (v: Viewer, e: StoredEvent) => e.coHostCommitteeIds.some((id) => v.chairOf.has(id));
const canViewApproval = (v: Viewer, e: StoredEvent) =>
  canManage(v, e) || isCoHostChair(v, e) || v.isFinance || isFacilityReviewer(v, e);
const canCheckIn = (v: Viewer, e: StoredEvent) => e.staffIds.includes(v.person.id) || hostChair(v, e) || v.isAdmin || coordInScope(v, e);
const currentRound = (e: StoredEvent): StoredRound | undefined => e.rounds.at(-1);

function requiredCommittee(e: StoredEvent) {
  if (e.hostedBy.type !== "committee") return [];
  return [e.hostedBy.id!, ...e.coHostCommitteeIds]
    .map((id) => committee(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c?.chairId))
    .map((c) => ({ committeeId: c.id, committeeName: c.name, chair: ref(c.chairId!) }));
}

function reviewableStages(v: Viewer, e: StoredEvent): StageKey[] {
  if (!REVIEW.includes(e.status)) return [];
  const round = currentRound(e);
  if (!round) return [];
  const out: StageKey[] = [];
  for (const s of round.stages) {
    if (s.state !== "in_review") continue;
    if (s.key === "committee") {
      const pending = requiredCommittee(e).filter((r) => !s.decisions.some((d) => d.committeeId === r.committeeId));
      if (pending.some((r) => r.chair.id === v.person.id)) out.push("committee");
    }
    if (s.key === "finance" && v.isFinance) out.push("finance");
    if (s.key === "facility" && isFacilityReviewer(v, e)) out.push("facility");
  }
  return out;
}

function inAudience(v: Viewer, e: StoredEvent) {
  if (e.audience === "residents") return v.isResident || canManage(v, e);
  if (e.audience === "committee") {
    const ids = [e.hostedBy.id, ...e.coHostCommitteeIds].filter(Boolean) as string[];
    return ids.some((id) => v.memberOf.has(id) || v.chairOf.has(id)) || canManage(v, e);
  }
  return true;
}

/** Residents see published events and their aftermath; planning statuses only reach managers and reviewers. */
function visible(v: Viewer, e: StoredEvent) {
  if (e.campId !== v.camp.id) return false;
  if (canViewApproval(v, e)) return true;
  if (!["published", "completed", "financial_closeout", "archived", "cancelled"].includes(e.status)) return false;
  if (e.status === "cancelled" && !e.rounds.length) return false;
  return inAudience(v, e);
}

function findEvent(v: Viewer, eventId: string) {
  const e = db().events.find((x) => x.id === eventId && x.campId === v.camp.id);
  if (!e) throw notFound();
  if (!visible(v, e)) throw forbidden("You can't open this event. It may be for a different group, or it may have been removed.");
  return e;
}

const checkVersion = (e: { version: number }, version: number) => {
  if (e.version !== version)
    throw problem(412, "version_mismatch", "Changed elsewhere", "This event changed a moment ago. Check the latest status.", { current: { version: e.version } });
};

// ---------------------------------------------------------------------------------------------------------------
// Projections

const people = (r: StoredRegistration) => r.attendees.length;
const confirmedPeople = (e: StoredEvent) =>
  db().registrations.filter((r) => r.eventId === e.id && r.status === "confirmed").reduce((n, r) => n + people(r), 0);
const placesLeft = (e: StoredEvent) => (e.registrationRequired && e.capacity ? Math.max(0, e.capacity - confirmedPeople(e)) : undefined);
const closesAt = (e: StoredEvent) => e.registrationClosesAt ?? e.startsAt;
const registrationOpen = (e: StoredEvent) => e.status === "published" && e.registrationRequired && Date.now() < new Date(closesAt(e)).getTime();
const party = (r: { attendees: { kind: "adult" | "child" }[] }) => ({
  adults: r.attendees.filter((a) => a.kind === "adult").length,
  children: r.attendees.filter((a) => a.kind === "child").length,
});

function waitlistPosition(r: StoredRegistration) {
  if (r.status !== "waitlisted") return undefined;
  const list = db()
    .registrations.filter((x) => x.eventId === r.eventId && x.status === "waitlisted")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return list.findIndex((x) => x.id === r.id) + 1;
}

const householdReg = (eventId: string, householdId?: string) =>
  householdId ? db().registrations.find((r) => r.eventId === eventId && r.householdId === householdId && r.status !== "cancelled") : undefined;

function hostName(e: StoredEvent, campName: string) {
  return e.hostedBy.type === "camp" ? campName : (committee(e.hostedBy.id)?.name ?? "Committee");
}
const venueName = (e: StoredEvent) => (e.venue.type === "facility" ? (facility(e.venue.facilityId)?.name ?? "Camp facility") : (e.venue.location ?? ""));

function toSummary(v: Viewer, e: StoredEvent): EventSummary {
  const mine = householdReg(e.id, v.householdId);
  return {
    id: e.id,
    title: e.title,
    status: e.status,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    venue: { type: e.venue.type, facilityId: e.venue.facilityId, name: venueName(e) },
    hostedBy: { type: e.hostedBy.type, id: e.hostedBy.id, name: hostName(e, v.camp.name) },
    official: true,
    capacity: e.registrationRequired ? e.capacity : undefined,
    placesLeft: placesLeft(e),
    registrationOpen: registrationOpen(e),
    viewerRegistration: mine ? { id: mine.id, status: mine.status, waitlistPosition: waitlistPosition(mine) } : undefined,
  };
}

function stagesWithNames(stages: Stage[], e: StoredEvent): Stage[] {
  return stages.map((s) => ({
    ...s,
    ...(s.key === "committee" && s.state !== "skipped" ? { required: requiredCommittee(e) } : {}),
    decisions: s.decisions.map((d) => ({
      ...d,
      reviewer: ref(d.reviewer.id),
      committeeName: d.committeeId ? committee(d.committeeId)?.name : undefined,
    })),
  }));
}

function plannedStages(e: StoredEvent): Stage[] {
  return computeStages(e).map((s) => ({ ...s, state: s.state === "skipped" ? "skipped" : "not_started" }));
}

function toDetail(v: Viewer, e: StoredEvent): EventDetail {
  const round = currentRound(e);
  const manage = canManage(v, e);
  const mine = householdReg(e.id, v.householdId);
  let latestReturn: EventDetail["latestReturn"];
  for (const r of e.rounds)
    for (const s of r.stages)
      for (const d of s.decisions)
        if (d.decision === "return" && d.comment && (!latestReturn || d.decidedAt > latestReturn.decidedAt))
          latestReturn = { stage: s.key, reviewer: ref(d.reviewer.id), comment: d.comment, decidedAt: d.decidedAt };
  const b = e.budget;
  const showBudget = canViewApproval(v, e);
  const host = e.hostedBy.type === "committee" ? committee(e.hostedBy.id) : undefined;
  return {
    ...toSummary(v, e),
    description: e.description,
    audience: e.audience,
    coHostCommitteeIds: e.coHostCommitteeIds,
    registrationRequired: e.registrationRequired,
    waitlistEnabled: e.waitlistEnabled,
    registrationClosesAt: e.registrationClosesAt,
    consentRequired: e.consentRequired,
    consentText: e.consentText,
    consentVersion: e.consentRequired ? e.consentVersion : undefined,
    budget:
      b && showBudget
        ? {
            requested: { amountMinor: b.requestedMinor, currency: v.camp.currency },
            purpose: b.purpose,
            reserved: b.reservedMinor !== undefined ? { amountMinor: b.reservedMinor, currency: v.camp.currency } : undefined,
            allocation: host?.allocation ?? campAllocation,
            state: b.state,
            reservedAt: b.reservedAt,
            releasedAt: b.releasedAt,
          }
        : undefined,
    volunteerRoles: e.volunteerRoles.map((r) => ({
      id: r.id,
      name: r.name,
      places: r.places,
      filled: r.signupIds.length,
      viewerSignedUp: r.signupIds.includes(v.person.id),
    })),
    stages: round ? stagesWithNames(round.stages, e) : plannedStages(e),
    round: e.rounds.length || 1,
    ownerId: e.ownerId,
    submittedEver: e.rounds.length > 0,
    latestReturn: e.status === "in_revision" ? latestReturn : undefined,
    cancelReason: e.cancelReason,
    closeout: e.closeout,
    registeredHouseholds: manage ? db().registrations.filter((r) => r.eventId === e.id && r.status !== "cancelled").length : undefined,
    viewer: {
      isOwner: e.ownerId === v.person.id,
      canEdit: manage && (e.status === "draft" || e.status === "in_revision"),
      canManage: manage,
      canViewApproval: canViewApproval(v, e),
      reviewableStages: reviewableStages(v, e),
      canPublish: e.ownerId === v.person.id || coordCanPublish(v, e),
      canCheckIn: canCheckIn(v, e),
      canSeeBudget: showBudget,
      registrationId: mine?.id,
      submittedCurrentRound: round?.submittedBy === v.person.id,
      isResident: v.isResident,
    },
    version: e.version,
  };
}

function toRegistration(r: StoredRegistration): Registration {
  return {
    id: r.id,
    eventId: r.eventId,
    householdId: r.householdId,
    houseNumber: r.houseNumber,
    status: r.status,
    waitlistPosition: waitlistPosition(r),
    attendees: r.attendees.map((a) => ({ attendeeId: a.attendeeId, personId: a.personId, kind: a.kind })),
    party: party(r),
    consentAcceptedAt: r.consentAcceptedAt,
    version: r.version,
  };
}

function consentState(e: StoredEvent, r: StoredRegistration): RegistrationRow["consent"] {
  if (!e.consentRequired) return "not_required";
  return r.consentVersion === e.consentVersion ? "given" : "missing";
}

function toRow(e: StoredEvent, r: StoredRegistration): RegistrationRow {
  return {
    id: r.id,
    householdId: r.householdId,
    houseNumber: r.houseNumber,
    registrant: { id: r.registrantId, name: r.registrantName },
    party: party(r),
    status: r.status,
    waitlistPosition: waitlistPosition(r),
    consent: consentState(e, r),
    checkedIn: { count: r.checkIns.length, total: r.attendees.length },
    createdAt: r.createdAt,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Stages, holds and budget

function computeStages(e: StoredEvent): Stage[] {
  const req = requiredCommittee(e);
  const committeeStage: Stage =
    e.hostedBy.type === "camp"
      ? { key: "committee", state: "skipped", skipReason: "Camp-hosted event with no committee.", decisions: [] }
      : req.length
        ? { key: "committee", state: "not_started", decisions: [] }
        : { key: "committee", state: "skipped", skipReason: "The hosting committee has no chair yet.", decisions: [] };
  const finance: Stage =
    e.budget && e.budget.requestedMinor > 0
      ? { key: "finance", state: "not_started", decisions: [] }
      : { key: "finance", state: "skipped", skipReason: "No budget requested.", decisions: [] };
  const fac: Stage =
    e.venue.type === "facility"
      ? { key: "facility", state: "not_started", decisions: [] }
      : { key: "facility", state: "skipped", skipReason: "No camp facility is booked.", decisions: [] };
  return [committeeStage, finance, fac];
}

function holdState(e: StoredEvent): "tentative" | "booked" | "released" | null {
  if (e.venue.type !== "facility" || !e.venue.facilityId) return null;
  if (REVIEW.includes(e.status)) return "tentative";
  if (["approved", "published"].includes(e.status)) return "booked";
  if (["completed", "financial_closeout", "archived"].includes(e.status)) return "booked";
  if (e.rounds.length) return "released";
  return null;
}

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart < bEnd && bStart < aEnd;

function conflictsFor(campId: string, facilityId: string, startsAt: string, endsAt: string, excludeEventId?: string): VenueConflict[] {
  const out: VenueConflict[] = [];
  for (const b of db().bookings)
    if (b.campId === campId && b.facilityId === facilityId && overlaps(startsAt, endsAt, b.startsAt, b.endsAt))
      out.push({ kind: b.kind, label: b.label, startsAt: b.startsAt, endsAt: b.endsAt, confirmed: true });
  for (const e of db().events) {
    if (e.id === excludeEventId || e.campId !== campId || e.venue.facilityId !== facilityId) continue;
    const hold = holdState(e);
    if ((hold === "tentative" || hold === "booked") && ["committee_review", "parallel_review", "approved", "published"].includes(e.status))
      if (overlaps(startsAt, endsAt, e.startsAt, e.endsAt))
        out.push({ kind: "event", label: e.title, startsAt: e.startsAt, endsAt: e.endsAt, confirmed: hold === "booked" });
  }
  return out;
}

const history = (e: StoredEvent, actorId: string, action: string, reason?: string) =>
  e.history.push({ id: nextId("h"), at: nowIso(), actorId, action, ...(reason ? { reason } : {}) });

function reserveBudget(e: StoredEvent, actorId: string) {
  if (e.budget && e.budget.requestedMinor > 0) {
    e.budget.reservedMinor = e.budget.requestedMinor;
    e.budget.state = "reserved";
    e.budget.reservedAt = nowIso();
    e.budget.releasedAt = undefined;
    history(e, actorId, "Budget reserved");
  }
}
function releaseBudget(e: StoredEvent, actorId: string) {
  if (e.budget && e.budget.state === "reserved") {
    e.budget.state = "released";
    e.budget.releasedAt = nowIso();
    history(e, actorId, "Budget reservation released");
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Input validation (field names match the builder form)

type FieldErr = { field: string; code: string; message: string };

function applyInput(e: StoredEvent, input: Partial<EventInput>) {
  if (input.title !== undefined) e.title = input.title.trim();
  if (input.description !== undefined) e.description = input.description;
  if (input.hostedBy) e.hostedBy = input.hostedBy.type === "camp" ? { type: "camp" } : { type: "committee", id: input.hostedBy.id };
  if (input.coHostCommitteeIds) e.coHostCommitteeIds = input.coHostCommitteeIds;
  if (input.audience) e.audience = input.audience;
  if (input.startsAt !== undefined) e.startsAt = input.startsAt;
  if (input.endsAt !== undefined) e.endsAt = input.endsAt;
  if (input.venue)
    e.venue =
      input.venue.type === "facility" ? { type: "facility", facilityId: input.venue.facilityId } : { type: "other", location: input.venue.location };
  if (input.registrationRequired !== undefined) e.registrationRequired = input.registrationRequired;
  if (input.capacity !== undefined) e.capacity = input.capacity;
  if (input.waitlistEnabled !== undefined) e.waitlistEnabled = input.waitlistEnabled;
  if (input.registrationClosesAt !== undefined) e.registrationClosesAt = input.registrationClosesAt ?? undefined;
  if (input.consentRequired !== undefined) e.consentRequired = input.consentRequired;
  if (input.consentText !== undefined) {
    if (e.consentText && e.consentText !== input.consentText) e.consentVersion += 1;
    e.consentText = input.consentText;
  }
  if (input.budget !== undefined)
    e.budget = input.budget && input.budget.amountMinor > 0 ? { requestedMinor: input.budget.amountMinor, purpose: input.budget.purpose, state: "none" } : undefined;
  if (input.volunteerRoles)
    e.volunteerRoles = input.volunteerRoles.map((r) => {
      const prev = e.volunteerRoles.find((x) => x.id === r.id);
      return { id: prev?.id ?? nextId("vr"), name: r.name, places: r.places, signupIds: prev?.signupIds ?? [] };
    });
}

function validateDraft(input: Partial<EventInput>) {
  if (input.title !== undefined) {
    const t = input.title.trim();
    if (t.length < 3 || t.length > 120) throw validation([{ field: "title", code: "length", message: "Enter an event title of 3 to 120 characters." }]);
  }
}

function submitErrors(e: StoredEvent, tz: string): FieldErr[] {
  const errs: FieldErr[] = [];
  const add = (field: string, message: string) => errs.push({ field, code: "invalid", message });
  if (e.title.length < 3) add("title", "Enter an event title of 3 to 120 characters.");
  if (!e.description.trim()) add("description", "Add a description so residents know what to expect.");
  if (!e.startsAt) add("startDate", "Pick a start date from today onwards.");
  else if (localDateInZone(e.startsAt, tz) < localDateInZone(new Date(), tz)) add("startDate", "Pick a start date from today onwards.");
  if (!e.endsAt || (e.startsAt && e.endsAt <= e.startsAt)) add("endTime", "End time must be after the start time.");
  if (e.venue.type === "facility" && !e.venue.facilityId) add("facilityId", "Choose a facility.");
  if (e.venue.type === "other" && (!e.venue.location || e.venue.location.trim().length < 2)) add("location", "Enter where the event takes place.");
  if (e.registrationRequired && (!e.capacity || e.capacity < 1 || e.capacity > 10000)) add("capacity", "Enter a capacity between 1 and 10,000 people.");
  if (e.registrationClosesAt && e.startsAt && e.registrationClosesAt >= e.startsAt) add("closesDate", "Registration must close before the event starts.");
  if (e.consentRequired && (!e.consentText || e.consentText.length < 20 || e.consentText.length > 2000))
    add("consentText", "Write the consent statement registrants will accept (20 to 2,000 characters).");
  if (e.budget && e.budget.requestedMinor > 0 && !e.budget.purpose.trim()) add("budgetPurpose", "Say what the budget pays for.");
  return errs;
}

function hostAllowed(v: Viewer, host?: { type: "committee" | "camp"; id?: string }) {
  if (!host) return true;
  if (host.type === "camp") return v.isAdmin || v.coordArea === "social";
  return Boolean(
    host.id &&
      (v.memberOf.has(host.id) ||
        v.chairOf.has(host.id) ||
        v.isAdmin ||
        (v.coordArea === "social" && host.id === "cmt_social") ||
        (v.coordArea === "children" && host.id === "cmt_children")),
  );
}

function hostOptions(v: Viewer) {
  const limit = spendingLimits[v.person.id];
  const money = limit !== undefined ? { amountMinor: limit, currency: v.camp.currency } : undefined;
  const opts = [];
  if (hostAllowed(v, { type: "camp" }))
    opts.push({
      type: "camp" as const,
      name: v.camp.name,
      canPublish: v.coordArea === "social",
      spendingLimit: v.coordArea === "social" ? money : undefined,
      linkedCommitteeIds: [],
    });
  for (const c of eventCommittees.filter((x) => x.campId === v.camp.id))
    if (hostAllowed(v, { type: "committee", id: c.id }))
      opts.push({
        type: "committee" as const,
        id: c.id,
        name: c.name,
        canPublish: v.coordArea === "social" && c.id === "cmt_social",
        spendingLimit: v.coordArea === "social" && c.id === "cmt_social" ? money : undefined,
        linkedCommitteeIds: c.linkedCommitteeIds,
      });
  return opts;
}

function startRound(e: StoredEvent, actorId: string) {
  const stages = computeStages(e);
  const committeeActive = stages[0]!.state !== "skipped";
  if (committeeActive) stages[0]!.state = "in_review";
  else for (const s of stages.slice(1)) if (s.state !== "skipped") s.state = "in_review";
  e.rounds.push({ round: e.rounds.length + 1, submittedAt: nowIso(), submittedBy: actorId, stages });
  if (committeeActive) e.status = "committee_review";
  else if (stages.slice(1).some((s) => s.state === "in_review")) e.status = "parallel_review";
  else {
    e.status = "approved";
    reserveBudget(e, actorId);
  }
}

function assertNoConflict(e: StoredEvent) {
  if (e.venue.type !== "facility" || !e.venue.facilityId) return;
  const confirmed = conflictsFor(e.campId, e.venue.facilityId, e.startsAt, e.endsAt, e.id).filter((c) => c.confirmed);
  if (confirmed.length)
    throw conflict("slot_taken", `${facility(e.venue.facilityId)?.name} is already booked for ${confirmed[0]!.label} at that time.`);
}

// ---------------------------------------------------------------------------------------------------------------
// Registrations

function householdOf(v: Viewer) {
  return store().households.find((h) => h.id === v.householdId);
}

function attendeesFrom(v: Viewer, personIds: string[]): StoredAttendee[] {
  const hh = householdOf(v);
  if (!hh) throw forbidden("Only residents with a household can register.");
  if (!personIds.length) throw validation([{ field: "attendees", code: "required", message: "Choose at least one person." }]);
  return personIds.map((pid, i) => {
    if (hh.adultIds.includes(pid)) return { attendeeId: `${pid}_${i}`, personId: pid, kind: "adult", name: personName(pid), hidden: false };
    const c = hh.children.find((x) => x.id === pid);
    if (c) return { attendeeId: `${pid}_${i}`, personId: pid, kind: "child", name: `${c.firstName} ${c.lastName}`, age: c.age, hidden: !c.visibleToNeighbours };
    throw problem(403, "not_in_household", "Not allowed", "You can only register people in your own household.");
  });
}

function promoteWaitlist(e: StoredEvent) {
  for (;;) {
    const left = placesLeft(e) ?? Infinity;
    const next = db()
      .registrations.filter((r) => r.eventId === e.id && r.status === "waitlisted")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .find((r) => people(r) <= left);
    if (!next) return;
    next.status = "confirmed";
    next.version += 1;
    history(e, "system", `Promoted House ${next.houseNumber} from the waitlist`);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// QR: a deterministic module pattern of the token (the real backend renders a scannable QR; D-025).

function qrSvg(token: string): string {
  const n = 25;
  const cells: string[] = [];
  const finder = (x: number, y: number) => {
    const inF = (ox: number, oy: number) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
    for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]] as const)
      if (inF(ox, oy)) {
        const dx = x - ox;
        const dy = y - oy;
        return dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) ? 1 : 0;
      }
    return -1;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const f = finder(x, y);
      const on = f === -1 ? hash(`${token}:${x}:${y}`) % 2 === 0 : f === 1;
      if (on) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><g fill="#000">${cells.join("")}</g></svg>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Cross-domain reads (calendar, home, wall): published events only.

export function publishedEvents(campId: string): PublishedEventRef[] {
  const camp = store().camps.find((c) => c.id === campId);
  return db()
    .events.filter((e) => e.campId === campId && e.status === "published" && e.audience !== "committee")
    .map((e) => ({
      id: e.id,
      campId: e.campId,
      committeeId: e.hostedBy.id ?? "",
      committeeName: hostName(e, camp?.name ?? "Camp"),
      title: e.title,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      venue: venueName(e),
      capacity: e.capacity ?? 0,
      going: confirmedPeople(e),
      official: true,
      householdIds: db()
        .registrations.filter((r) => r.eventId === e.id && r.status === "confirmed")
        .map((r) => r.householdId),
    }));
}

export const publishedEvent = (campId: string, eventId: string) => publishedEvents(campId).find((e) => e.id === eventId) ?? null;

// ---------------------------------------------------------------------------------------------------------------

export const eventsMock: EventsApi = {
  async events(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const tz = v.camp.timeZone;
    const now = nowIso();
    const scope = query.scope ?? "upcoming";
    let list = db().events.filter((e) => visible(v, e));
    if (scope === "upcoming") list = list.filter((e) => e.status === "published" && e.endsAt >= now);
    if (scope === "mine")
      list = list.filter(
        (e) =>
          e.status !== "archived" &&
          e.endsAt >= new Date(Date.now() - 86_400_000).toISOString() &&
          (Boolean(householdReg(e.id, v.householdId)) || e.volunteerRoles.some((r) => r.signupIds.includes(v.person.id))),
      );
    if (scope === "managing") list = list.filter((e) => canViewApproval(v, e));
    if (query.from) list = list.filter((e) => localDateInZone(e.startsAt, tz) >= query.from!);
    if (query.to) list = list.filter((e) => localDateInZone(e.startsAt, tz) <= query.to!);
    if (query.committeeId) list = list.filter((e) => e.hostedBy.id === query.committeeId || e.coHostCommitteeIds.includes(query.committeeId!));
    if (query.status && scope === "managing") list = list.filter((e) => e.status === query.status);
    if (query.q) {
      const q = query.q.toLowerCase();
      list = list.filter((e) => e.title.toLowerCase().includes(q) || venueName(e).toLowerCase().includes(q));
    }
    if (query.registrationOpen) list = list.filter(registrationOpen);
    list.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const limit = Math.min(query.limit ?? 20, 100);
    const offset = Number(query.cursor ?? 0) || 0;
    const page = list.slice(offset, offset + limit);
    const canCreate = hostOptions(v).length > 0;
    const reviewer = v.isFinance || v.facilityApprover || v.chairOf.size > 0 || v.isAdmin;
    return {
      items: page.map((e) => toSummary(v, e)),
      nextCursor: offset + limit < list.length ? String(offset + limit) : null,
      viewer: { canCreate, showManaging: canCreate || reviewer },
      committees: eventCommittees.filter((c) => c.campId === campId).map((c) => ({ id: c.id, name: c.name })),
    };
  },

  async eventHostOptions(session, campId) {
    await delay();
    return hostOptions(viewerIn(session, campId));
  },

  async eventFacilities(session, campId) {
    await delay();
    const v = viewerIn(session, campId);
    if (!(featuresForPlan(v.camp.plan) as string[]).includes("facilities")) throw problem(423, "plan_locked", "Not on your plan", "Facilities are part of the Plus plan.");
    return facilitiesSeed.filter((f) => f.campId === campId).map((f) => ({ id: f.id, name: f.name, capacity: f.capacity }));
  },

  async createEvent(session, campId, input) {
    await delay();
    const v = viewerIn(session, campId);
    const opts = hostOptions(v);
    if (!opts.length) throw forbidden("You can't create events. Only committee planners, coordinators and camp admins can.");
    if (input.hostedBy && !hostAllowed(v, input.hostedBy)) throw problem(403, "out_of_scope", "Not allowed", "You can't create events for that committee.");
    validateDraft(input);
    if (!input.title) throw validation([{ field: "title", code: "required", message: "Enter an event title of 3 to 120 characters." }]);
    const first = opts[0]!;
    const e: StoredEvent = {
      id: nextId("evt"),
      campId,
      title: "",
      description: "",
      status: "draft",
      startsAt: "",
      endsAt: "",
      venue: { type: "other" },
      hostedBy: first.type === "camp" ? { type: "camp" } : { type: "committee", id: first.id },
      coHostCommitteeIds: [],
      audience: "camp",
      registrationRequired: true,
      waitlistEnabled: true,
      consentRequired: false,
      consentVersion: 1,
      volunteerRoles: [],
      rounds: [],
      ownerId: v.person.id,
      staffIds: [],
      history: [],
      version: 1,
      createdAt: nowIso(),
    };
    applyInput(e, input);
    history(e, v.person.id, "Created the draft");
    db().events.push(e);
    return toDetail(v, e);
  },

  async event(session, campId, eventId) {
    await delay();
    const v = viewerIn(session, campId);
    return toDetail(v, findEvent(v, eventId));
  },

  async updateEvent(session, campId, eventId, input, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canManage(v, e)) throw forbidden("Only the event owner, committee chairs, coordinators and camp admins can edit this event.");
    if (e.status !== "draft" && e.status !== "in_revision")
      throw conflict("event_locked", "This event is now in review, so it can't be edited.");
    if (e.version !== version)
      throw problem(412, "version_mismatch", "Changed elsewhere", "Someone else changed this event.", {
        current: { version: e.version, title: e.title, description: e.description, startsAt: e.startsAt, endsAt: e.endsAt, capacity: e.capacity },
      });
    if (input.hostedBy && !hostAllowed(v, input.hostedBy)) throw problem(403, "out_of_scope", "Not allowed", "You can't create events for that committee.");
    validateDraft(input);
    applyInput(e, input);
    e.version += 1;
    history(e, v.person.id, "Saved changes");
    return toDetail(v, e);
  },

  async deleteEvent(session, campId, eventId, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!(e.ownerId === v.person.id || v.isAdmin || coordInScope(v, e))) throw forbidden("Only the owner, coordinators and camp admins can delete a draft.");
    if (e.status !== "draft" || e.rounds.length) throw conflict("event_locked", "Only a draft that was never submitted can be deleted.");
    checkVersion(e, version);
    db().events = db().events.filter((x) => x.id !== e.id);
  },

  async eventVenueCheck(session, campId, input) {
    await delay();
    const v = viewerIn(session, campId);
    if (!(featuresForPlan(v.camp.plan) as string[]).includes("facilities")) throw problem(423, "plan_locked", "Not on your plan", "Facilities are part of the Plus plan.");
    return { conflicts: conflictsFor(campId, input.facilityId, input.startsAt, input.endsAt, input.excludeEventId) };
  },

  async submitEvent(session, campId, eventId, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canManage(v, e)) throw forbidden();
    if (e.status !== "draft" && e.status !== "in_revision") throw conflict("event_locked", "This event is already in review.");
    checkVersion(e, version);
    const errs = submitErrors(e, v.camp.timeZone);
    if (errs.length) throw validation(errs);
    assertNoConflict(e);
    const re = e.status === "in_revision";
    startRound(e, v.person.id);
    e.version += 1;
    history(e, v.person.id, re ? "Resubmitted for review" : "Submitted for review");
    return toDetail(v, e);
  },

  async publishEvent(session, campId, eventId, mode, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    checkVersion(e, version);
    if (mode === "approved") {
      if (!(e.ownerId === v.person.id || coordCanPublish(v, e) || v.isAdmin)) throw forbidden("Only the owner or a coordinator with publish rights can publish.");
      if (e.status !== "approved") throw conflict("not_approved", "This event isn't approved yet, so it can't be published.");
    } else {
      if (!coordCanPublish(v, e)) throw problem(403, "out_of_scope", "Not allowed", "publishing directly needs full control of this committee");
      if (e.status !== "draft" && e.status !== "in_revision") throw conflict("event_locked", "This event is already in review.");
      const limit = spendingLimits[v.person.id] ?? 0;
      if (e.budget && e.budget.requestedMinor > limit)
        throw problem(403, "spending_limit_exceeded", "Over your limit", "the budget is over your remaining spending limit");
      const errs = submitErrors(e, v.camp.timeZone);
      if (errs.length) throw validation(errs);
      assertNoConflict(e);
      const skip = "Published directly by a coordinator with full control.";
      e.rounds.push({
        round: e.rounds.length + 1,
        submittedAt: nowIso(),
        submittedBy: v.person.id,
        stages: (["committee", "finance", "facility"] as StageKey[]).map((key) => ({ key, state: "skipped", skipReason: skip, decisions: [] })),
        outcome: "Published directly",
      });
      reserveBudget(e, v.person.id);
    }
    e.status = "published";
    e.version += 1;
    history(e, v.person.id, mode === "direct" ? "Published directly (review skipped)" : "Published the event");
    return toDetail(v, e);
  },

  async decideEventStage(session, campId, eventId, stageKey, input, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    const round = currentRound(e);
    const st = round?.stages.find((s) => s.key === stageKey);
    if (!round || !st || !REVIEW.includes(e.status) || st.state !== "in_review") {
      const last = st?.decisions.at(-1);
      throw conflict(st?.decisions.length ? "already_decided" : "stage_not_active", `${last ? personName(last.reviewer.id) : "Someone"} already decided this stage, or the event was returned.`);
    }
    checkVersion(e, version);
    if (!reviewableStages(v, e).includes(stageKey)) {
      const allowed = (stageKey === "finance" && v.isFinance) || (stageKey === "facility" && isFacilityReviewer(v, e));
      if (!allowed) throw forbidden("You can't decide this stage.");
    }
    if (round.submittedBy === v.person.id)
      throw problem(403, "self_approval_prohibited", "Not allowed", "You submitted this event, so another reviewer must decide this stage.");
    const comment = input.comment?.trim();
    if (input.decision === "return" && !comment)
      throw validation([{ field: "comment", code: "required", message: "Explain what needs to change so the owner can fix it." }]);
    if (comment && comment.length > 2000) throw validation([{ field: "comment", code: "too_long", message: "Keep the comment under 2,000 characters." }]);
    const committeeId =
      stageKey === "committee"
        ? requiredCommittee(e).find((r) => r.chair.id === v.person.id && !st.decisions.some((d) => d.committeeId === r.committeeId))?.committeeId
        : undefined;
    st.decisions.push({
      reviewer: { id: v.person.id, name: v.person.name },
      decision: input.decision,
      decidedAt: nowIso(),
      ...(comment ? { comment } : {}),
      ...(committeeId ? { committeeId } : {}),
    });
    if (input.decision === "return") {
      st.state = "returned";
      for (const other of round.stages) if (other !== st && other.state === "in_review") Object.assign(other, { state: "not_started", stoppedBy: stageKey });
      round.outcome = `Returned by ${stageLabel[stageKey]} review`;
      e.status = "in_revision";
      releaseBudget(e, v.person.id);
      history(e, v.person.id, `Returned for revision (${stageLabel[stageKey]} review)`, comment);
    } else {
      history(e, v.person.id, `Approved ${stageLabel[stageKey].toLowerCase()} review`);
      if (stageKey === "committee") {
        const done = requiredCommittee(e).every((r) => st.decisions.some((d) => d.committeeId === r.committeeId && d.decision === "approve"));
        if (done) {
          st.state = "approved";
          const parallel = round.stages.filter((s) => s.key !== "committee" && s.state !== "skipped");
          for (const s of parallel) s.state = "in_review";
          e.status = parallel.length ? "parallel_review" : "approved";
        }
      } else st.state = "approved";
      if (e.status === "parallel_review" && round.stages.filter((s) => s.key !== "committee").every((s) => s.state === "approved" || s.state === "skipped"))
        e.status = "approved";
      if (e.status === "approved") {
        round.outcome = "Approved";
        reserveBudget(e, v.person.id);
        history(e, v.person.id, "Event approved");
      }
    }
    e.version += 1;
    return toDetail(v, e);
  },

  async eventApproval(session, campId, eventId, historyCursor) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canViewApproval(v, e)) throw forbidden("Only the event owner and its reviewers can see the approval.");
    const detail = toDetail(v, e);
    const hold = holdState(e);
    const fac = facility(e.venue.facilityId);
    const all = [...e.history].sort((a, b) => b.at.localeCompare(a.at));
    const offset = Number(historyCursor ?? 0) || 0;
    const PAGE = 10;
    const view: ApprovalView = {
      status: e.status,
      rounds: e.rounds
        .map((r) => ({ round: r.round, submittedAt: r.submittedAt, submittedBy: ref(r.submittedBy), stages: stagesWithNames(r.stages, e), outcome: r.outcome }))
        .reverse(),
      budget: detail.budget,
      facilityHold: hold && fac ? { facilityId: fac.id, name: fac.name, startsAt: e.startsAt, endsAt: e.endsAt, state: hold } : undefined,
      closeout: e.closeout ? { ...e.closeout, reconcileUrl: `/c/${v.camp.slug}/finance/reports?tab=closeout&scope=event&scopeId=${e.id}` } : undefined,
      history: all.slice(0, offset + PAGE).map((h) => ({ id: h.id, occurredAt: h.at, actor: h.actorId === "system" ? { id: "system", name: "ConnectMint" } : ref(h.actorId), action: h.action, reason: h.reason })),
      historyNextCursor: offset + PAGE < all.length ? String(offset + PAGE) : null,
    };
    return view;
  },

  async eventLifecycle(session, campId, eventId, action, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    checkVersion(e, version);
    const ownerish = e.ownerId === v.person.id || hostChair(v, e) || v.isAdmin;
    const fin = v.isFinance || v.isAdmin;
    const bad = () => conflict("invalid_transition", "This step isn't available for the event's current status.");
    switch (action) {
      case "withdraw":
        if (!ownerish) throw forbidden();
        if (!REVIEW.includes(e.status)) throw conflict("not_in_review", "This event isn't in review.");
        e.status = "draft";
        currentRound(e)!.outcome = "Withdrawn";
        history(e, v.person.id, "Withdrew the submission");
        break;
      case "complete":
        if (!canManage(v, e)) throw forbidden();
        if (e.status !== "published") throw bad();
        if (new Date(e.endsAt).getTime() > Date.now()) throw conflict("not_ended", "The event hasn't ended yet.");
        e.status = "completed";
        history(e, v.person.id, "Marked the event completed");
        break;
      case "closeout/start":
        if (!fin) throw forbidden();
        if (e.status !== "completed") throw bad();
        if (!e.budget || e.budget.state !== "reserved") throw conflict("no_budget", "This event has no reserved budget.");
        e.status = "financial_closeout";
        e.closeout = { reconciled: false };
        history(e, v.person.id, "Started financial closeout");
        break;
      case "closeout/finish":
        if (!fin) throw forbidden();
        if (e.status !== "financial_closeout") throw bad();
        if (!e.closeout?.reconciled)
          throw conflict("closeout_unreconciled", "Commitments and actuals don't match yet. Reconcile them in finance reports first.");
        releaseBudget(e, v.person.id);
        e.status = "archived";
        history(e, v.person.id, "Finished closeout and archived the event");
        break;
      case "archive":
        if (!ownerish) throw forbidden();
        if (e.status !== "completed") throw bad();
        if (e.budget && e.budget.state === "reserved") throw conflict("invalid_transition", "This event has a budget, so it needs a financial closeout first.");
        e.status = "archived";
        history(e, v.person.id, "Archived the event");
        break;
    }
    e.version += 1;
    return toDetail(v, e);
  },

  async cancelEvent(session, campId, eventId, reason, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canManage(v, e)) throw forbidden();
    if (e.status !== "approved" && e.status !== "published") throw conflict("invalid_transition", "Only approved or published events can be cancelled.");
    checkVersion(e, version);
    const r = reason.trim();
    if (r.length < 10 || r.length > 500)
      throw validation([{ field: "reason", code: "length", message: "Tell registrants why the event is cancelled (10 to 500 characters)." }]);
    e.status = "cancelled";
    e.cancelReason = r;
    releaseBudget(e, v.person.id);
    e.version += 1;
    history(e, v.person.id, "Cancelled the event", r);
    return toDetail(v, e);
  },

  async myEventRegistration(session, campId, eventId) {
    await delay();
    const v = viewerIn(session, campId);
    findEvent(v, eventId);
    const hh = householdOf(v);
    const r = householdReg(eventId, v.householdId);
    return {
      registration: r ? toRegistration(r) : null,
      eligibleAttendees: {
        adults: (hh?.adultIds ?? []).map((pid) => ({ personId: pid, name: personName(pid) })),
        childIds: (hh?.children ?? []).map((c) => c.id),
      },
      householdId: hh?.id,
    };
  },

  async registerForEvent(session, campId, eventId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    const idem = `${v.person.id}:${key}`;
    const prior = db().idempotency.get(idem) as Registration | undefined;
    if (prior) return prior;
    const e = findEvent(v, eventId);
    if (!inAudience(v, e)) throw forbidden();
    if (e.status === "cancelled") throw conflict("event_cancelled", "This event was cancelled.");
    if (!registrationOpen(e)) throw conflict("registration_closed", "Registration closed while you were registering.");
    if (householdReg(e.id, v.householdId)) throw conflict("already_registered", "Your household is already registered.");
    const attendees = attendeesFrom(v, input.attendeePersonIds);
    if (e.consentRequired) {
      if (!input.consent?.accepted) throw problem(422, "consent_required", "Consent needed", "Accept the consent statement to register.", { errors: [{ field: "consent", code: "required", message: "Accept the consent statement to register." }] });
      if (input.consent.consentVersion !== e.consentVersion)
        throw problem(422, "consent_outdated", "Consent changed", "The consent statement changed. Read it again and accept it.");
    }
    const left = placesLeft(e) ?? Infinity;
    let status: "confirmed" | "waitlisted" = "confirmed";
    if (attendees.length > left) {
      if (input.joinWaitlist && e.waitlistEnabled) status = "waitlisted";
      else throw conflict("capacity_reached", `Only ${left} places are left now.`, { placesLeft: left, waitlistEnabled: e.waitlistEnabled });
    }
    const hh = householdOf(v)!;
    const id = nextId("reg");
    const r: StoredRegistration = {
      id,
      eventId: e.id,
      campId,
      householdId: hh.id,
      houseNumber: hh.houseNumber,
      registrantId: v.person.id,
      registrantName: v.person.name,
      attendees: attendees.map((a, i) => ({ ...a, attendeeId: `${id}_a${i + 1}` })),
      status,
      createdAt: nowIso(),
      ...(e.consentRequired ? { consentVersion: e.consentVersion, consentAcceptedAt: nowIso() } : {}),
      ticketToken: tokenFor(id),
      checkIns: [],
      version: 1,
    };
    db().registrations.push(r);
    const out = toRegistration(r);
    db().idempotency.set(idem, out);
    return out;
  },

  async updateEventRegistration(session, campId, eventId, registrationId, attendeePersonIds, version) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    const r = db().registrations.find((x) => x.id === registrationId && x.eventId === e.id);
    if (!r || r.householdId !== v.householdId) throw problem(403, "not_in_household", "Not allowed", "This registration belongs to another household.");
    if (!registrationOpen(e)) throw conflict("registration_closed", "Registration has closed.");
    if (r.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "Your household changed this registration a moment ago.");
    const attendees = attendeesFrom(v, attendeePersonIds);
    if (r.status === "confirmed") {
      const left = (placesLeft(e) ?? Infinity) + r.attendees.length;
      if (attendees.length > left) throw conflict("capacity_reached", `Only ${left - r.attendees.length} places are left now.`, { placesLeft: left - r.attendees.length });
    }
    r.attendees = attendees.map((a, i) => ({ ...a, attendeeId: r.attendees.find((x) => x.personId === a.personId)?.attendeeId ?? `${r.id}_n${i}${r.version}` }));
    r.version += 1;
    promoteWaitlist(e);
    return toRegistration(r);
  },

  async cancelEventRegistration(session, campId, eventId, registrationId, reason) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    const r = db().registrations.find((x) => x.id === registrationId && x.eventId === e.id);
    if (!r) throw notFound();
    const own = r.householdId === v.householdId;
    const staffCancel = hostChair(v, e) || v.isAdmin || coordInScope(v, e);
    if (!own && !staffCancel) throw forbidden();
    if (r.status === "cancelled") throw conflict("already_cancelled", "This registration was already cancelled.");
    if (own && new Date(e.startsAt).getTime() < Date.now()) throw conflict("event_started", "The event has started, so the registration can't be cancelled.");
    if (!own) {
      const t = reason?.trim() ?? "";
      if (t.length < 10 || t.length > 500) throw validation([{ field: "reason", code: "length", message: "Tell the household why (10 to 500 characters)." }]);
    }
    r.status = "cancelled";
    r.cancelledAt = nowIso();
    r.version += 1;
    history(e, v.person.id, `Cancelled the registration for House ${r.houseNumber}`, own ? undefined : reason);
    promoteWaitlist(e);
    return toRegistration(r);
  },

  async eventRegistrations(session, campId, eventId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canCheckIn(v, e)) throw forbidden("Only event staff can see registrations.");
    const all = db().registrations.filter((r) => r.eventId === e.id);
    let list = all;
    if (query.status) list = list.filter((r) => r.status === query.status);
    if (query.q) {
      const q = query.q.toLowerCase();
      list = list.filter((r) => r.registrantName.toLowerCase().includes(q) || r.houseNumber === q || r.houseNumber.startsWith(q));
    }
    if (query.checkedIn === false) list = list.filter((r) => r.checkIns.length < r.attendees.length);
    if (query.checkedIn === true) list = list.filter((r) => r.checkIns.length > 0);
    if (query.consent === "missing") list = list.filter((r) => consentState(e, r) === "missing");
    if (query.hasChildren) list = list.filter((r) => r.attendees.some((a) => a.kind === "child"));
    const sort = query.sort ?? (query.status === "waitlisted" ? "position" : "-createdAt");
    const dir = sort.startsWith("-") ? -1 : 1;
    const key = sort.replace(/^-/, "");
    list = [...list].sort((a, b) => {
      if (key === "house") return dir * a.houseNumber.localeCompare(b.houseNumber, undefined, { numeric: true });
      if (key === "registrant") return dir * a.registrantName.localeCompare(b.registrantName);
      return dir * a.createdAt.localeCompare(b.createdAt);
    });
    const limit = Math.min(query.limit ?? 20, 100);
    const pageCount = Math.max(1, Math.ceil(list.length / limit));
    const page = Math.min(Math.max(1, query.page ?? 1), pageCount);
    const confirmed = all.filter((r) => r.status === "confirmed");
    return {
      items: list.slice((page - 1) * limit, page * limit).map((r) => toRow(e, r)),
      page,
      total: list.length,
      pageCount,
      counts: {
        confirmedPeople: confirmed.reduce((n, r) => n + people(r), 0),
        confirmedHouseholds: confirmed.length,
        checkedInHouseholds: confirmed.filter((r) => r.checkIns.length > 0).length,
        waitlistedPeople: all.filter((r) => r.status === "waitlisted").reduce((n, r) => n + people(r), 0),
        checkedInPeople: confirmed.reduce((n, r) => n + r.checkIns.length, 0),
        placesLeft: placesLeft(e) ?? null,
      },
    };
  },

  async eventParticipants(session, campId, eventId, registrationId) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canCheckIn(v, e)) throw forbidden("Only event staff can see participants.");
    const r = db().registrations.find((x) => x.id === registrationId && x.eventId === e.id);
    if (!r) throw notFound();
    const consent = consentState(e, r);
    const items: Participant[] = r.attendees.map((a) => {
      const ci = r.checkIns.find((c) => c.attendeeId === a.attendeeId);
      return {
        attendeeId: a.attendeeId,
        kind: a.kind,
        name: a.hidden ? null : a.name,
        nameHidden: a.hidden,
        ...(a.kind === "child" && !a.hidden && a.age !== undefined ? { age: a.age } : {}),
        consent,
        consentAt: consent === "given" ? r.consentAcceptedAt : undefined,
        checkIn: ci ? { id: ci.id, at: ci.at, by: ref(ci.byId) } : undefined,
      };
    });
    return { items };
  },

  async eventCheckIn(session, campId, eventId, input) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canCheckIn(v, e)) throw forbidden("Only event staff can check people in.");
    if (e.status === "cancelled") throw conflict("event_cancelled", "This event was cancelled.");
    let r: StoredRegistration | undefined;
    let targets: StoredAttendee[];
    if ("ticketToken" in input) {
      const token = input.ticketToken.trim().toUpperCase();
      r = db().registrations.find((x) => x.campId === campId && x.ticketToken.toUpperCase() === token);
      if (!r) throw problem(404, "ticket_invalid", "Not a ticket", "This code isn't a ticket for this camp. Ask for their ticket or search by name.");
      if (r.eventId !== e.id) {
        const other = db().events.find((x) => x.id === r!.eventId);
        throw conflict("ticket_wrong_event", `This ticket is for ${other?.title ?? "another event"}.`);
      }
      if (r.status === "cancelled") throw conflict("registration_cancelled", "This registration was cancelled.");
      if (r.status === "waitlisted") throw conflict("registration_waitlisted", "This household is on the waitlist, not confirmed.");
      targets = r.attendees.filter((a) => !r!.checkIns.some((c) => c.attendeeId === a.attendeeId));
      if (!targets.length) {
        const last = [...r.checkIns].sort((a, b) => b.at.localeCompare(a.at))[0];
        throw conflict("already_checked_in", "Everyone on this ticket is already checked in.", { at: last?.at });
      }
    } else {
      r = db().registrations.find((x) => x.id === input.registrationId && x.eventId === e.id);
      if (!r) throw notFound();
      if (r.status !== "confirmed") throw conflict(r.status === "cancelled" ? "registration_cancelled" : "registration_waitlisted", "This registration isn't confirmed.");
      if (!input.attendeeIds.length) throw validation([{ field: "attendeeIds", code: "required", message: "Choose who is checking in." }]);
      targets = r.attendees.filter((a) => input.attendeeIds.includes(a.attendeeId));
      const dup = targets.map((a) => ({ a, c: r!.checkIns.find((c) => c.attendeeId === a.attendeeId) })).find((x) => x.c);
      if (dup?.c)
        throw conflict("already_checked_in", "Someone on this registration is already checked in.", {
          name: dup.a.hidden ? "A child" : dup.a.name,
          by: personName(dup.c.byId),
          at: dup.c.at,
        });
    }
    const at = nowIso();
    const checkedIn = targets.map((a) => {
      const c = { id: nextId("ci"), attendeeId: a.attendeeId, at, byId: v.person.id };
      r!.checkIns.push(c);
      return { attendeeId: a.attendeeId, checkInId: c.id, at };
    });
    r.version += 1;
    return { registration: toRow(e, r), checkedIn };
  },

  async undoEventCheckIn(session, campId, eventId, checkInId) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!canCheckIn(v, e)) throw forbidden();
    const r = db().registrations.find((x) => x.eventId === e.id && x.checkIns.some((c) => c.id === checkInId));
    if (!r) throw notFound();
    const tz = v.camp.timeZone;
    if (localDateInZone(new Date(), tz) !== localDateInZone(e.startsAt, tz))
      throw conflict("undo_window_closed", "Check-ins can only be undone on the day of the event.");
    r.checkIns = r.checkIns.filter((c) => c.id !== checkInId);
    r.version += 1;
  },

  async eventVolunteerSignUp(session, campId, eventId, roleId) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    if (!v.isResident || !inAudience(v, e)) throw problem(403, "not_verified", "Not allowed", "Only verified adult residents can volunteer.");
    const role = e.volunteerRoles.find((r) => r.id === roleId);
    if (!role) throw notFound();
    if (role.signupIds.includes(v.person.id)) throw conflict("already_signed_up", "You're already signed up for this role.");
    if (new Date(e.startsAt).getTime() < Date.now()) throw conflict("event_started", "The event has started.");
    if (role.raceFill && role.signupIds.length === role.places - 1) {
      // Demo of a lost race: another resident takes the last place first.
      role.signupIds.push("u_grace_race");
      role.raceFill = false;
    }
    if (role.signupIds.length >= role.places) throw conflict("slot_full", "This role filled up a moment ago. Pick another role.");
    role.signupIds.push(v.person.id);
    e.version += 1;
    return { roleId, filled: role.signupIds.length, places: role.places };
  },

  async eventVolunteerWithdraw(session, campId, eventId, roleId) {
    await delay();
    const v = viewerIn(session, campId);
    const e = findEvent(v, eventId);
    const role = e.volunteerRoles.find((r) => r.id === roleId);
    if (!role) throw notFound();
    if (new Date(e.startsAt).getTime() < Date.now()) throw conflict("event_started", "The event has started.");
    role.signupIds = role.signupIds.filter((id) => id !== v.person.id);
    e.version += 1;
  },

  async eventTicket(session, campId, registrationId) {
    await delay();
    const v = viewerIn(session, campId);
    const r = db().registrations.find((x) => x.id === registrationId && x.campId === campId);
    if (!r || !v.householdId || r.householdId !== v.householdId) throw forbidden("This ticket belongs to another household.");
    const e = db().events.find((x) => x.id === r.eventId)!;
    const live = r.status === "confirmed" && e.status !== "cancelled";
    const svg = live ? qrSvg(r.ticketToken) : null;
    const firstIn = [...r.checkIns].sort((a, b) => a.at.localeCompare(b.at))[0];
    const ticket: Ticket = {
      registrationId: r.id,
      ticketToken: live ? r.ticketToken : null,
      qrImageUrl: svg ? `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}` : null,
      qrSvg: svg,
      status: r.status,
      waitlistPosition: waitlistPosition(r),
      event: { id: e.id, title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, venueName: venueName(e), status: e.status },
      houseNumber: r.houseNumber,
      party: party(r),
      checkedInAt: firstIn?.at,
      updatedAt: nowIso(),
    };
    return ticket;
  },
};
