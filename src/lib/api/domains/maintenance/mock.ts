import "server-only";
import { mockUploadUrl } from "../../mock/uploads";
import { localDateInZone, zonedToUtc } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { ApiError, conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { emit, store } from "../../mock/store";
import type { MaintenanceApi } from "./contract";
import {
  buildSeed,
  categoriesSeed,
  locationsSeed,
  defaultPriority,
  photoPlaceholder,
  type StoredDelivery,
  type StoredInbox,
  type StoredLink,
  type StoredRecipient,
  type StoredRequest,
  type StoredRule,
  type StoredTimeline,
} from "@/demo-data/maintenance";
import type {
  AccessTimes,
  Delivery,
  DeliveryStatus,
  DeliveryType,
  EmailType,
  Inbox,
  MaintenanceMessage,
  MaintenanceRequest,
  Recipient,
  RequestAction,
  RequestQueue,
  RequestStatus,
  RoutingRule,
  RoutingRuleInput,
  TimelineEntry,
  ViewerRole,
} from "./types";

/** Uploaded photos come back as their data URL (D-053); the placeholder covers uploads with no kept bytes. */
function photoUrl(uploadId: string, fileName: string, index: number): string {
  const kept = mockUploadUrl(uploadId);
  return kept.startsWith("data:image/") ? kept : photoPlaceholder(fileName, index);
}

const DAY = 86_400_000;
const REOPEN_DAYS = 14;
const AUTO_CLOSE_DAYS = 7;
const RATE_LIMIT = { count: 5, windowMs: 2 * 60_000 };

/** Exported for tests; rebuilt by Reset demo data. */
export const maintenanceDb = defineDomainStore("maintenance", () => ({
  ...buildSeed(Date.now()),
  categories: structuredClone(categoriesSeed),
  locations: structuredClone(locationsSeed),
  seq: 1,
  nextRef: 1049,
  /** campId → rule list version (If-Match for reorder). */
  ruleOrderVersion: new Map<string, number>([
    ["camp_alder", 3],
    ["camp_birch", 1],
  ]),
  submissions: new Map<string, number[]>(),
  idempotency: new Map<string, unknown>(),
  previousStatus: new Map<string, "verified" | "pending_verification" | "bounced">(),
}));

const db = () => maintenanceDb();
const id = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;
const nowIso = () => new Date().toISOString();
const CLOSED: RequestStatus[] = ["closed", "cancelled"];
const DONE: RequestStatus[] = ["completed", "closed", "cancelled"];
const OPEN: RequestStatus[] = ["submitted", "assigned", "in_progress", "awaiting_parts_or_access", "reopened"];

export const statusLabels: Record<RequestStatus, string> = {
  submitted: "Submitted",
  assigned: "Assigned",
  in_progress: "In progress",
  awaiting_parts_or_access: "Awaiting parts or access",
  completed: "Completed",
  closed: "Closed",
  reopened: "Reopened",
  cancelled: "Cancelled",
};

// ---------------------------------------------------------------------------------------------------------------
// Caller and request access

function viewerIn(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  const m = person.memberships.find((x) => x.campId === campId);
  const roles = new Set(access.roles.map((r) => r.role));
  return {
    person,
    camp,
    access,
    householdId: roles.has("resident") ? m?.householdId : undefined,
    crew: roles.has("maintenance_crew"),
    manage: can(access, "maintenance.manage"),
    staffHouseholds: roles.has("household_staff") ? (m?.employerHouseholdIds ?? []) : [],
  };
}
type Viewer = ReturnType<typeof viewerIn>;

function roleFor(v: Viewer, r: StoredRequest): ViewerRole | null {
  if (r.campId !== v.camp.id) return null;
  if (v.manage) return "coordinator";
  if (v.householdId && v.householdId === r.householdId) return "household";
  if (v.crew && r.assigneeId === v.person.id) return "crew";
  return null;
}

function findRequest(v: Viewer, requestId: string) {
  tick();
  const r = db().requests.find((x) => x.id === requestId && x.campId === v.camp.id);
  const role = r ? roleFor(v, r) : null;
  // Other households, unassigned crew and other camps get the same 404 (no existence leak).
  if (!r || !role) throw notFound();
  return { r, role };
}

const tzOf = (campId: string) => store().camps.find((c) => c.id === campId)?.timeZone ?? "UTC";
const personName = (pid: string) => store().people.find((p) => p.id === pid)?.name ?? "Resident";
const crewRecord = (cid: string) => db().crew.find((c) => c.id === cid);

function isOverdue(r: StoredRequest, now = Date.now()): boolean {
  if (!r.scheduledVisit || DONE.includes(r.status)) return false;
  return new Date(zonedToUtc(r.scheduledVisit.date, r.scheduledVisit.end, tzOf(r.campId))).getTime() < now;
}

const reopenUntil = (r: StoredRequest) =>
  r.completedAt ? new Date(new Date(r.completedAt).getTime() + REOPEN_DAYS * DAY).toISOString() : undefined;

/** Timer-driven server behaviour: completed requests close 7 days after completion. */
function tick() {
  const now = Date.now();
  for (const r of db().requests) {
    if (r.status === "completed" && r.completedAt && new Date(r.completedAt).getTime() + AUTO_CLOSE_DAYS * DAY < now) {
      r.status = "closed";
      r.version += 1;
      addEntry(r, {
        type: "status",
        from: "completed",
        to: "closed",
        note: "Closed automatically 7 days after completion.",
        actor: { id: "system", name: "ConnectMint", role: "System" },
      });
    }
  }
}

function crewTransitions(status: RequestStatus): RequestStatus[] {
  if (status === "assigned" || status === "reopened") return ["in_progress"];
  if (status === "in_progress") return ["awaiting_parts_or_access", "completed"];
  if (status === "awaiting_parts_or_access") return ["in_progress", "completed"];
  return [];
}

function project(r: StoredRequest, role: ViewerRole, personId: string): MaintenanceRequest {
  const cat = findCategory(r.campId, r.categoryId);
  const area = r.location.areaId ? findArea(r.campId, r.location.areaId) : undefined;
  const assignee = r.assigneeId ? crewRecord(r.assigneeId) : undefined;
  const until = reopenUntil(r);
  const inWindow = until ? Date.now() <= new Date(until).getTime() : false;
  const transitions = role === "household" ? [] : r.assigneeId ? crewTransitions(r.status) : [];
  const live = !CLOSED.includes(r.status);
  const actions: RequestAction[] = [];
  if (live) actions.push("message");
  if (role !== "household") actions.push("internal_note");
  if (transitions.length) actions.push("update_status");
  if (role === "household" && r.status === "submitted") actions.push("cancel", "edit");
  if (role === "household" && r.status === "completed") actions.push("confirm_resolved");
  if ((r.status === "completed" || r.status === "closed") && ((role === "household" && inWindow) || role === "coordinator"))
    actions.push("reopen");
  if (role !== "coordinator" && live) actions.push("add_photos");
  if (role === "coordinator") {
    if (!DONE.includes(r.status)) actions.push("assign");
    if (live) actions.push("triage");
    if (live) actions.push(r.escalated ? "clear_escalation" : "escalate");
    if (r.status === "completed") actions.push("close");
  }
  const firstName = personName(r.requesterId).split(" ")[0] ?? "Resident";
  const unread = db()
    .messages.filter((m) => m.requestId === r.id && m.author.id !== personId && (role !== "household" || m.visibility === "resident"))
    .filter((m) => !(r.readBy[personId] ?? []).includes(m.id)).length;
  return {
    id: r.id,
    reference: r.reference,
    status: r.status,
    category: { id: r.categoryId, name: cat?.name ?? "General" },
    location: {
      type: r.location.type,
      ...(r.location.type === "house" ? { houseNumber: r.houseNumber } : { areaId: r.location.areaId, areaName: area?.name }),
      ...(r.location.details ? { details: r.location.details } : {}),
    },
    urgency: r.urgency,
    ...(role === "household" ? {} : { priority: r.priority }),
    description: r.description,
    photos: r.photos,
    accessTimes: r.accessTimes,
    someoneHome: r.someoneHome,
    ...(r.accessNotes ? { accessNotes: r.accessNotes } : {}),
    // Crew projection: first name and house only (rule 9). The server decides; the UI never hides fields itself.
    requester:
      role === "crew"
        ? { firstName, houseNumber: r.houseNumber }
        : { firstName, houseNumber: r.houseNumber, name: personName(r.requesterId) },
    ...(assignee ? { assignee: { id: assignee.id, name: assignee.name } } : {}),
    ...(r.scheduledVisit ? { scheduledVisit: r.scheduledVisit } : {}),
    overdue: isOverdue(r),
    escalated: r.escalated,
    ...(r.completedAt ? { completedAt: r.completedAt } : {}),
    ...(until ? { reopenUntil: until } : {}),
    ...(role === "household" && (r.status === "completed" || r.status === "closed") && !inWindow
      ? { reopenBlockedReason: "You can reopen a request for 14 days after it's completed. Send a new request instead." }
      : {}),
    allowedTransitions: transitions,
    allowedActions: actions,
    viewerRole: role,
    unreadCount: unread,
    version: r.version,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

const findCategory = (campId: string, cid: string) => db().categories[campId]?.find((c) => c.id === cid);
const findArea = (campId: string, aid: string) => db().locations[campId]?.find((l) => l.id === aid);

function addEntry(r: StoredRequest, e: Omit<TimelineEntry, "id" | "occurredAt">): TimelineEntry {
  const entry: StoredTimeline = { ...e, id: id("tl"), occurredAt: nowIso(), requestId: r.id };
  db().timeline.push(entry);
  r.updatedAt = entry.occurredAt;
  const { requestId, ...rest } = entry;
  void requestId;
  return rest;
}

function actorOf(v: Viewer, role: ViewerRole) {
  const label =
    role === "crew"
      ? "Maintenance crew"
      : role === "coordinator"
        ? v.access.roles.some((x) => x.role === "camp_admin")
          ? "Camp admin"
          : "Coordinator"
        : "Resident";
  return { id: v.person.id, name: v.person.name, role: label };
}

function notify(r: StoredRequest, type: string, actor: string, data: Record<string, unknown> = {}) {
  const occurredAt = nowIso();
  emit(r.campId, { topic: `maintenance:request:${r.id}`, type, occurredAt, actor, data: { requestId: r.id, status: r.status, ...data } });
  emit(r.campId, {
    topic: "maintenance:queue",
    type,
    occurredAt,
    actor,
    data: { requestId: r.id, reference: r.reference, status: r.status, assigneeId: r.assigneeId, ...data },
  });
}

/** If-Match check, plus the "someone else reassigned it" scenario (412 on MNT-04, 409/412 on MNT-05). */
function checkVersion(r: StoredRequest, version: number) {
  if (r.reassignOnNextWrite) {
    const to = crewRecord(r.reassignOnNextWrite);
    r.reassignOnNextWrite = undefined;
    if (to) {
      r.assigneeId = to.id;
      r.version += 1;
      addEntry(r, { type: "assignment", to: to.name, actor: { id: "u_samir", name: "Samir Tanaka", role: "Coordinator" } });
      notify(r, "maintenance.assignment", "Samir Tanaka", { assigneeId: to.id });
      throw problem(
        412,
        "version_mismatch",
        "Changed by someone else",
        `Someone else assigned this request a moment ago. It's now with ${to.name.split(" ")[0]}.`,
        {
          current: { status: r.status, statusLabel: statusLabels[r.status], assignee: to.name, by: "Samir" },
        },
      );
    }
  }
  if (version !== r.version) {
    const last = [...db().timeline].reverse().find((t) => t.requestId === r.id);
    throw problem(
      412,
      "version_mismatch",
      "Changed by someone else",
      `This request changed while you were working: it's now ${statusLabels[r.status]}${last ? ` by ${last.actor.name.split(" ")[0]}` : ""}. Review and try again.`,
      {
        current: {
          status: r.status,
          statusLabel: statusLabels[r.status],
          assignee: r.assigneeId ? crewRecord(r.assigneeId)?.name : undefined,
          by: last?.actor.name,
        },
      },
    );
  }
}

function idem<T>(key: string | undefined, run: () => T): T {
  if (!key) return run();
  const cache = db().idempotency;
  if (cache.has(key)) return cache.get(key) as T;
  const result = run();
  cache.set(key, result);
  return result;
}

const ACCESS_CODE = /\b(code|pin|passcode|password|alarm|gate|keypad|lockbox)\b[^.\n]{0,24}?\b\d{3,8}\b|#\d{3,8}\b|\b\d{4,8}#/i;

function validateAccessTimes(t: AccessTimes, errors: { field: string; code: string; message: string }[]) {
  if (t.anyTime) return;
  if (!t.slots.length || t.slots.length > 7)
    errors.push({ field: "accessTimes", code: "required", message: "Add at least one time the crew can visit, or turn on Any time." });
  const seen = new Set<string>();
  t.slots.forEach((s, i) => {
    if (!s.weekdays.length)
      errors.push({ field: `accessTimes.slots.${i}.weekdays`, code: "required", message: "Pick at least one day for this time window." });
    for (const d of s.weekdays) {
      const key = `${d}:${s.window}`;
      if (seen.has(key))
        errors.push({ field: `accessTimes.slots.${i}.window`, code: "duplicate", message: "This day and time window is already listed." });
      seen.add(key);
    }
  });
}

function readyUploads(campId: string, ids: string[]) {
  return ids.map((uid) => {
    const up = store().uploads.get(uid);
    if (!up || up.campId !== campId || up.status !== "ready") throw conflict("upload_not_ready", "Wait for photos to finish uploading.");
    return { uid, up };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Email (mock delivery log). No real delivery: rows move queued → sent → delivered/bounced over a few seconds.

const maskEmail = (email: string) => {
  const [user, domain] = email.split("@");
  return `${(user ?? "").slice(0, 1)}•••@${domain ?? ""}`;
};

function newToken(prefix: string) {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

function logDelivery(d: Omit<StoredDelivery, "id" | "createdAt" | "settled" | "outcome"> & { outcome?: DeliveryStatus }): StoredDelivery {
  const row: StoredDelivery = {
    ...d,
    id: id("dlv"),
    createdAt: nowIso(),
    settled: d.outcome === "skipped_unverified",
    outcome: d.outcome ?? (d.recipient.email.includes("bounce") ? "bounced" : "delivered"),
  };
  if (row.outcome === "bounced") row.error = "Mailbox does not exist (550 5.1.1).";
  db().deliveries.push(row);
  return row;
}

function matchRule(
  campId: string,
  input: { categoryId: string; location: { type: "house" | "common"; areaId?: string }; urgency: string },
): StoredRule {
  const rules = orderedRules(campId);
  const loc = input.location.type === "house" ? "house" : (input.location.areaId ?? "");
  return (
    rules.find(
      (rule) =>
        !rule.isDefault &&
        (!rule.conditions.categoryIds.length || rule.conditions.categoryIds.includes(input.categoryId)) &&
        (!rule.conditions.locations.length || rule.conditions.locations.includes(loc)) &&
        (!rule.conditions.urgencies.length || rule.conditions.urgencies.includes(input.urgency as never)),
    ) ?? rules.at(-1)!
  );
}

const subjectFor = (r: StoredRequest, type: EmailType) => {
  const cat = findCategory(r.campId, r.categoryId)?.name ?? "Maintenance";
  if (type === "new_request") return `New maintenance request ${r.reference}: ${cat}`;
  if (type === "escalation") return `Escalated: ${r.reference} ${cat}`;
  return `${r.reference} is now ${statusLabels[r.status]}`;
};

/** Routing emails: the first matching rule's verified recipients and inboxes; unverified ones are logged as skipped. */
function routeEmails(r: StoredRequest, type: EmailType) {
  const rule = matchRule(r.campId, { categoryId: r.categoryId, location: r.location, urgency: r.urgency });
  if (!rule.emailTypes.includes(type)) return;
  const recipientIds = type === "escalation" ? [...new Set([...rule.recipientIds, ...rule.escalationRecipientIds])] : rule.recipientIds;
  const targets: { id: string; email: string; status: string; kind: "recipient" | "inbox" }[] = [
    ...recipientIds
      .map((rid) => db().recipients.find((x) => x.id === rid))
      .filter((x): x is StoredRecipient => Boolean(x))
      .map((x) => ({ ...x, kind: "recipient" as const })),
    ...rule.inboxIds
      .map((iid) => db().inboxes.find((x) => x.id === iid))
      .filter((x): x is StoredInbox => Boolean(x))
      .map((x) => ({ ...x, kind: "inbox" as const })),
  ];
  for (const t of targets) {
    if (t.status !== "verified") {
      logDelivery({
        campId: r.campId,
        requestId: r.id,
        recipient: { id: t.id, email: t.email, kind: t.kind },
        ruleId: rule.id,
        type,
        subject: subjectFor(r, type),
        outcome: "skipped_unverified",
        error: "Skipped until the address is verified.",
      });
      continue;
    }
    const token = newToken("ext");
    db().links.push({
      token,
      campId: r.campId,
      kind: "request_link",
      audience: "external",
      requestId: r.id,
      ...(t.kind === "inbox" ? { inboxId: t.id } : { recipientId: t.id }),
      email: t.email,
      expiresAt: new Date(Date.now() + 30 * DAY).toISOString(),
    });
    logDelivery({
      campId: r.campId,
      requestId: r.id,
      recipient: { id: t.id, email: t.email, kind: t.kind },
      ruleId: rule.id,
      type,
      subject: subjectFor(r, type),
      linkToken: token,
    });
  }
  if (type === "escalation") {
    for (const admin of store().people.filter((p) => p.memberships.some((m) => m.campId === r.campId && m.roles.includes("camp_admin"))))
      emailMember(r, admin.id, "escalation", subjectFor(r, "escalation"));
  }
}

/** Emails to members (requester household, crew): sent to the account address with an account-audience deep link. */
function emailMember(r: StoredRequest, personId: string, type: DeliveryType, subject: string) {
  const email = store().people.find((p) => p.id === personId)?.email ?? crewRecord(personId)?.email;
  if (!email) return;
  const token = newToken("req");
  db().links.push({
    token,
    campId: r.campId,
    kind: "request_link",
    audience: "account",
    requestId: r.id,
    personId,
    email,
    expiresAt: new Date(Date.now() + 30 * DAY).toISOString(),
  });
  logDelivery({ campId: r.campId, requestId: r.id, recipient: { id: personId, email, kind: "member" }, type, subject, linkToken: token });
}

function deliveryStatus(d: StoredDelivery, now = Date.now()): DeliveryStatus {
  if (d.settled) return d.outcome;
  const age = now - new Date(d.createdAt).getTime();
  if (age < 2000) return "queued";
  if (age < 5000) return "sent";
  return d.outcome;
}

function verificationEmail(campId: string, target: { id: string; email: string }, kind: "recipient" | "inbox") {
  const token = newToken("verify");
  db().links.push({
    token,
    campId,
    kind: "recipient_verification",
    audience: "external",
    ...(kind === "inbox" ? { inboxId: target.id } : { recipientId: target.id }),
    email: target.email,
    expiresAt: new Date(Date.now() + 72 * 3_600_000).toISOString(),
  });
  const campName = store().camps.find((c) => c.id === campId)?.name ?? "your camp";
  logDelivery({
    campId,
    recipient: { id: target.id, email: target.email, kind },
    type: "verification",
    subject: `Confirm your address for ${campName} maintenance emails`,
    linkToken: token,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Routing helpers

function orderedRules(campId: string): StoredRule[] {
  const rules = db().rules.filter((r) => r.campId === campId);
  return [...rules.filter((r) => !r.isDefault), ...rules.filter((r) => r.isDefault)];
}

const toRule = (r: StoredRule, i: number): RoutingRule => ({
  id: r.id,
  name: r.name,
  position: i + 1,
  isDefault: r.isDefault,
  conditions: r.conditions,
  recipientIds: r.recipientIds,
  inboxIds: r.inboxIds,
  escalationRecipientIds: r.escalationRecipientIds,
  emailTypes: r.emailTypes,
  version: r.version,
});

const lastDelivery = (targetId: string) =>
  db()
    .deliveries.filter((d) => d.recipient.id === targetId && d.outcome !== "skipped_unverified")
    .map((d) => d.createdAt)
    .sort()
    .at(-1);

const toRecipient = (x: StoredRecipient): Recipient => ({
  id: x.id,
  name: x.name,
  email: x.email,
  status: x.status,
  ruleCount: db().rules.filter((r) => r.campId === x.campId && (r.recipientIds.includes(x.id) || r.escalationRecipientIds.includes(x.id)))
    .length,
  lastDeliveryAt: lastDelivery(x.id),
  version: x.version,
});

const toInbox = (x: StoredInbox): Inbox => ({
  id: x.id,
  label: x.name,
  email: x.email,
  status: x.status,
  useAsReplyTo: x.useAsReplyTo,
  ruleCount: db().rules.filter((r) => r.campId === x.campId && r.inboxIds.includes(x.id)).length,
  lastDeliveryAt: lastDelivery(x.id),
  version: x.version,
});

function manager(session: Session, campId: string) {
  const v = viewerIn(session, campId);
  if (!v.manage) throw forbidden("Email routing is managed by camp admins and maintenance coordinators.");
  return v;
}

function validateRule(campId: string, input: Partial<RoutingRuleInput>, isDefault: boolean, selfId?: string) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (name.length < 2 || name.length > 60)
      errors.push({ field: "name", code: "length", message: "Name the rule, for example Pool and gym." });
    else if (db().rules.some((r) => r.campId === campId && r.id !== selfId && r.name.toLowerCase() === name.toLowerCase()))
      throw problem(409, "duplicate", "Conflict", "Another rule already uses this name.", {
        errors: [{ field: "name", code: "duplicate", message: "Another rule already uses this name." }],
      });
  }
  if (!isDefault && input.conditions) {
    const c = input.conditions;
    if (!c.categoryIds.length && !c.locations.length && !c.urgencies.length)
      errors.push({
        field: "conditions",
        code: "conditions_required",
        message: "Add at least one condition. Only the default rule matches everything.",
      });
  }
  if (input.recipientIds || input.inboxIds) {
    const recips = (input.recipientIds ?? []).map((rid) => db().recipients.find((x) => x.id === rid && x.campId === campId));
    const boxes = (input.inboxIds ?? []).map((iid) => db().inboxes.find((x) => x.id === iid && x.campId === campId));
    const all = [...recips, ...boxes];
    if (all.some((x) => !x || x.status !== "verified"))
      errors.push({
        field: "recipientIds",
        code: "recipient_unverified",
        message: "Only verified recipients and inboxes can be added. Verify this address first.",
      });
    else if (!all.length)
      errors.push({ field: "recipientIds", code: "required", message: "Add at least one verified recipient or shared inbox." });
  }
  if (input.escalationRecipientIds?.some((rid) => db().recipients.find((x) => x.id === rid)?.status !== "verified"))
    errors.push({
      field: "escalationRecipientIds",
      code: "recipient_unverified",
      message: "Only verified recipients can get escalations.",
    });
  if (input.emailTypes && !input.emailTypes.length)
    errors.push({ field: "emailTypes", code: "required", message: "Choose at least one kind of email to send." });
  if (errors.length) throw validation(errors);
}

function guardDefaultRecipient(campId: string, targetId: string) {
  const rule = db().rules.find((r) => r.campId === campId && r.isDefault);
  if (!rule) return;
  const verified = [
    ...rule.recipientIds.filter((rid) => rid !== targetId && db().recipients.find((x) => x.id === rid)?.status === "verified"),
    ...rule.inboxIds.filter((iid) => iid !== targetId && db().inboxes.find((x) => x.id === iid)?.status === "verified"),
  ];
  const usesIt = rule.recipientIds.includes(targetId) || rule.inboxIds.includes(targetId);
  if (usesIt && verified.length === 0)
    throw conflict(
      "last_recipient_on_default",
      "The default rule needs at least one verified recipient. Add another before removing this one.",
    );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkVerifyRate(targetId: string) {
  const last = db()
    .deliveries.filter((d) => d.recipient.id === targetId && d.type === "verification")
    .map((d) => new Date(d.createdAt).getTime())
    .sort()
    .at(-1);
  if (last && Date.now() - last < 60_000) {
    const retryAfter = Math.ceil((60_000 - (Date.now() - last)) / 1000);
    throw problem(
      429,
      "rate_limited",
      "Too many requests",
      `A verification email was sent a moment ago. Try again in ${retryAfter} seconds.`,
      { current: { retryAfter } },
    );
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Request list

function inQueue(r: StoredRequest, queue: RequestQueue, scope: "household" | "assigned" | "all", campId: string): boolean {
  const today = localDateInZone(new Date(), tzOf(campId));
  switch (queue) {
    case "open":
      return OPEN.includes(r.status);
    case "completed":
      if (scope === "household") return r.status === "completed" || r.status === "closed";
      if (scope === "assigned")
        return (
          (r.status === "completed" || r.status === "closed") &&
          Boolean(r.completedAt) &&
          Date.now() - new Date(r.completedAt!).getTime() <= 30 * DAY
        );
      return r.status === "completed";
    case "cancelled":
      return r.status === "cancelled";
    case "unassigned":
      return r.status === "submitted" && !r.assigneeId;
    case "overdue":
      return isOverdue(r);
    case "escalated":
      return r.escalated && !CLOSED.includes(r.status);
    case "awaiting":
      return r.status === "awaiting_parts_or_access";
    case "today":
      return OPEN.includes(r.status) && (r.scheduledVisit?.date === today || isOverdue(r));
    default:
      return true;
  }
}

const priorityRank = (p: string) => Number(p.slice(1));
const visitKey = (r: StoredRequest) => (r.scheduledVisit ? `${r.scheduledVisit.date}T${r.scheduledVisit.start}` : "9999");

export const maintenanceMock: MaintenanceApi = {
  async maintenanceCategories(session, campId) {
    await delay();
    viewerIn(session, campId);
    return structuredClone((db().categories[campId] ?? []).filter((c) => c.active));
  },
  async maintenanceLocations(session, campId) {
    await delay();
    viewerIn(session, campId);
    return structuredClone(db().locations[campId] ?? []);
  },
  async maintenanceStaffHouseholds(session, campId) {
    await delay();
    const v = viewerIn(session, campId);
    if (!v.access.roles.some((r) => r.role === "household_staff"))
      throw forbidden("Only household staff can send requests on behalf of a household.");
    return v.staffHouseholds
      .map((hid) => store().households.find((h) => h.id === hid && h.campId === campId))
      .filter((h): h is NonNullable<typeof h> => Boolean(h))
      .map((h) => ({ householdId: h.id, houseNumber: h.houseNumber }));
  },

  async maintenanceRequests(session, campId, query) {
    await delay();
    tick();
    const v = viewerIn(session, campId);
    const { scope } = query;
    let base: StoredRequest[];
    let role: ViewerRole;
    if (scope === "household") {
      if (!v.householdId) throw forbidden("Maintenance requests are only visible to the household that made them.");
      base = db().requests.filter((r) => r.campId === campId && r.householdId === v.householdId);
      role = "household";
    } else if (scope === "assigned") {
      if (!v.crew) throw forbidden("The crew dashboard is only for maintenance crew.");
      base = db().requests.filter((r) => r.campId === campId && r.assigneeId === v.person.id);
      role = "crew";
    } else {
      if (!v.manage) throw forbidden("The maintenance console is for camp admins and maintenance coordinators.");
      base = db().requests.filter((r) => r.campId === campId);
      role = "coordinator";
    }
    const queues: RequestQueue[] =
      scope === "household"
        ? ["open", "completed", "cancelled"]
        : scope === "assigned"
          ? ["today", "open", "awaiting", "completed"]
          : ["unassigned", "open", "overdue", "escalated", "awaiting", "completed", "all"];
    const counts = Object.fromEntries(queues.map((q) => [q, base.filter((r) => inQueue(r, q, scope, campId)).length]));
    const queue = query.queue ?? (scope === "assigned" ? "today" : scope === "all" ? "unassigned" : "open");
    let rows = base.filter((r) => inQueue(r, queue, scope, campId));
    if (scope === "all") {
      const q = query.q?.trim().toLowerCase();
      if (q)
        rows = rows.filter(
          (r) =>
            r.reference.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.houseNumber === q.replace(/^house\s*/, ""),
        );
      if (query.categoryId) rows = rows.filter((r) => r.categoryId === query.categoryId);
      if (query.urgency) rows = rows.filter((r) => r.urgency === query.urgency);
      if (query.priority) rows = rows.filter((r) => r.priority === query.priority);
      if (query.assigneeId) rows = rows.filter((r) => r.assigneeId === query.assigneeId);
      if (query.locationType) rows = rows.filter((r) => r.location.type === query.locationType);
      if (query.areaId) rows = rows.filter((r) => r.location.areaId === query.areaId);
      if (query.from) rows = rows.filter((r) => localDateInZone(r.createdAt, tzOf(campId)) >= query.from!);
      if (query.to) rows = rows.filter((r) => localDateInZone(r.createdAt, tzOf(campId)) <= query.to!);
    }
    const sort = query.sort;
    if (scope === "household") rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    else if (scope === "assigned")
      rows.sort((a, b) => visitKey(a).localeCompare(visitKey(b)) || priorityRank(a.priority) - priorityRank(b.priority));
    else if (sort === "-createdAt") rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (sort === "createdAt") rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else if (sort === "-priority")
      rows.sort((a, b) => priorityRank(b.priority) - priorityRank(a.priority) || a.createdAt.localeCompare(b.createdAt));
    else rows.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.createdAt.localeCompare(b.createdAt));
    const limit = Math.min(query.limit ?? 25, 100);
    const offset = Number(query.cursor ?? 0) || 0;
    const page = rows.slice(offset, offset + limit);
    const all = db().requests.filter((r) => r.campId === campId);
    return {
      items: page.map((r) => project(r, role, v.person.id)),
      nextCursor: offset + limit < rows.length ? String(offset + limit) : null,
      total: rows.length,
      counts,
      ...(query.summary && scope === "all"
        ? {
            summary: {
              unassigned: all.filter((r) => inQueue(r, "unassigned", "all", campId)).length,
              overdue: all.filter((r) => isOverdue(r)).length,
              escalated: all.filter((r) => inQueue(r, "escalated", "all", campId)).length,
              awaiting: all.filter((r) => r.status === "awaiting_parts_or_access").length,
            },
          }
        : {}),
    };
  },

  async createMaintenanceRequest(session, campId, input, idempotencyKey) {
    await delay();
    const v = viewerIn(session, campId);
    if (!idempotencyKey) throw problem(400, "idempotency_key_required", "Missing Idempotency-Key", "Send the request again.");
    const isStaff = v.staffHouseholds.length > 0 && !v.householdId;
    let householdId: string;
    if (v.householdId) householdId = v.householdId;
    else if (v.access.roles.some((r) => r.role === "household_staff")) {
      if (!input.householdId || !v.staffHouseholds.includes(input.householdId)) {
        if (!input.householdId)
          throw validation([{ field: "householdId", code: "required", message: "Choose the household this request is for." }]);
        throw forbidden("You can only send requests for households you work for.");
      }
      householdId = input.householdId;
    } else throw forbidden("Only residents and household staff can send maintenance requests.");
    const cacheKey = `create:${v.person.id}:${idempotencyKey}`;
    if (db().idempotency.has(cacheKey)) return db().idempotency.get(cacheKey) as MaintenanceRequest;

    const errors: { field: string; code: string; message: string }[] = [];
    if (!findCategory(campId, input.categoryId)?.active)
      errors.push({ field: "categoryId", code: "required", message: "Choose a category so the right crew sees it." });
    const desc = input.description.trim();
    if (desc.length < 10)
      errors.push({ field: "description", code: "too_short", message: "Describe the problem in at least 10 characters." });
    if (desc.length > 2000) errors.push({ field: "description", code: "too_long", message: "Keep the description under 2000 characters." });
    if (input.location.type === "common" && !(input.location.areaId && findArea(campId, input.location.areaId)))
      errors.push({ field: "areaId", code: "required", message: "Choose the common area, for example Pool or Gate 2." });
    if ((input.location.details ?? "").length > 120)
      errors.push({ field: "locationDetails", code: "too_long", message: "Keep location details under 120 characters." });
    validateAccessTimes(input.accessTimes, errors);
    if ((input.accessNotes ?? "").length > 500)
      errors.push({ field: "accessNotes", code: "too_long", message: "Keep access notes under 500 characters." });
    if (input.photoUploadIds.length > 6) errors.push({ field: "photos", code: "too_many", message: "Add up to 6 photos." });
    if (errors.length) throw validation(errors);
    if (input.accessNotes && ACCESS_CODE.test(input.accessNotes))
      throw problem(422, "possible_access_code", "Check the highlighted fields", undefined, {
        errors: [
          {
            field: "accessNotes",
            code: "possible_access_code",
            message: "This looks like an access code. Remove it and share access details in the thread instead.",
          },
        ],
      });
    if (ACCESS_CODE.test(desc))
      throw problem(422, "possible_access_code", "Check the highlighted fields", undefined, {
        errors: [
          {
            field: "description",
            code: "possible_access_code",
            message: "This looks like an access code. Remove it and share access details in the thread instead.",
          },
        ],
      });
    const now = Date.now();
    const recent = (db().submissions.get(v.person.id) ?? []).filter((t) => now - t < RATE_LIMIT.windowMs);
    if (recent.length >= RATE_LIMIT.count)
      throw problem(429, "rate_limited", "Too many requests", "You've sent several requests in a few minutes. Try again in 2 minutes.", {
        current: { retryAfter: 120 },
      });
    const uploads = readyUploads(campId, input.photoUploadIds);
    db().submissions.set(v.person.id, [...recent, now]);

    const household = store().households.find((h) => h.id === householdId);
    const r: StoredRequest = {
      id: `mnt_${db().nextRef}`,
      campId,
      reference: `MR-${db().nextRef}`,
      householdId,
      houseNumber: household?.houseNumber ?? "",
      // Staff submit on behalf of the household: the request belongs to its first adult.
      requesterId: v.householdId ? v.person.id : (household?.adultIds[0] ?? v.person.id),
      status: "submitted",
      categoryId: input.categoryId,
      location: {
        type: input.location.type,
        ...(input.location.type === "common" ? { areaId: input.location.areaId } : {}),
        ...(input.location.details ? { details: input.location.details.trim() } : {}),
      },
      urgency: input.urgency,
      priority: defaultPriority(input.urgency),
      description: desc,
      photos: uploads.map(({ uid, up }, i) => {
        const url = photoUrl(uid, up.fileName, i);
        return { uploadId: uid, url, thumbUrl: url };
      }),
      accessTimes: input.accessTimes.anyTime ? { anyTime: true, slots: [] } : input.accessTimes,
      someoneHome: input.location.type === "house" ? input.someoneHome : false,
      accessNotes: input.accessNotes?.trim() || undefined,
      assigneeId: null,
      scheduledVisit: null,
      escalated: false,
      version: 1,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      readBy: {},
    };
    db().nextRef += 1;
    db().requests.push(r);
    const actor = { id: v.person.id, name: v.person.name, role: isStaff ? "Household staff" : "Resident" };
    addEntry(r, {
      type: "status",
      to: "submitted",
      actor,
      ...(isStaff ? { note: `Sent by ${v.person.name} for House ${r.houseNumber}.` } : {}),
    });
    notify(r, "maintenance.created", v.person.name);
    routeEmails(r, "new_request");
    emailMember(r, r.requesterId, "confirmation", `We received your request ${r.reference}`);
    const result = isStaff ? { id: r.id, reference: r.reference, houseNumber: r.houseNumber } : project(r, "household", v.person.id);
    db().idempotency.set(cacheKey, result);
    return result as MaintenanceRequest;
  },

  async maintenanceRequest(session, campId, requestId) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    return project(r, role, v.person.id);
  },

  async editMaintenanceRequest(session, campId, requestId, input, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role !== "household") throw forbidden("Only the household that sent this request can edit it.");
    if (r.status !== "submitted")
      throw conflict("not_editable", "The team has started on this request, so it can't be edited. Send a message instead.");
    checkVersion(r, version);
    const errors: { field: string; code: string; message: string }[] = [];
    if (input.description !== undefined) {
      const d = input.description.trim();
      if (d.length < 10)
        errors.push({ field: "description", code: "too_short", message: "Describe the problem in at least 10 characters." });
      if (d.length > 2000) errors.push({ field: "description", code: "too_long", message: "Keep the description under 2000 characters." });
    }
    if ((input.locationDetails ?? "").length > 120)
      errors.push({ field: "locationDetails", code: "too_long", message: "Keep location details under 120 characters." });
    if (input.accessTimes) validateAccessTimes(input.accessTimes, errors);
    if ((input.accessNotes ?? "").length > 500)
      errors.push({ field: "accessNotes", code: "too_long", message: "Keep access notes under 500 characters." });
    if (errors.length) throw validation(errors);
    if (input.accessNotes && ACCESS_CODE.test(input.accessNotes))
      throw problem(422, "possible_access_code", "Check the highlighted fields", undefined, {
        errors: [
          {
            field: "accessNotes",
            code: "possible_access_code",
            message: "This looks like an access code. Remove it and share access details in the thread instead.",
          },
        ],
      });
    if (input.description !== undefined) r.description = input.description.trim();
    if (input.locationDetails !== undefined) r.location = { ...r.location, details: input.locationDetails.trim() || undefined };
    if (input.accessTimes) r.accessTimes = input.accessTimes.anyTime ? { anyTime: true, slots: [] } : input.accessTimes;
    if (input.someoneHome !== undefined) r.someoneHome = input.someoneHome;
    if (input.accessNotes !== undefined) r.accessNotes = input.accessNotes.trim() || undefined;
    r.version += 1;
    r.updatedAt = nowIso();
    notify(r, "maintenance.updated", v.person.name);
    return project(r, role, v.person.id);
  },

  async cancelMaintenanceRequest(session, campId, requestId, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role !== "household") throw forbidden("Only the household that sent this request can cancel it.");
    if (r.status !== "submitted") {
      if (r.assigneeId)
        throw conflict(
          "already_assigned",
          "The team assigned this request a moment ago, so it can't be cancelled here. Send a message to let them know.",
        );
      throw conflict("invalid_transition", "This request can no longer be cancelled.");
    }
    checkVersion(r, version);
    r.status = "cancelled";
    r.version += 1;
    addEntry(r, { type: "status", from: "submitted", to: "cancelled", actor: actorOf(v, role) });
    notify(r, "maintenance.status", v.person.name);
    return project(r, role, v.person.id);
  },

  async updateMaintenanceStatus(session, campId, requestId, input, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role === "household") throw forbidden("Only the assigned crew and coordinators can change the status.");
    checkVersion(r, version);
    const allowed = r.assigneeId ? crewTransitions(r.status) : [];
    if (!allowed.includes(input.to))
      throw conflict(
        "invalid_transition",
        `This request changed while you were working: it's now ${statusLabels[r.status]}. Review and try again.`,
        { status: r.status, statusLabel: statusLabels[r.status] },
      );
    const note = input.note?.trim();
    if ((input.to === "awaiting_parts_or_access" || input.to === "completed") && !note)
      throw problem(422, "note_required", "Check the highlighted fields", undefined, {
        errors: [{ field: "note", code: "note_required", message: "Add a note so the resident knows what's happening." }],
      });
    if ((note ?? "").length > 1000)
      throw validation([{ field: "note", code: "too_long", message: "Keep the note under 1000 characters." }]);
    const uploads = readyUploads(campId, input.photoUploadIds ?? []);
    const from = r.status;
    r.status = input.to;
    if (input.to === "completed") r.completedAt = nowIso();
    for (const [i, { uid, up }] of uploads.entries()) {
      const url = photoUrl(uid, up.fileName, i + r.photos.length);
      r.photos.push({ uploadId: uid, url, thumbUrl: url });
    }
    r.version += 1;
    const entry = addEntry(r, { type: "status", from, to: input.to, ...(note ? { note } : {}), actor: actorOf(v, role) });
    notify(r, "maintenance.status", v.person.name, { statusLabel: statusLabels[r.status] });
    emailMember(r, r.requesterId, "status_change", `${r.reference} is now ${statusLabels[r.status]}`);
    routeEmails(r, "status_change");
    return { request: project(r, role, v.person.id), entry };
  },

  async assignMaintenanceRequest(session, campId, requestId, input, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role !== "coordinator") throw forbidden("Only coordinators with maintenance permissions can assign requests.");
    return assignOne(v, r, input, version);
  },

  async bulkAssignMaintenance(session, campId, input) {
    await delay();
    const v = viewerIn(session, campId);
    if (!v.manage) throw forbidden();
    if (input.items.length > 100) throw validation([{ field: "items", code: "too_many", message: "Assign up to 100 requests at a time." }]);
    const crew = crewRecord(input.assigneeId);
    if (!crew || crew.campId !== campId) throw validation([{ field: "assigneeId", code: "required", message: "Choose a crew member." }]);
    if (!crew.active) throw conflict("assignee_inactive", `${crew.name} is no longer active. Choose another crew member.`);
    const results = input.items.map(({ requestId, version }) => {
      const r = db().requests.find((x) => x.id === requestId && x.campId === campId);
      if (!r) return { requestId, reference: requestId, ok: false, code: "not_found", detail: "This request no longer exists." };
      try {
        assignOne(v, r, { assigneeId: input.assigneeId, note: input.note }, version);
        return { requestId, reference: r.reference, ok: true };
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        const detail =
          error.problem.code === "request_closed"
            ? `${r.reference} was ${r.status === "cancelled" ? "cancelled" : "closed"} by the resident`
            : `${r.reference}: ${error.problem.detail ?? error.problem.title}`;
        return { requestId, reference: r.reference, ok: false, code: error.problem.code, detail };
      }
    });
    return { results };
  },

  async triageMaintenanceRequest(session, campId, requestId, input, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role !== "coordinator") throw forbidden();
    if (CLOSED.includes(r.status)) throw conflict("request_closed", "This request is closed. Reopen it first.");
    checkVersion(r, version);
    const entries: TimelineEntry[] = [];
    const actor = actorOf(v, role);
    if (input.scheduledVisit) {
      const sv = input.scheduledVisit;
      const today = localDateInZone(new Date(), tzOf(campId));
      const errors: { field: string; code: string; message: string }[] = [];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sv.date) || sv.date < today)
        errors.push({ field: "date", code: "in_past", message: "Choose today or a later date." });
      if (!(sv.end > sv.start)) errors.push({ field: "end", code: "before_start", message: "The visit must end after it starts." });
      if (errors.length) throw validation(errors);
    }
    if (input.priority && input.priority !== r.priority) {
      entries.push(addEntry(r, { type: "priority", from: r.priority, to: input.priority, actor }));
      r.priority = input.priority;
    }
    if (input.scheduledVisit !== undefined) {
      r.scheduledVisit = input.scheduledVisit;
      entries.push(
        addEntry(r, {
          type: "schedule",
          to: input.scheduledVisit
            ? `${input.scheduledVisit.date} ${input.scheduledVisit.start}–${input.scheduledVisit.end}`
            : "Not scheduled",
          actor,
        }),
      );
      if (input.scheduledVisit) {
        emailMember(r, r.requesterId, "status_change", `Visit scheduled for ${r.reference}`);
        if (r.assigneeId) emailMember(r, r.assigneeId, "assignment", `Visit scheduled for ${r.reference}`);
      }
    }
    if (input.escalated === false && r.escalated) {
      r.escalated = false;
      entries.push(addEntry(r, { type: "escalation", note: "Escalation cleared.", actor }));
    }
    r.version += 1;
    notify(r, "maintenance.triage", v.person.name);
    return { request: project(r, role, v.person.id), entries };
  },

  async escalateMaintenanceRequest(session, campId, requestId, reason, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role !== "coordinator") throw forbidden();
    if (r.escalated) throw conflict("already_escalated", "This request is already escalated.");
    checkVersion(r, version);
    const text = reason.trim();
    if (text.length < 10 || text.length > 500)
      throw validation([{ field: "reason", code: "length", message: "Say why this needs escalating." }]);
    r.escalated = true;
    r.version += 1;
    const entry = addEntry(r, { type: "escalation", note: text, actor: actorOf(v, role) });
    notify(r, "maintenance.escalated", v.person.name);
    routeEmails(r, "escalation");
    return { request: project(r, role, v.person.id), entry };
  },

  async reopenMaintenanceRequest(session, campId, requestId, reason, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role === "crew") throw forbidden("Crew can't reopen requests.");
    if (r.status !== "completed" && r.status !== "closed")
      throw conflict("invalid_transition", `This request is ${statusLabels[r.status]}, so it can't be reopened.`);
    const until = reopenUntil(r);
    if (role === "household" && (!until || Date.now() > new Date(until).getTime()))
      throw conflict("reopen_window_closed", "You can reopen a request for 14 days after it's completed. Send a new request instead.");
    checkVersion(r, version);
    const text = reason.trim();
    if (text.length < 10 || text.length > 500)
      throw validation([
        {
          field: "reason",
          code: "length",
          message: role === "household" ? "Tell the team what still isn't working." : "Say why the request is being reopened.",
        },
      ]);
    const from = r.status;
    r.status = "reopened";
    r.completedAt = undefined;
    r.version += 1;
    const entry = addEntry(r, { type: "reopen", from, to: "reopened", note: text, actor: actorOf(v, role) });
    notify(r, "maintenance.status", v.person.name, { statusLabel: "Reopened" });
    if (r.assigneeId) emailMember(r, r.assigneeId, "assignment", `${r.reference} was reopened`);
    routeEmails(r, "status_change");
    return { request: project(r, role, v.person.id), entry };
  },

  async confirmMaintenanceResolved(session, campId, requestId, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role !== "household") throw forbidden("Only the household that sent this request can confirm it's fixed.");
    if (r.status !== "completed")
      throw conflict("invalid_transition", `This request is ${statusLabels[r.status]}, so there's nothing to confirm.`);
    checkVersion(r, version);
    r.status = "closed";
    r.version += 1;
    const entry = addEntry(r, {
      type: "status",
      from: "completed",
      to: "closed",
      note: "Confirmed fixed by the household.",
      actor: actorOf(v, role),
    });
    notify(r, "maintenance.status", v.person.name, { statusLabel: "Closed" });
    return { request: project(r, role, v.person.id), entry };
  },

  async closeMaintenanceRequest(session, campId, requestId, note, version) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role !== "coordinator") throw forbidden();
    if (r.status !== "completed") throw conflict("invalid_transition", `This request is ${statusLabels[r.status]}, so it can't be closed.`);
    checkVersion(r, version);
    r.status = "closed";
    r.version += 1;
    const entry = addEntry(r, { type: "status", from: "completed", to: "closed", ...(note ? { note } : {}), actor: actorOf(v, role) });
    notify(r, "maintenance.status", v.person.name, { statusLabel: "Closed" });
    emailMember(r, r.requesterId, "status_change", `${r.reference} is now Closed`);
    return { request: project(r, role, v.person.id), entry };
  },

  async maintenanceMessages(session, campId, requestId, visibility) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (visibility === "internal" && role === "household") throw forbidden("Internal notes are for crew and coordinators.");
    const items = db()
      .messages.filter((m) => m.requestId === r.id && m.visibility === visibility)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    r.readBy[v.person.id] = [...new Set([...(r.readBy[v.person.id] ?? []), ...items.map((m) => m.id)])];
    return { items: items.map(({ requestId: _r, ...m }) => (void _r, m as MaintenanceMessage)), nextCursor: null };
  },

  async sendMaintenanceMessage(session, campId, requestId, input, idempotencyKey) {
    await delay();
    const v = viewerIn(session, campId);
    if (!idempotencyKey) throw problem(400, "idempotency_key_required", "Missing Idempotency-Key", "Send the message again.");
    const { r, role } = findRequest(v, requestId);
    return idem(`msg:${v.person.id}:${idempotencyKey}`, () => {
      if (input.visibility === "internal" && role === "household") throw forbidden("Internal notes are for crew and coordinators.");
      if (CLOSED.includes(r.status)) throw conflict("request_closed", "This request is closed. Reopen it to send a message.");
      const body = input.body.trim();
      if ((!body && !input.attachmentUploadIds.length) || body.length > 4000)
        throw validation([
          {
            field: "body",
            code: "required",
            message: body.length > 4000 ? "Keep the message under 4000 characters." : "Write a message or attach a file.",
          },
        ]);
      const uploads = readyUploads(campId, input.attachmentUploadIds);
      const message: MaintenanceMessage = {
        id: id("msg"),
        visibility: input.visibility,
        body,
        attachments: uploads.map(({ uid, up }, i) => ({
          uploadId: uid,
          url: up.contentType.startsWith("image/")
            ? photoUrl(uid, up.fileName, i)
            : mockUploadUrl(uid).startsWith("data:")
              ? mockUploadUrl(uid)
              : "#",
          name: up.fileName,
          contentType: up.contentType,
          size: up.size,
        })),
        author: { id: v.person.id, name: v.person.name, role: actorOf(v, role).role },
        via: "app",
        createdAt: nowIso(),
      };
      db().messages.push({ ...message, requestId: r.id });
      r.readBy[v.person.id] = [...(r.readBy[v.person.id] ?? []), message.id];
      r.updatedAt = message.createdAt;
      notify(r, "maintenance.message", v.person.name, { visibility: input.visibility, messageId: message.id });
      if (input.visibility === "resident") {
        if (role === "household" && r.assigneeId)
          emailMember(r, r.assigneeId, "message_reply", `New message on ${r.reference} from ${v.person.name.split(" ")[0]}`);
        if (role !== "household") emailMember(r, r.requesterId, "message_reply", `New message on ${r.reference} from the maintenance team`);
      }
      return message;
    });
  },

  async addMaintenancePhotos(session, campId, requestId, photoUploadIds) {
    await delay();
    const v = viewerIn(session, campId);
    const { r, role } = findRequest(v, requestId);
    if (role === "coordinator" && !(v.householdId === r.householdId)) {
      // Coordinators review photos; adding is for the household and the assigned crew.
      throw forbidden("Only the household and the assigned crew can add photos.");
    }
    if (CLOSED.includes(r.status)) throw conflict("request_closed", "This request is closed. Reopen it to add photos.");
    if (r.photos.length + photoUploadIds.length > 12) throw conflict("photo_limit_reached", "A request can have up to 12 photos.");
    const uploads = readyUploads(campId, photoUploadIds);
    for (const [i, { uid, up }] of uploads.entries()) {
      const url = photoUrl(uid, up.fileName, r.photos.length + i);
      r.photos.push({ uploadId: uid, url, thumbUrl: url });
    }
    r.version += 1;
    const entry = addEntry(r, {
      type: "photo",
      note: `${uploads.length} photo${uploads.length === 1 ? "" : "s"} added.`,
      actor: actorOf(v, role),
    });
    notify(r, "maintenance.photos", v.person.name);
    return { photos: r.photos, entry };
  },

  async maintenanceTimeline(session, campId, requestId) {
    await delay();
    const v = viewerIn(session, campId);
    const { r } = findRequest(v, requestId);
    const items = db()
      .timeline.filter((t) => t.requestId === r.id)
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
      .map(({ requestId: _r, ...t }) => (void _r, t));
    return { items, nextCursor: null };
  },

  async maintenanceCrew(session, campId) {
    await delay();
    const v = viewerIn(session, campId);
    if (!v.manage) throw forbidden();
    return db()
      .crew.filter((c) => c.campId === campId)
      .map((c) => {
        const mine = db().requests.filter((r) => r.campId === campId && r.assigneeId === c.id);
        return {
          id: c.id,
          name: c.name,
          active: c.active,
          open: mine.filter((r) => OPEN.includes(r.status)).length,
          inProgress: mine.filter((r) => r.status === "in_progress").length,
          overdue: mine.filter((r) => isOverdue(r)).length,
        };
      });
  },

  // -------------------------------------------------------------------------------------------------------------
  // Routing

  async routingRules(session, campId) {
    await delay();
    manager(session, campId);
    return { items: orderedRules(campId).map(toRule), version: db().ruleOrderVersion.get(campId) ?? 1 };
  },
  async createRoutingRule(session, campId, input) {
    await delay();
    manager(session, campId);
    validateRule(campId, input, false);
    const rule: StoredRule = { id: id("rule"), campId, isDefault: false, version: 1, ...structuredClone(input), name: input.name.trim() };
    db().rules.push(rule);
    db().ruleOrderVersion.set(campId, (db().ruleOrderVersion.get(campId) ?? 1) + 1);
    const ordered = orderedRules(campId);
    return toRule(rule, ordered.indexOf(rule));
  },
  async updateRoutingRule(session, campId, ruleId, input, version) {
    await delay();
    manager(session, campId);
    const rule = db().rules.find((r) => r.id === ruleId && r.campId === campId);
    if (!rule) throw notFound();
    if (rule.version !== version)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this rule. Here's the latest version.");
    const patch: Partial<RoutingRuleInput> = rule.isDefault
      ? {
          recipientIds: input.recipientIds,
          inboxIds: input.inboxIds,
          escalationRecipientIds: input.escalationRecipientIds,
          emailTypes: input.emailTypes,
        }
      : input;
    validateRule(
      campId,
      { ...patch, conditions: patch.conditions ?? (rule.isDefault ? undefined : rule.conditions) },
      rule.isDefault,
      rule.id,
    );
    for (const [k, val] of Object.entries(patch))
      if (val !== undefined) (rule as Record<string, unknown>)[k] = k === "name" ? String(val).trim() : structuredClone(val);
    rule.version += 1;
    return toRule(rule, orderedRules(campId).indexOf(rule));
  },
  async deleteRoutingRule(session, campId, ruleId, version) {
    await delay();
    manager(session, campId);
    const rule = db().rules.find((r) => r.id === ruleId && r.campId === campId);
    if (!rule) throw notFound();
    if (rule.isDefault) throw conflict("default_rule_locked", "The default rule can't be deleted.");
    if (rule.version !== version)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this rule. Review it and try again.");
    db().rules = db().rules.filter((r) => r !== rule);
    db().ruleOrderVersion.set(campId, (db().ruleOrderVersion.get(campId) ?? 1) + 1);
  },
  async reorderRoutingRules(session, campId, ruleIds, version) {
    await delay();
    manager(session, campId);
    const current = db().ruleOrderVersion.get(campId) ?? 1;
    if (version !== current)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed the rule order. Here's the latest order.");
    const rules = db().rules.filter((r) => r.campId === campId);
    if (ruleIds.length !== rules.length || !rules.every((r) => ruleIds.includes(r.id)))
      throw validation([{ field: "ruleIds", code: "mismatch", message: "The rule list is out of date. Refresh and try again." }]);
    const def = rules.find((r) => r.isDefault);
    if (def && ruleIds.at(-1) !== def.id) throw conflict("default_rule_locked", "The default rule always stays last.");
    const others = db().rules.filter((r) => r.campId !== campId);
    db().rules = [...others, ...ruleIds.map((rid) => rules.find((r) => r.id === rid)!)];
    db().ruleOrderVersion.set(campId, current + 1);
    return { items: orderedRules(campId).map(toRule), version: current + 1 };
  },
  async testRoutingMatch(session, campId, input) {
    await delay();
    manager(session, campId);
    const rule = matchRule(campId, input);
    return {
      rule: { id: rule.id, name: rule.isDefault ? "Default" : rule.name },
      recipients: rule.recipientIds
        .map((rid) => db().recipients.find((x) => x.id === rid))
        .filter((x): x is StoredRecipient => Boolean(x))
        .map((x) => ({ id: x.id, name: x.name, email: x.email, status: x.status, willSend: x.status === "verified" })),
      inboxes: rule.inboxIds
        .map((iid) => db().inboxes.find((x) => x.id === iid))
        .filter((x): x is StoredInbox => Boolean(x))
        .map((x) => ({ id: x.id, name: x.name, email: x.email, status: x.status, willSend: x.status === "verified" })),
    };
  },
  async sendRoutingTestEmail(session, campId, ruleId) {
    await delay();
    manager(session, campId);
    const rule = db().rules.find((r) => r.id === ruleId && r.campId === campId);
    if (!rule) throw notFound();
    const targets: { t: StoredRecipient; kind: "recipient" | "inbox" }[] = [
      ...rule.recipientIds.flatMap((rid) => {
        const t = db().recipients.find((x) => x.id === rid);
        return t ? [{ t, kind: "recipient" as const }] : [];
      }),
      ...rule.inboxIds.flatMap((iid) => {
        const t = db().inboxes.find((x) => x.id === iid);
        return t ? [{ t, kind: "inbox" as const }] : [];
      }),
    ];
    const verified = targets.filter((x) => x.t.status === "verified");
    if (!verified.length) throw conflict("no_verified_recipients", "This rule has no verified recipients yet. Verify an address first.");
    const deliveryIds = verified.map(
      (x) =>
        logDelivery({
          campId,
          recipient: { id: x.t.id, email: x.t.email, kind: x.kind },
          ruleId: rule.id,
          type: "test",
          subject: `Test email from rule ${rule.isDefault ? "Default" : rule.name}`,
        }).id,
    );
    const skipped = targets
      .filter((x) => x.t.status !== "verified")
      .map((x) => ({ id: x.t.id, reason: (x.t.status === "disabled" ? "disabled" : "unverified") as "unverified" | "disabled" }));
    return { deliveryIds, skipped };
  },
  async routingRecipients(session, campId) {
    await delay();
    manager(session, campId);
    const items = db()
      .recipients.filter((x) => x.campId === campId)
      .map(toRecipient);
    return { items, nextCursor: null, total: items.length };
  },
  async createRoutingRecipient(session, campId, input) {
    await delay();
    manager(session, campId);
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    const errors: { field: string; code: string; message: string }[] = [];
    if (name.length < 2 || name.length > 80) errors.push({ field: "name", code: "length", message: "Enter the recipient's name." });
    if (!EMAIL.test(email) || email.length > 254)
      errors.push({ field: "email", code: "invalid", message: "Enter a valid email address, like name@example.com." });
    if (errors.length) throw validation(errors);
    if (db().recipients.some((x) => x.campId === campId && x.email === email))
      throw problem(409, "duplicate", "Conflict", "This address is already a recipient.", {
        errors: [{ field: "email", code: "duplicate", message: "This address is already a recipient." }],
      });
    const rec: StoredRecipient = { id: id("rcp"), campId, name, email, status: "pending_verification", version: 1 };
    db().recipients.push(rec);
    verificationEmail(campId, rec, "recipient");
    return toRecipient(rec);
  },
  async updateRoutingRecipient(session, campId, recipientId, input, version) {
    await delay();
    manager(session, campId);
    const rec = db().recipients.find((x) => x.id === recipientId && x.campId === campId);
    if (!rec) throw notFound();
    if (rec.version !== version)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this recipient. Here's the latest version.");
    if (input.name !== undefined) {
      if (input.name.trim().length < 2 || input.name.trim().length > 80)
        throw validation([{ field: "name", code: "length", message: "Enter the recipient's name." }]);
      rec.name = input.name.trim();
    }
    if (input.disabled === true && rec.status !== "disabled") {
      guardDefaultRecipient(campId, rec.id);
      db().previousStatus.set(rec.id, rec.status);
      rec.status = "disabled";
    } else if (input.disabled === false && rec.status === "disabled") {
      rec.status = db().previousStatus.get(rec.id) ?? "pending_verification";
    }
    rec.version += 1;
    return toRecipient(rec);
  },
  async deleteRoutingRecipient(session, campId, recipientId, version) {
    await delay();
    manager(session, campId);
    const rec = db().recipients.find((x) => x.id === recipientId && x.campId === campId);
    if (!rec) throw notFound();
    if (rec.version !== version)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this recipient. Review it and try again.");
    guardDefaultRecipient(campId, rec.id);
    db().recipients = db().recipients.filter((x) => x !== rec);
    for (const rule of db().rules.filter((r) => r.campId === campId)) {
      rule.recipientIds = rule.recipientIds.filter((x) => x !== rec.id);
      rule.escalationRecipientIds = rule.escalationRecipientIds.filter((x) => x !== rec.id);
    }
  },
  async resendRecipientVerification(session, campId, recipientId) {
    await delay();
    manager(session, campId);
    const rec = db().recipients.find((x) => x.id === recipientId && x.campId === campId);
    if (!rec) throw notFound();
    if (rec.status === "verified") throw conflict("already_verified", "This address is already verified.");
    checkVerifyRate(rec.id);
    if (rec.status === "bounced") rec.status = "pending_verification";
    verificationEmail(campId, rec, "recipient");
  },
  async routingInboxes(session, campId) {
    await delay();
    manager(session, campId);
    const items = db()
      .inboxes.filter((x) => x.campId === campId)
      .map(toInbox);
    return { items, nextCursor: null, total: items.length };
  },
  async createRoutingInbox(session, campId, input) {
    await delay();
    manager(session, campId);
    const label = input.label.trim();
    const email = input.email.trim().toLowerCase();
    const errors: { field: string; code: string; message: string }[] = [];
    if (label.length < 2 || label.length > 60)
      errors.push({ field: "label", code: "length", message: "Name the inbox, for example Maintenance desk." });
    if (!EMAIL.test(email) || email.length > 254)
      errors.push({ field: "email", code: "invalid", message: "Enter a valid email address, like name@example.com." });
    if (errors.length) throw validation(errors);
    if (db().inboxes.some((x) => x.campId === campId && x.email === email))
      throw problem(409, "duplicate", "Conflict", "This address is already a shared inbox.", {
        errors: [{ field: "email", code: "duplicate", message: "This address is already a shared inbox." }],
      });
    const box: StoredInbox = {
      id: id("inb"),
      campId,
      name: label,
      email,
      status: "pending_verification",
      useAsReplyTo: input.useAsReplyTo,
      version: 1,
    };
    db().inboxes.push(box);
    verificationEmail(campId, box, "inbox");
    return toInbox(box);
  },
  async updateRoutingInbox(session, campId, inboxId, input, version) {
    await delay();
    manager(session, campId);
    const box = db().inboxes.find((x) => x.id === inboxId && x.campId === campId);
    if (!box) throw notFound();
    if (box.version !== version)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this inbox. Here's the latest version.");
    if (input.label !== undefined) box.name = input.label.trim();
    if (input.useAsReplyTo !== undefined) box.useAsReplyTo = input.useAsReplyTo;
    if (input.disabled === true && box.status !== "disabled") {
      guardDefaultRecipient(campId, box.id);
      db().previousStatus.set(box.id, box.status);
      box.status = "disabled";
    } else if (input.disabled === false && box.status === "disabled") {
      box.status = db().previousStatus.get(box.id) ?? "pending_verification";
    }
    box.version += 1;
    return toInbox(box);
  },
  async deleteRoutingInbox(session, campId, inboxId, version) {
    await delay();
    manager(session, campId);
    const box = db().inboxes.find((x) => x.id === inboxId && x.campId === campId);
    if (!box) throw notFound();
    if (box.version !== version)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this inbox. Review it and try again.");
    guardDefaultRecipient(campId, box.id);
    db().inboxes = db().inboxes.filter((x) => x !== box);
    for (const rule of db().rules.filter((r) => r.campId === campId)) rule.inboxIds = rule.inboxIds.filter((x) => x !== box.id);
  },
  async resendInboxVerification(session, campId, inboxId) {
    await delay();
    manager(session, campId);
    const box = db().inboxes.find((x) => x.id === inboxId && x.campId === campId);
    if (!box) throw notFound();
    if (box.status === "verified") throw conflict("already_verified", "This address is already verified.");
    checkVerifyRate(box.id);
    if (box.status === "bounced") box.status = "pending_verification";
    verificationEmail(campId, box, "inbox");
  },
  async routingDeliveries(session, campId, query = {}) {
    await delay();
    manager(session, campId);
    const now = Date.now();
    let rows = db()
      .deliveries.filter((d) => d.campId === campId)
      .map((d): Delivery => {
        const r = d.requestId ? db().requests.find((x) => x.id === d.requestId) : undefined;
        const rule = d.ruleId ? db().rules.find((x) => x.id === d.ruleId) : undefined;
        return {
          id: d.id,
          createdAt: d.createdAt,
          ...(r ? { request: { id: r.id, reference: r.reference } } : {}),
          recipient: d.recipient,
          ...(rule ? { rule: { id: rule.id, name: rule.isDefault ? "Default" : rule.name } } : {}),
          type: d.type,
          subject: d.subject,
          status: deliveryStatus(d, now),
          ...(d.error && deliveryStatus(d, now) === d.outcome ? { error: d.error } : {}),
          ...(d.linkToken ? { previewLink: `/m/${d.linkToken}` } : {}),
        };
      });
    if (query.status) rows = rows.filter((d) => d.status === query.status);
    if (query.type) rows = rows.filter((d) => d.type === query.type);
    if (query.recipientId) rows = rows.filter((d) => d.recipient.id === query.recipientId);
    if (query.requestId) rows = rows.filter((d) => d.request?.id === query.requestId);
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const limit = query.limit ?? 25;
    const offset = Number(query.cursor ?? 0) || 0;
    return {
      items: rows.slice(offset, offset + limit),
      nextCursor: offset + limit < rows.length ? String(offset + limit) : null,
      total: rows.length,
    };
  },
  async retryRoutingDelivery(session, campId, deliveryId) {
    await delay();
    manager(session, campId);
    const d = db().deliveries.find((x) => x.id === deliveryId && x.campId === campId);
    if (!d) throw notFound();
    const status = deliveryStatus(d);
    if (status !== "failed" && status !== "bounced") throw conflict("not_retryable", "Only failed or bounced emails can be retried.");
    const target =
      d.recipient.kind === "recipient"
        ? db().recipients.find((x) => x.id === d.recipient.id)
        : d.recipient.kind === "inbox"
          ? db().inboxes.find((x) => x.id === d.recipient.id)
          : undefined;
    if (d.recipient.kind !== "member" && target?.status !== "verified")
      throw conflict("recipient_unverified", "This recipient isn't verified, so we can't send to them. Resend verification first.");
    const row = logDelivery({
      campId,
      requestId: d.requestId,
      recipient: d.recipient,
      ruleId: d.ruleId,
      type: d.type,
      subject: d.subject,
      linkToken: d.linkToken,
      outcome: "delivered",
    });
    return { deliveryId: row.id };
  },
  async routingInbound(session, campId) {
    await delay();
    manager(session, campId);
    const items = db()
      .inbound.filter((x) => x.campId === campId)
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .map(({ campId: _c, ...x }) => (void _c, x));
    return { items, nextCursor: null, total: items.length };
  },

  // -------------------------------------------------------------------------------------------------------------
  // Public deep links (MNT-08). Tokens never appear in logs or responses beyond the caller's own link.

  async maintenanceLink(session, token) {
    await delay();
    const link = findLink(token);
    const camp = store().camps.find((c) => c.id === link.campId)!;
    const campInfo = { name: camp.name, slug: camp.slug, initials: camp.initials, brandColor: camp.brandColor };
    const base = { kind: link.kind, camp: campInfo, audience: link.audience, expiresAt: link.expiresAt };
    if (link.kind === "recipient_verification") {
      if (link.usedAt)
        throw conflict("link_used", "This address is already confirmed. You don't need to do anything else.", { kind: link.kind });
      return { ...base, email: maskEmail(link.email) };
    }
    const r = db().requests.find((x) => x.id === link.requestId)!;
    if (link.audience === "external") return { ...base, request: externalSummary(r, link) };
    const person = signedInPerson(session);
    if (!person) return { ...base, signInReference: r.reference };
    try {
      const v = viewerIn(session, link.campId);
      if (!roleFor(v, r)) throw forbidden();
    } catch {
      throw forbidden("This link isn't for your account. Sign in with the account the email was sent to.");
    }
    return { ...base, redirect: { campSlug: camp.slug, requestId: r.id } };
  },
  async acknowledgeMaintenanceLink(_session, token) {
    await delay();
    const link = findLink(token);
    if (link.kind !== "request_link" || link.audience !== "external") throw forbidden("This link can't acknowledge a request.");
    if (link.acknowledgedAt)
      throw conflict("already_acknowledged", "This request was already acknowledged.", {
        acknowledgedAt: link.acknowledgedAt,
        by: link.acknowledgedBy,
      });
    link.acknowledgedAt = nowIso();
    link.acknowledgedBy = link.email;
    return { acknowledgedAt: link.acknowledgedAt };
  },
  async confirmMaintenanceLink(_session, token) {
    await delay();
    const link = findLink(token);
    if (link.kind !== "recipient_verification") throw forbidden("This link isn't a verification link.");
    if (link.usedAt)
      throw conflict("link_used", "This address is already confirmed. You don't need to do anything else.", { kind: link.kind });
    const target = link.recipientId
      ? db().recipients.find((x) => x.id === link.recipientId)
      : db().inboxes.find((x) => x.id === link.inboxId);
    if (target) {
      target.status = "verified";
      target.version += 1;
    }
    link.usedAt = nowIso();
    return { email: maskEmail(link.email), camp: { name: store().camps.find((c) => c.id === link.campId)?.name ?? "your camp" } };
  },
};

function assignOne(v: Viewer, r: StoredRequest, input: { assigneeId: string | null; note?: string }, version: number) {
  if (DONE.includes(r.status)) throw conflict("request_closed", "This request is closed, so it can't be assigned.");
  checkVersion(r, version);
  if ((input.note ?? "").length > 500)
    throw validation([{ field: "note", code: "too_long", message: "Keep the note under 500 characters." }]);
  const actor = actorOf(v, "coordinator");
  if (input.assigneeId === null) {
    const from = r.status;
    r.assigneeId = null;
    if (r.status === "assigned" || r.status === "reopened") r.status = "submitted";
    r.version += 1;
    const entry = addEntry(r, { type: "assignment", to: "Not assigned", actor });
    if (from !== r.status) addEntry(r, { type: "status", from, to: r.status, actor });
    notify(r, "maintenance.assignment", v.person.name, { assigneeId: null });
    return { request: project(r, "coordinator", v.person.id), entry };
  }
  const crew = crewRecord(input.assigneeId);
  if (!crew || crew.campId !== r.campId) throw validation([{ field: "assigneeId", code: "required", message: "Choose a crew member." }]);
  if (!crew.active) throw conflict("assignee_inactive", `${crew.name} is no longer active. Choose another crew member.`);
  const from = r.status;
  r.assigneeId = crew.id;
  if (r.status === "submitted") r.status = "assigned";
  r.version += 1;
  const entry = addEntry(r, { type: "assignment", to: crew.name, ...(input.note?.trim() ? { note: input.note.trim() } : {}), actor });
  if (from !== r.status) addEntry(r, { type: "status", from, to: r.status, actor });
  notify(r, "maintenance.assignment", v.person.name, { assigneeId: crew.id, statusLabel: statusLabels[r.status] });
  emailMember(r, crew.id, "assignment", `New job assigned: ${r.reference}`);
  emailMember(r, r.requesterId, "status_change", `${r.reference} is now ${statusLabels[r.status]}`);
  routeEmails(r, "status_change");
  return { request: project(r, "coordinator", v.person.id), entry };
}

function findLink(token: string): StoredLink {
  const link = db().links.find((l) => l.token === token);
  if (!link) throw notFound();
  if (new Date(link.expiresAt).getTime() < Date.now())
    throw problem(
      410,
      "link_expired",
      "Link expired",
      link.kind === "recipient_verification" ? "This verification link has expired." : "This link has expired.",
      { current: { kind: link.kind } },
    );
  return link;
}

function signedInPerson(session: Session) {
  const pid = session.token?.startsWith("mock.") ? session.token.slice(5) : null;
  return pid ? store().people.find((p) => p.id === pid) : undefined;
}

function externalSummary(r: StoredRequest, link: StoredLink) {
  const area = r.location.areaId ? findArea(r.campId, r.location.areaId) : undefined;
  return {
    reference: r.reference,
    category: findCategory(r.campId, r.categoryId)?.name ?? "General",
    location:
      r.location.type === "house"
        ? { type: "house" as const, houseNumber: r.houseNumber }
        : { type: "common" as const, areaName: area?.name },
    urgency: r.urgency,
    status: r.status,
    description: r.description,
    createdAt: r.createdAt,
    ...(link.acknowledgedAt ? { acknowledgedAt: link.acknowledgedAt } : {}),
    acknowledgedByYou: Boolean(link.acknowledgedAt),
  };
}
