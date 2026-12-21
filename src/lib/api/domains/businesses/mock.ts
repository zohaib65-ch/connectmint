// Standalone BusinessConnect mock (M4). Businesses, locations, members (with onboarding, training, documents, leave
// and performance), role grids, tasks, clients, bookings, shifts, client invoices, messages and the business
// subscription live in their own domain store. Every business-scoped call answers 404 to non-members, so one
// business's records never reach another business's members (each workspace keeps its own data and permissions).

import "server-only";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { defineDomainStore, delay, personFrom } from "../../mock/core";
import { store } from "../../mock/store";
import {
  businessPlanCatalog,
  defaultBusinessPermissions,
  ONBOARDING_TEMPLATE,
  seedBookingPattern,
  seedBusinesses,
  seedClients,
  seedDocuments,
  seedGoals,
  seedLastRead,
  seedLeave,
  seedLocations,
  seedMembers,
  seedMessages,
  seedCheckInCodes,
  seedLateClockIns,
  seedOnboardingDone,
  seedProjects,
  seedRecurring,
  seedReviews,
  seedRichMessages,
  seedScheduleHistory,
  seedScheduleRules,
  seedTimesheetStatus,
  seedServices,
  seedTasks,
  seedThreads,
  seedTraining,
  SHIFT_DAYS_AHEAD,
  SHIFT_DAYS_BACK,
} from "@/demo-data/businesses";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import type { Invoice } from "../billing/types";
import { hcDb } from "../home-connect/mock-shared";
import { householdsDb } from "../households/mock";
import type { BusinessesApi } from "./contract";
import { buildSales, businessSalesMock, clientInvoices, dashboardSales, invoiceStatusOf, invoiceTotalMinor, jobOfBooking, paidInvoiceMinor, toClient, toInvoice, visibleInvoices } from "./mock-sales";
import { buildOps, businessOpsMock, dashboardOps } from "./mock-ops";
import { businessWorkMock, dashboardWork } from "./mock-work";
import type {
  BusinessAlert,
  BusinessBooking,
  BusinessClient,
  BusinessDashboard,
  BusinessFeature,
  BusinessLimits,
  BusinessLocation,
  BusinessMember,
  BusinessModule,
  BusinessPermission,
  BusinessPlanKey,
  BusinessPlanOption,
  BusinessRole,
  BusinessShift,
  BusinessSubscription,
  BusinessTask,
  BusinessAttachment,
  BusinessThread,
  BusinessThreadKind,
  RecurrenceRule,
  ScheduleChange,
  EmploymentKind,
  LeaveRequest,
  LocationInput,
  MemberDocument,
  MemberStatus,
  OnboardingItem,
  PerformanceGoal,
  PerformanceReview,
  TrainingRecord,
  Workspace,
} from "./types";

const ALL: BusinessPermission[] = defaultBusinessPermissions.owner;
const ROLE_ORDER: BusinessRole[] = ["owner", "admin", "manager", "finance", "employee", "contractor", "customer"];
const PLAN_ORDER: BusinessPlanKey[] = ["starter", "team", "pro", "enterprise"];
/** Never granted to another role from the grid. */
const OWNER_ONLY: BusinessPermission[] = ["billing.manage"];
const MODULES: BusinessModule[] = ["tasks", "clients", "bookings", "messaging", "scheduling", "timesheets", "invoicing", "reports", "inventory", "automation", "ai"];
export const ALL_LOCATIONS_ROLES: BusinessRole[] = ["owner", "admin", "finance"];
const featureName: Record<BusinessFeature, string> = {
  tasks: "Tasks",
  clients: "Clients",
  bookings: "Bookings",
  messaging: "Messaging",
  scheduling: "Scheduling",
  timesheets: "Timesheets",
  invoicing: "Invoicing",
  reports: "Reports",
  inventory: "Inventory",
  automation: "Automation",
  ai: "AI",
  multi_manager: "Several managers per location",
  advanced_permissions: "Custom role permissions",
  integrations: "Integrations",
  consolidated_reporting: "Consolidated reporting",
};
const RETENTION_DAYS = 365;

type StoredBusiness = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  timeZone: string;
  currency: string;
  createdOn: string;
  sub: Omit<BusinessSubscription, "limits" | "price">;
  modules: BusinessModule[];
  /** Modules switched off by a downgrade; switched back on when a plan includes them again. */
  modulesBeforeDowngrade?: BusinessModule[];
  version: number;
};
export type StoredLocation = { id: string; businessId: string; name: string; address: string; city: string; timeZone: string; order: number; qrRequired?: boolean; version: number };
export type StoredMember = {
  id: string;
  businessId: string;
  personId?: string;
  name: string;
  email: string;
  phone?: string;
  jobTitle: string;
  role: BusinessRole;
  employment: EmploymentKind;
  status: MemberStatus;
  locationIds: string[];
  startDate: string;
  clientId?: string;
  emergencyContact?: string;
  onboarding: OnboardingItem[];
  training: TrainingRecord[];
  documents: MemberDocument[];
  reviews: PerformanceReview[];
  goals: PerformanceGoal[];
  version: number;
};
export type StoredLeave = Omit<LeaveRequest, "memberName"> & { businessId: string };
type StoredTask = Omit<BusinessTask, "assignee" | "projectName"> & { businessId: string; assigneeId?: string };
export type StoredProject = { id: string; businessId: string; name: string; description?: string; locationId: string; clientId?: string; leadId?: string; dueOn?: string; status: "active" | "on_hold" | "done"; version: number };
export type StoredRecurring = {
  id: string;
  businessId: string;
  title: string;
  locationId: string;
  assigneeId?: string;
  items: string[];
  repeat: RecurrenceRule;
  requiresApproval: boolean;
  active: boolean;
  nextDueOn: string;
  version: number;
};
export type StoredEntry = { id: string; businessId: string; memberId: string; locationId: string; shiftId?: string; clockIn: string; clockOut?: string; method: "app" | "qr" | "manager"; breakMinutes: number };
export type StoredTimesheet = { businessId: string; memberId: string; weekStart: string; status: "open" | "submitted" | "approved" | "rejected"; decision?: { by: string; on: string; note?: string }; version: number };
export type StoredSwap = { id: string; businessId: string; shiftId: string; fromId: string; toId?: string; reason?: string; status: "pending" | "approved" | "declined" | "cancelled"; requestedAt: string; decision?: { by: string; on: string; note?: string }; version: number };
export type StoredChange = { id: string; businessId: string; locationId?: string; at: string; by: string; kind: ScheduleChange["kind"]; summary: string };
export type StoredPoll = { id: string; question: string; options: { id: string; label: string }[]; multiple: boolean; closed: boolean; votes: Map<string, string[]> };
export type StoredClient = Omit<BusinessClient, "bookings" | "lifetimeMinor" | "portal" | "followUps" | "balanceMinor"> & { businessId: string };
export type StoredBooking = Omit<BusinessBooking, "clientName" | "staff" | "price"> & { businessId: string; staffId?: string; priceMinor: number };
export type StoredShift = { id: string; businessId: string; memberId: string; locationId: string; start: string; end: string; note?: string; version: number };
export type StoredThread = { id: string; businessId: string; title: string; kind: BusinessThreadKind; description?: string; locationId?: string; memberIds: string[]; createdBy?: string };
export type StoredMessage = {
  id: string;
  threadId: string;
  fromId: string;
  body: string;
  at: string;
  editedAt?: string;
  deleted?: boolean;
  replyToId?: string;
  attachments: BusinessAttachment[];
  pollId?: string;
  /** emoji → member ids */
  reactions: Map<string, Set<string>>;
};

export const todayIn = (tz: string, now = Date.now()) => localDateInZone(new Date(now), tz);
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
/** The Monday on or before a date (weeks run Monday to Sunday). */
export const weekStartOf = (date: string) => addDaysToLocalDate(date, -((weekday(date) + 6) % 7));
/** The first due date on or after `from` for a recurrence. */
export function nextDue(rule: RecurrenceRule, from: string): string {
  for (let i = 0; i < 62; i++) {
    const d = addDaysToLocalDate(from, i);
    if (rule.every === "day") return d;
    if (rule.every === "week" && (rule.weekdays ?? [1]).includes(weekday(d))) return d;
    if (rule.every === "month" && Number(d.slice(8, 10)) === (rule.dayOfMonth ?? 1)) return d;
  }
  return from;
}
const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
export const has = (s: string | undefined) => Boolean(s && s.trim());
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

function build() {
  const now = Date.now();
  const businesses = new Map<string, StoredBusiness>();
  const platformInvoices: (Invoice & { businessId: string })[] = [];
  for (const b of seedBusinesses) {
    const today = todayIn(b.timeZone, now);
    businesses.set(b.id, {
      id: b.id,
      slug: b.slug,
      name: b.name,
      industry: b.industry,
      timeZone: b.timeZone,
      currency: b.currency,
      createdOn: addDaysToLocalDate(today, b.createdD),
      sub: {
        plan: b.plan,
        status: b.status,
        interval: b.interval,
        renewsOn: b.renewsD !== undefined ? addDaysToLocalDate(today, b.renewsD) : undefined,
        trialEndsOn: b.trialEndsD !== undefined ? addDaysToLocalDate(today, b.trialEndsD) : undefined,
        paymentMethod: b.card,
        version: 1,
      },
      modules: [...b.modules],
      version: 1,
    });
    const cat = businessPlanCatalog.find((p) => p.key === b.plan)!;
    for (let i = 0; i < b.invoices; i++) {
      const to = addDaysToLocalDate(today, -i * 30 - 18);
      const n = b.invoices - i;
      platformInvoices.push({
        id: `binv_${b.id}_${n}`,
        businessId: b.id,
        number: `BC-${b.id.slice(4, 8).toUpperCase()}-${1000 + n}`,
        issuedOn: to,
        periodFrom: addDaysToLocalDate(to, -30),
        periodTo: to,
        amount: { amountMinor: b.interval === "annual" ? cat.annualMinor : cat.monthlyMinor, currency: b.currency },
        status: "paid",
        pdfUrl: "/mock/admin/invoice-sample.pdf",
        description: `${cat.name}, ${b.interval}`,
      });
    }
  }
  const tzOf = (businessId: string) => businesses.get(businessId)!.timeZone;
  const dayOf = (businessId: string, d: number) => addDaysToLocalDate(todayIn(tzOf(businessId), now), d);

  const locations = new Map<string, StoredLocation>();
  seedLocations.forEach((l, i) => locations.set(l.id, { ...l, order: i, version: 1 }));

  const members = new Map<string, StoredMember>();
  for (const m of seedMembers) {
    const done = seedOnboardingDone[m.id];
    const start = dayOf(m.businessId, m.startD);
    members.set(m.id, {
      id: m.id,
      businessId: m.businessId,
      personId: m.personId,
      name: m.name,
      email: m.email,
      phone: m.phone,
      jobTitle: m.jobTitle,
      role: m.role,
      employment: m.employment,
      status: m.status,
      locationIds: [...m.locationIds],
      startDate: start,
      clientId: m.clientId,
      emergencyContact: m.emergencyContact,
      onboarding:
        m.role === "customer"
          ? []
          : ONBOARDING_TEMPLATE.map((label, i) => {
              const isDone = done ? done.includes(i) : true;
              return { id: `ob_${m.id}_${i}`, label, done: isDone, doneOn: isDone ? (done ? dayOf(m.businessId, -2 - i) : start) : undefined };
            }),
      training: seedTraining
        .filter((t) => t.memberId === m.id)
        .map((t, i) => ({
          id: `tr_${m.id}_${i}`,
          course: t.course,
          status: t.status,
          dueOn: t.dueD !== undefined ? dayOf(m.businessId, t.dueD) : undefined,
          completedOn: t.completedD !== undefined ? dayOf(m.businessId, t.completedD) : undefined,
        })),
      documents: seedDocuments
        .filter((d) => d.memberId === m.id)
        .map((d, i) => ({ id: `doc_${m.id}_${i}`, name: d.name, kind: d.kind, uploadedOn: dayOf(m.businessId, d.d), expiresOn: d.expiresD !== undefined ? dayOf(m.businessId, d.expiresD) : undefined, url: "/mock/admin/invoice-sample.pdf" })),
      reviews: seedReviews.filter((r) => r.memberId === m.id).map((r, i) => ({ id: `rv_${m.id}_${i}`, period: r.period, rating: r.rating, summary: r.summary, reviewer: r.reviewer, on: dayOf(m.businessId, r.d) })),
      goals: seedGoals.filter((g) => g.memberId === m.id).map((g, i) => ({ id: `gl_${m.id}_${i}`, title: g.title, progress: g.progress, dueOn: g.dueD !== undefined ? dayOf(m.businessId, g.dueD) : undefined })),
      version: 1,
    });
  }

  const leave = new Map<string, StoredLeave>();
  for (const l of seedLeave) {
    const m = members.get(l.memberId)!;
    const from = dayOf(m.businessId, l.fromD);
    const to = dayOf(m.businessId, l.toD);
    leave.set(l.id, { id: l.id, businessId: m.businessId, memberId: l.memberId, kind: l.kind, from, to, days: l.toD - l.fromD + 1, status: l.status, note: l.note, decidedBy: l.status === "pending" ? undefined : "Claire Dubois", version: 1 });
  }

  const rolePerms = new Map<string, BusinessPermission[]>();

  const tasks = new Map<string, StoredTask>();
  const memberLabel = (id?: string) => (id ? members.get(id)?.name : undefined);
  for (const t of seedTasks)
    tasks.set(t.id, {
      id: t.id,
      businessId: t.businessId,
      title: t.title,
      description: t.description,
      locationId: t.locationId,
      assigneeId: t.assigneeId,
      dueOn: t.dueD !== undefined ? dayOf(t.businessId, t.dueD) : undefined,
      priority: t.priority,
      status: t.status,
      clientId: t.clientId,
      projectId: t.projectId,
      checklist: (t.checklist ?? []).map((label, i) => (label.startsWith("x ") ? { id: `ci_${t.id}_${i}`, label: label.slice(2), done: true, doneBy: memberLabel(t.assigneeId) } : { id: `ci_${t.id}_${i}`, label, done: false })),
      requiresApproval: Boolean(t.requiresApproval),
      review: t.returned ? { by: t.returned[0], on: dayOf(t.businessId, -1), outcome: "returned", note: t.returned[1] } : undefined,
      version: 1,
    });

  const projects = new Map<string, StoredProject>();
  for (const pj of seedProjects) projects.set(pj.id, { id: pj.id, businessId: pj.businessId, name: pj.name, description: pj.description, locationId: pj.locationId, clientId: pj.clientId, leadId: pj.leadId, dueOn: dayOf(pj.businessId, pj.dueD), status: pj.status, version: 1 });

  // Recurring checklists: the run for each due date up to today is a task (earlier runs done, today's open).
  const recurring = new Map<string, StoredRecurring>();
  for (const r of seedRecurring) {
    const repeat: RecurrenceRule = { every: r.every, weekdays: r.weekdays, dayOfMonth: r.dayOfMonth };
    const today = dayOf(r.businessId, 0);
    let due = nextDue(repeat, addDaysToLocalDate(today, -6));
    if (r.active)
      while (due <= today) {
        const id = `tk_${r.id}_${due}`;
        const past = due < today;
        tasks.set(id, {
          id,
          businessId: r.businessId,
          title: r.title,
          locationId: r.locationId,
          assigneeId: r.assigneeId,
          dueOn: due,
          priority: "normal",
          status: past ? "done" : "open",
          recurringId: r.id,
          checklist: r.items.map((label, i) => ({ id: `ci_${id}_${i}`, label, done: past, doneBy: past ? memberLabel(r.assigneeId) : undefined })),
          requiresApproval: r.requiresApproval,
          version: 1,
        });
        due = nextDue(repeat, addDaysToLocalDate(due, 1));
      }
    recurring.set(r.id, { id: r.id, businessId: r.businessId, title: r.title, locationId: r.locationId, assigneeId: r.assigneeId, items: [...r.items], repeat, requiresApproval: r.requiresApproval, active: r.active, nextDueOn: r.active ? due : nextDue(repeat, today), version: 1 });
  }

  const clients = new Map<string, StoredClient>();
  for (const c of seedClients) clients.set(c.id, { ...c, version: 1 });

  const bookings = new Map<string, StoredBooking>();
  seedBookingPattern.forEach(([d, hour, clientId, svc, staffId, override], i) => {
    const c = clients.get(clientId)!;
    const service = seedServices[c.businessId]![svc]!;
    const date = dayOf(c.businessId, d);
    const tz = tzOf(c.businessId);
    const start = zonedToUtc(date, hhmm(hour), tz);
    const end = new Date(new Date(start).getTime() + service.minutes * 60_000).toISOString();
    bookings.set(`bk_${i + 1}`, {
      id: `bk_${i + 1}`,
      businessId: c.businessId,
      clientId,
      service: service.name,
      locationId: c.locationId,
      start,
      end,
      staffId: staffId ?? undefined,
      status: override ?? (d < 0 ? "completed" : "confirmed"),
      priceMinor: service.priceMinor,
      version: 1,
    });
  });

  // Shifts: full time Mon–Fri, part time Mon/Wed/Fri, contractors Tue/Thu mornings. Approved leave removes the shift.
  const shifts: StoredShift[] = [];
  for (const m of members.values()) {
    if (!["manager", "employee", "contractor"].includes(m.role) || m.status === "invited" || m.status === "ended") continue;
    const tz = tzOf(m.businessId);
    for (let d = -SHIFT_DAYS_BACK; d <= SHIFT_DAYS_AHEAD; d++) {
      const date = dayOf(m.businessId, d);
      const wd = weekday(date);
      const works = m.employment === "contract" ? wd === 2 || wd === 4 : m.employment === "part_time" ? wd === 1 || wd === 3 || wd === 5 : wd >= 1 && wd <= 5;
      if (!works) continue;
      if ([...leave.values()].some((l) => l.memberId === m.id && l.status === "approved" && l.from <= date && l.to >= date)) continue;
      const [from, to] = m.employment === "contract" ? [9, 13] : m.role === "manager" ? [8, 17] : [8, 16];
      shifts.push({ id: `sh_${m.id}_${d}`, businessId: m.businessId, memberId: m.id, locationId: m.locationIds[(d + 20) % m.locationIds.length]!, start: zonedToUtc(date, hhmm(from), tz), end: zonedToUtc(date, hhmm(to), tz), version: 1 });
    }
  }

  // Clock-ins for every shift that has started (mostly by QR at the site). Sofia and Tomás haven't clocked in to
  // today's shift yet, so the demo can do it; seeded late arrivals show in timesheets.
  const entries: StoredEntry[] = [];
  for (const sh of shifts) {
    const startMs = Date.parse(sh.start);
    if (startMs > now) continue;
    const endMs = Date.parse(sh.end);
    const ongoing = endMs > now;
    if (ongoing && (sh.memberId === "m_hp_sofia" || sh.memberId === "m_hp_tomas")) continue;
    const dOff = Math.round((Date.parse(`${localDateInZone(new Date(startMs), tzOf(sh.businessId))}T12:00:00Z`) - Date.parse(`${todayIn(tzOf(sh.businessId), now)}T12:00:00Z`)) / 86_400_000);
    const late = seedLateClockIns.find(([m, d]) => m === sh.memberId && d === dOff)?.[2];
    const jitter = late ?? ((sh.id.length * 7 + dOff * 3) % 9) - 5;
    entries.push({
      id: `te_${sh.id}`,
      businessId: sh.businessId,
      memberId: sh.memberId,
      locationId: sh.locationId,
      shiftId: sh.id,
      clockIn: new Date(startMs + jitter * 60_000).toISOString(),
      clockOut: ongoing ? undefined : new Date(endMs + (((dOff * 5) % 7) + 2) * 60_000).toISOString(),
      method: dOff % 3 === 0 ? "app" : "qr",
      breakMinutes: endMs - startMs > 6 * 3_600_000 ? 30 : 0,
    });
  }
  const timesheets = new Map<string, StoredTimesheet>();
  for (const [memberId, status] of Object.entries(seedTimesheetStatus)) {
    const m = members.get(memberId)!;
    const weekStart = weekStartOf(addDaysToLocalDate(dayOf(m.businessId, 0), -7));
    timesheets.set(`${memberId}~${weekStart}`, { businessId: m.businessId, memberId, weekStart, status, decision: status === "approved" ? { by: "Claire Dubois", on: dayOf(m.businessId, -2) } : undefined, version: 1 });
  }

  // One pending swap: Lina offers her next shift to Tomás (who is free that day).
  const swaps = new Map<string, StoredSwap>();
  const linaShift = shifts.find((x) => x.memberId === "m_hp_lina" && Date.parse(x.start) > now + 86_400_000);
  if (linaShift) swaps.set("sw_hp_1", { id: "sw_hp_1", businessId: "biz_harbor", shiftId: linaShift.id, fromId: "m_hp_lina", toId: "m_hp_tomas", reason: "Dentist appointment in the morning.", status: "pending", requestedAt: new Date(now - 3 * 3_600_000).toISOString(), version: 1 });

  const history: StoredChange[] = seedScheduleHistory.map(([minutesAgo, by, kind, summary], i) => ({ id: `chg_${i + 1}`, businessId: "biz_harbor", at: new Date(now - minutesAgo * 60_000).toISOString(), by, kind, summary }));
  const rules = new Map(Object.entries(seedScheduleRules));
  const checkInCodes = new Map(Object.entries(seedCheckInCodes));

  const sales = buildSales({ now, dayOf, tzOf, clients, bookings, members });
  const ops = buildOps({ now, dayOf, tzOf, nameOf: (id) => (id ? (members.get(id)?.name ?? "Former member") : "") });

  const threads = new Map<string, StoredThread>();
  for (const t of seedThreads) threads.set(t.id, { ...t, memberIds: [...t.memberIds] });
  const polls = new Map<string, StoredPoll>();
  const messages: StoredMessage[] = seedMessages.map(([threadId, fromId, minutesAgo, body], i) => ({ id: `msg_${i + 1}`, threadId, fromId, body, at: new Date(now - minutesAgo * 60_000).toISOString(), attachments: [], reactions: new Map() }));
  seedRichMessages.forEach(([threadId, fromId, minutesAgo, body, extra], i) => {
    const id = `msg_r${i + 1}`;
    const f = extra.file;
    let pollId: string | undefined;
    if (extra.poll) {
      pollId = `poll_${i + 1}`;
      const options = extra.poll.options.map(([label], j) => ({ id: `${pollId}_o${j}`, label }));
      const votes = new Map<string, string[]>();
      extra.poll.options.forEach(([, voters], j) => voters.forEach((v) => votes.set(v, [...(votes.get(v) ?? []), options[j]!.id])));
      polls.set(pollId, { id: pollId, question: extra.poll.question, options, multiple: extra.poll.multiple, closed: false, votes });
    }
    messages.push({
      id,
      threadId,
      fromId,
      body,
      at: new Date(now - minutesAgo * 60_000).toISOString(),
      attachments: f ? [{ id: `att_${id}`, name: f.name, kind: f.kind, size: f.size, durationSeconds: f.durationSeconds, url: f.kind === "audio" ? "data:audio/webm;base64," : "/mock/admin/invoice-sample.pdf" }] : [],
      pollId,
      reactions: new Map(i === 0 ? [["👍", new Set(["m_hp_rafael", "m_hp_sofia", "m_hp_ama"])]] : []),
    });
  });
  messages.sort((a, b) => a.at.localeCompare(b.at));
  const lastRead = new Map<string, string>();
  for (const [memberId, byThread] of Object.entries(seedLastRead)) for (const [threadId, minutesAgo] of Object.entries(byThread)) lastRead.set(`${memberId}~${threadId}`, new Date(now - minutesAgo * 60_000).toISOString());

  return {
    businesses,
    locations,
    members,
    leave,
    rolePerms,
    tasks,
    clients,
    bookings,
    shifts,
    entries,
    timesheets,
    swaps,
    history,
    rules,
    checkInCodes,
    projects,
    recurring,
    sales,
    ops,
    threads,
    messages,
    polls,
    lastRead,
    platformInvoices,
    checkout: new Map<string, { businessId: string; plan: BusinessPlanKey; interval: "monthly" | "annual" }>(),
    idempotency: new Map<string, unknown>(),
    seq: 0,
  };
}

export const businessesDb = defineDomainStore("businesses", build);
export const nextId = (prefix: string) => `${prefix}_${++businessesDb().seq}`;

export function once<T>(key: string, fn: () => T): T {
  const db = businessesDb();
  if (db.idempotency.has(key)) return db.idempotency.get(key) as T;
  const r = fn();
  db.idempotency.set(key, r);
  return r;
}

// ---- Who, plan, modules and scope ---------------------------------------------------------------------------------

const catalogOf = (plan: BusinessPlanKey) => businessPlanCatalog.find((p) => p.key === plan)!;
const featuresOf = (b: StoredBusiness): BusinessFeature[] => (b.sub.status === "cancelled" || b.sub.status === "suspended" ? [] : [...catalogOf(b.sub.plan).features]);

function permissionsOf(b: StoredBusiness, role: BusinessRole): BusinessPermission[] {
  if (role === "owner") return [...ALL];
  const custom = featuresOf(b).includes("advanced_permissions") ? businessesDb().rolePerms.get(`${b.id}~${role}`) : undefined;
  return [...(custom ?? defaultBusinessPermissions[role])];
}

export function locationsOf(businessId: string) {
  return [...businessesDb().locations.values()].filter((l) => l.businessId === businessId).sort((a, b) => a.order - b.order);
}
export function pausedIds(b: StoredBusiness) {
  const limit = catalogOf(b.sub.plan).limits.locations;
  return limit === null ? [] : locationsOf(b.id).slice(limit).map((l) => l.id);
}

export function who(session: Session, businessId: string) {
  const person = personFrom(session);
  const db = businessesDb();
  // Pages pass the slug; API calls pass the id. Both resolve to the same business.
  const b = db.businesses.get(businessId) ?? [...db.businesses.values()].find((x) => x.slug === businessId);
  const m = b ? [...db.members.values()].find((x) => x.businessId === b.id && x.personId === person.id) : undefined;
  // Same answer whether the business exists or not: a URL never reveals another business.
  if (!b || !m || m.status === "invited" || m.status === "ended") throw notFound();
  const perms = permissionsOf(b, m.role);
  const scope = ALL_LOCATIONS_ROLES.includes(m.role) ? locationsOf(b.id).map((l) => l.id) : [...m.locationIds];
  return { person, b, m, perms, features: featuresOf(b), scope, today: todayIn(b.timeZone) };
}
export type Who = ReturnType<typeof who>;

const PERM_DETAIL: Partial<Record<BusinessPermission, string>> = {
  "billing.manage": "Only the business owner can change the plan and billing.",
  "members.manage": "Your role doesn't include inviting people or changing roles. Ask an owner or admin.",
  "roles.manage": "Your role doesn't include changing what roles can do.",
  "workspace.manage": "Your role doesn't include business settings.",
  "locations.manage": "Your role doesn't include managing locations.",
  "team.manage": "Your role doesn't include managing team profiles.",
  "leave.approve": "Your role doesn't include approving leave.",
  "performance.manage": "Your role doesn't include performance reviews.",
  "finance.manage": "Your role doesn't include recording payments.",
};
export function need(w: Who, p: BusinessPermission) {
  if (!w.perms.includes(p)) throw forbidden(PERM_DETAIL[p] ?? "Your role in this business doesn't include this. Ask the owner or an admin.");
}
export function feature(w: Who, f: BusinessFeature) {
  if (!w.features.includes(f)) throw problem(423, "plan_locked", "Not in your plan", `${featureName[f]} isn't part of your business's plan. Anything saved earlier is kept.`, { feature: f } as never);
}
/** Plan first (423 plan_locked), then whether the business has switched the module on (423 module_off). */
export function moduleOn(w: Who, mod: BusinessModule) {
  feature(w, mod);
  if (!w.b.modules.includes(mod)) throw problem(423, "module_off", "Module switched off", `${featureName[mod]} is switched off for this business. An owner or admin can switch it on in Settings.`, { feature: mod } as never);
}
export function checkVersion(current: number, version: number) {
  if (current !== version) throw problem(412, "precondition_failed", "Changed elsewhere", "Someone else changed this while you were editing. We've loaded the latest version.");
}
/** The caller's locations, optionally narrowed to one (404 when it isn't theirs). */
export function inScope(w: Who, locationId: string | null): string[] {
  if (!locationId) return w.scope;
  if (!w.scope.includes(locationId)) throw notFound();
  return [locationId];
}
export function writableLocation(w: Who, locationId: string) {
  if (!w.scope.includes(locationId)) throw validation([{ field: "locationId", code: "invalid", message: "Choose one of your locations." }]);
  if (pausedIds(w.b).includes(locationId))
    throw problem(423, "location_paused", "Location paused", "This location is over your plan's location limit, so it's read-only. Its records are kept. Choose a larger plan to use it again.");
}
export const manages = (w: Who) => w.perms.includes("team.manage");

// ---- Mapping ------------------------------------------------------------------------------------------------------

const money = (w: Who, amountMinor: number) => ({ amountMinor, currency: w.b.currency });
export const memberName = (id: string | undefined) => (id ? (businessesDb().members.get(id)?.name ?? "Former member") : "");

function limitsOf(plan: BusinessPlanKey): BusinessLimits {
  return { ...catalogOf(plan).limits };
}
function subscriptionOf(b: StoredBusiness): BusinessSubscription {
  const cat = catalogOf(b.sub.plan);
  return { ...b.sub, price: { amountMinor: b.sub.interval === "annual" ? cat.annualMinor : cat.monthlyMinor, currency: b.currency }, limits: limitsOf(b.sub.plan) };
}

function toLocation(w: Who, l: StoredLocation): BusinessLocation {
  const db = businessesDb();
  const ms = [...db.members.values()].filter((m) => m.businessId === w.b.id && m.locationIds.includes(l.id) && m.status !== "ended" && m.role !== "customer");
  const now = new Date().toISOString();
  return {
    id: l.id,
    name: l.name,
    address: l.address,
    city: l.city,
    timeZone: l.timeZone,
    paused: pausedIds(w.b).includes(l.id),
    memberCount: ms.length,
    managerIds: ms.filter((m) => m.role === "manager").map((m) => m.id),
    openTasks: [...db.tasks.values()].filter((t) => t.locationId === l.id && t.status !== "done").length,
    upcomingBookings: [...db.bookings.values()].filter((x) => x.locationId === l.id && x.start >= now && x.status !== "cancelled").length,
    qrRequired: Boolean(l.qrRequired),
    version: l.version,
  };
}

function toBusiness(w: Who) {
  const db = businessesDb();
  const ms = [...db.members.values()].filter((m) => m.businessId === w.b.id);
  return {
    id: w.b.id,
    slug: w.b.slug,
    name: w.b.name,
    industry: w.b.industry,
    timeZone: w.b.timeZone,
    currency: w.b.currency,
    createdOn: w.b.createdOn,
    subscription: subscriptionOf(w.b),
    features: w.features,
    modules: w.b.modules.filter((m) => w.features.includes(m)),
    viewer: { personId: w.person.id, memberId: w.m.id, name: w.m.name, role: w.m.role, permissions: w.perms, locationIds: w.scope },
    locations: locationsOf(w.b.id)
      .filter((l) => w.scope.includes(l.id))
      .map((l) => toLocation(w, l)),
    counts: {
      members: ms.filter((m) => m.role !== "customer").length,
      activeMembers: ms.filter((m) => m.role !== "customer" && (m.status === "active" || m.status === "on_leave")).length,
      locations: locationsOf(w.b.id).length,
      clients: [...db.clients.values()].filter((c) => c.businessId === w.b.id).length,
    },
    version: w.b.version,
  };
}

function leaveOf(m: StoredMember) {
  return [...businessesDb().leave.values()].filter((l) => l.memberId === m.id).sort((a, b) => b.from.localeCompare(a.from));
}
function toLeave(l: StoredLeave): LeaveRequest {
  const { businessId: _b, ...rest } = l;
  void _b;
  return { ...rest, memberName: memberName(l.memberId) };
}

function toMember(w: Who, m: StoredMember): BusinessMember {
  const self = m.id === w.m.id;
  const showDetail = self || (manages(w) && m.locationIds.some((l) => w.scope.includes(l)));
  const leave = leaveOf(m);
  const used = (kind: LeaveRequest["kind"]) => leave.filter((l) => l.kind === kind && l.status === "approved").reduce((n, l) => n + l.days, 0);
  return {
    id: m.id,
    personId: m.personId,
    name: m.name,
    email: m.email,
    phone: m.phone,
    jobTitle: m.jobTitle,
    role: m.role,
    employment: m.employment,
    status: m.status === "active" && leave.some((l) => l.status === "approved" && l.from <= w.today && l.to >= w.today) ? "on_leave" : m.status,
    locationIds: m.locationIds,
    startDate: m.startDate,
    isSelf: self,
    detail: showDetail
      ? {
          onboarding: m.onboarding,
          training: m.training.map((t) => (t.status !== "completed" && t.dueOn && t.dueOn < w.today ? { ...t, status: "overdue" as const } : t)),
          documents: m.documents,
          leave: leave.map(toLeave),
          leaveBalance: { annual: m.employment === "full_time" ? 22 : m.employment === "part_time" ? 11 : 0, sick: m.employment === "contract" ? 0 : 10, usedAnnual: used("annual"), usedSick: used("sick") },
          reviews: [...m.reviews].sort((a, b) => b.on.localeCompare(a.on)),
          goals: m.goals,
          emergencyContact: m.emergencyContact,
        }
      : undefined,
    version: m.version,
  };
}

function memberIn(w: Who, memberId: string) {
  const m = businessesDb().members.get(memberId);
  if (!m || m.businessId !== w.b.id) throw notFound();
  return m;
}
/** Someone the caller may manage: in one of their locations, never the owner unless they are the owner. */
function manageable(w: Who, m: StoredMember) {
  need(w, "team.manage");
  if (!m.locationIds.some((l) => w.scope.includes(l))) throw notFound();
  if (m.role === "owner" && w.m.role !== "owner") throw forbidden("Only the owner can change the owner's record.");
}

export function toTask(t: StoredTask): BusinessTask {
  const { businessId: _b, assigneeId, ...rest } = t;
  void _b;
  const project = t.projectId ? businessesDb().projects.get(t.projectId) : undefined;
  return { ...rest, checklist: t.checklist.map((c) => ({ ...c })), assignee: assigneeId ? { id: assigneeId, name: memberName(assigneeId) } : undefined, projectName: project?.name };
}
export function visibleTasks(w: Who, locationId: string | null) {
  const locs = inScope(w, locationId);
  return [...businessesDb().tasks.values()]
    .filter((t) => t.businessId === w.b.id && locs.includes(t.locationId) && (w.perms.includes("tasks.manage") || t.assigneeId === w.m.id))
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"));
}
export type { StoredTask };

function toBooking(w: Who, x: StoredBooking): BusinessBooking {
  const { businessId: _b, staffId, priceMinor, ...rest } = x;
  void _b;
  return { ...rest, clientName: businessesDb().clients.get(x.clientId)?.name ?? "Client", staff: staffId ? { id: staffId, name: memberName(staffId) } : undefined, price: money(w, priceMinor), job: jobOfBooking(x.id) };
}
function visibleBookings(w: Who, locationId: string | null) {
  const locs = inScope(w, locationId);
  return [...businessesDb().bookings.values()]
    .filter((x) => x.businessId === w.b.id && locs.includes(x.locationId) && (w.perms.includes("bookings.manage") || w.perms.includes("finance.view") || x.staffId === w.m.id))
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function toShift(s: StoredShift): BusinessShift {
  const m = businessesDb().members.get(s.memberId);
  return { id: s.id, memberId: s.memberId, memberName: m?.name ?? "", locationId: s.locationId, start: s.start, end: s.end, role: m?.jobTitle ?? "", note: s.note, version: s.version };
}
export function visibleShifts(w: Who, locationId: string | null) {
  const locs = inScope(w, locationId);
  return businessesDb()
    .shifts.filter((s) => s.businessId === w.b.id && locs.includes(s.locationId) && (manages(w) || s.memberId === w.m.id))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Who is in a thread: everyone at the location, every staff member (channels), or the chosen people. */
export function threadMembers(t: StoredThread): StoredMember[] {
  const all = [...businessesDb().members.values()].filter((m) => m.businessId === t.businessId && m.role !== "customer" && (m.status === "active" || m.status === "on_leave"));
  if (t.kind === "channel") return all;
  if (t.kind === "location") return all.filter((m) => ALL_LOCATIONS_ROLES.includes(m.role) || (t.locationId && m.locationIds.includes(t.locationId)));
  return all.filter((m) => t.memberIds.includes(m.id));
}
export function threadsFor(w: Who) {
  if (w.m.role === "customer") return [];
  return [...businessesDb().threads.values()].filter(
    (t) =>
      t.businessId === w.b.id &&
      (t.kind === "channel" ? true : t.kind === "location" ? Boolean(t.locationId && w.scope.includes(t.locationId)) : t.memberIds.includes(w.m.id)),
  );
}
/** Channels: only people who manage the team (or the business) post; everyone else reads. */
export const canPostIn = (w: Who, t: StoredThread) => t.kind !== "channel" || w.perms.includes("team.manage") || w.perms.includes("workspace.manage");
export function previewOf(x: StoredMessage | undefined) {
  if (!x) return undefined;
  if (x.deleted) return "Message deleted";
  if (x.pollId) return `Poll: ${businessesDb().polls.get(x.pollId)?.question ?? ""}`;
  if (x.body) return x.body;
  const a = x.attachments[0];
  return a ? (a.kind === "audio" ? "Voice note" : a.kind === "image" ? "Photo" : a.name) : "";
}
export function toThread(w: Who, t: StoredThread): BusinessThread {
  const db = businessesDb();
  const ms = db.messages.filter((x) => x.threadId === t.id);
  const last = ms[ms.length - 1];
  const read = db.lastRead.get(`${w.m.id}~${t.id}`) ?? "";
  const other = t.kind === "direct" ? t.memberIds.find((id) => id !== w.m.id) : undefined;
  return {
    id: t.id,
    title: other ? memberName(other) : t.title,
    kind: t.kind,
    description: t.description,
    locationId: t.locationId,
    memberCount: threadMembers(t).length,
    canPost: canPostIn(w, t),
    unread: ms.filter((x) => x.at > read && x.fromId !== w.m.id && !x.deleted).length,
    lastAt: last?.at,
    lastBody: previewOf(last),
  };
}

function monthKey(date: string) {
  return date.slice(0, 7);
}

function planOptions(b: StoredBusiness): BusinessPlanOption[] {
  return businessPlanCatalog.map((p) => ({
    key: p.key,
    name: p.name,
    monthly: { amountMinor: p.monthlyMinor, currency: b.currency },
    annual: { amountMinor: p.annualMinor, currency: b.currency },
    summary: p.summary,
    trialDays: p.trialDays,
    limits: { ...p.limits },
    features: [...p.features],
    current: b.sub.plan === p.key,
  }));
}

function retainedCounts(b: StoredBusiness, lost: BusinessFeature[]) {
  const db = businessesDb();
  const count: Partial<Record<BusinessFeature, number>> = {
    scheduling: db.shifts.filter((s) => s.businessId === b.id).length,
    timesheets: db.shifts.filter((s) => s.businessId === b.id && s.end < new Date().toISOString()).length,
    invoicing: [...db.sales.invoices.values()].filter((i) => i.businessId === b.id).length,
    reports: [...db.sales.invoices.values()].filter((i) => i.businessId === b.id).length,
    advanced_permissions: [...db.rolePerms.keys()].filter((k) => k.startsWith(`${b.id}~`)).length,
  };
  return lost.map((f) => ({ feature: f, label: featureName[f], count: count[f] ?? 0 }));
}

// ---- Workspaces (one identity) ------------------------------------------------------------------------------------

const businessRoleLabel: Record<BusinessRole, string> = { owner: "Owner", admin: "Business admin", manager: "Manager", employee: "Employee", contractor: "Contractor", finance: "Finance officer", customer: "Customer Portal" };
const householdRoleLabel = { owner: "Owner", manager: "Manager", adult: "Adult", teen: "Teen", viewer: "Viewer" } as const;

function workspacesFor(session: Session): Workspace[] {
  const person = personFrom(session);
  const s = store();
  const camps: Workspace[] = person.memberships
    .filter((m) => m.status !== "pending_verification")
    .flatMap((m) => {
      const camp = s.camps.find((c) => c.id === m.campId);
      return camp ? [{ kind: "camp" as const, id: camp.id, name: camp.name, href: `/c/${camp.slug}/home`, roleLabel: m.roles.includes("camp_admin") ? "Camp admin" : "Resident", detail: "Community" }] : [];
    });
  const hdb = householdsDb();
  const households: Workspace[] = [...hdb.members.values()]
    .filter((m) => m.personId === person.id && m.status === "active")
    .flatMap((m) => {
      const h = hdb.households.get(m.householdId);
      return h ? [{ kind: "household" as const, id: h.id, name: h.name, href: `/homeconnect/${h.slug}`, roleLabel: householdRoleLabel[m.role], detail: "HomeConnect" }] : [];
    });
  // Household staff (M3 Batch 4) open their Staff workspace for that household; same identity, own role.
  const staff: Workspace[] = [...hcDb().staff.values()]
    .filter((x) => x.accountId === person.id && x.login.state === "active" && x.status !== "ended")
    .flatMap((x) => {
      const h = hdb.households.get(x.householdId);
      return h ? [{ kind: "household" as const, id: `staff_${h.id}`, name: h.name, href: `/homeconnect/work/${h.slug}`, roleLabel: "Staff", detail: x.employment.jobTitle ?? "Staff workspace" }] : [];
    });
  const db = businessesDb();
  const businesses: Workspace[] = [...db.members.values()]
    .filter((m) => m.personId === person.id && (m.status === "active" || m.status === "on_leave"))
    .flatMap((m) => {
      const b = db.businesses.get(m.businessId);
      return b ? [{ kind: "business" as const, id: b.id, name: b.name, href: `/business/${b.slug}`, roleLabel: businessRoleLabel[m.role], detail: catalogOf(b.sub.plan).name }] : [];
    });
  return [...camps, ...households, ...staff, ...businesses];
}

// ---- Dashboard ----------------------------------------------------------------------------------------------------

function dashboard(w: Who, locationId: string | null): BusinessDashboard {
  const db = businessesDb();
  const locs = inScope(w, locationId);
  const on = (m: BusinessModule) => w.features.includes(m) && w.b.modules.includes(m);
  const can = (p: BusinessPermission) => w.perms.includes(p);
  const nowIso = new Date().toISOString();
  const weekEnd = addDaysToLocalDate(w.today, 7);
  const dateOf = (iso: string) => localDateInZone(new Date(iso), w.b.timeZone);
  const customer = w.m.role === "customer";
  const ownerView = manages(w) || can("workspace.manage");

  const tasks = on("tasks") && can("tasks.view") && !customer ? visibleTasks(w, locationId) : null;
  const bookings = on("bookings") && can("bookings.view") && !customer ? visibleBookings(w, locationId) : null;
  const shifts = on("scheduling") && can("schedule.view") && !customer ? visibleShifts(w, locationId) : null;
  const invoices = on("invoicing") && (can("finance.view") || can("reports.view")) ? visibleInvoices(w, locationId) : null;

  const paidIn = (month: string) => (invoices ?? []).filter((i) => monthKey(i.issuedOn) === month).reduce((n, i) => n + paidInvoiceMinor(i), 0);
  const thisMonth = monthKey(w.today);
  const [y, mo] = w.today.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y!, mo! - 1 - (5 - i), 1)).toISOString().slice(0, 7));

  const todaysShifts = (shifts ?? []).filter((s) => dateOf(s.start) === w.today);
  const shiftHours = todaysShifts.reduce((n, s) => n + (Date.parse(s.end) - Date.parse(s.start)) / 3_600_000, 0);
  const bookedHours = (bookings ?? []).filter((x) => dateOf(x.start) === w.today && x.status !== "cancelled" && x.staffId).reduce((n, x) => n + (Date.parse(x.end) - Date.parse(x.start)) / 3_600_000, 0);

  const alerts: BusinessAlert[] = [];
  const base = `/business/${w.b.slug}`;
  if (can("billing.manage") && w.b.sub.status === "trialing" && w.b.sub.trialEndsOn && !w.b.sub.paymentMethod)
    alerts.push({ id: "trial", tone: "attention", title: "Trial ends soon", detail: `Your ${catalogOf(w.b.sub.plan).name} trial ends on ${w.b.sub.trialEndsOn}. Add a payment method to keep every module.`, href: `${base}/settings/billing` });
  if (can("billing.manage") && w.b.sub.status === "past_due") alerts.push({ id: "pastdue", tone: "danger", title: "Payment failed", detail: "Update your payment method to keep every module. Nothing is deleted.", href: `${base}/settings/billing` });
  const paused = pausedIds(w.b).filter((id) => locs.includes(id));
  if (paused.length && can("workspace.manage"))
    alerts.push({ id: "paused", tone: "attention", title: `${paused.length} location${paused.length === 1 ? "" : "s"} paused`, detail: `${paused.map((id) => db.locations.get(id)?.name).join(", ")} ${paused.length === 1 ? "is" : "are"} over your plan's limit and read-only. Records are kept.`, href: `${base}/settings/locations` });
  if (invoices && can("finance.view")) {
    const overdue = invoices.filter((i) => invoiceStatusOf(w, i) === "overdue");
    if (overdue.length) alerts.push({ id: "overdue", tone: "danger", title: `${overdue.length} overdue invoice${overdue.length === 1 ? "" : "s"}`, detail: overdue.map((i) => db.clients.get(i.clientId)?.name).join(", "), href: `${base}/finance?status=overdue` });
  }
  if (manages(w)) {
    const team = [...db.members.values()].filter((m) => m.businessId === w.b.id && m.status !== "ended" && m.locationIds.some((l) => locs.includes(l)));
    const soon = addDaysToLocalDate(w.today, 30);
    for (const m of team)
      for (const d of m.documents)
        if (d.expiresOn && d.expiresOn <= soon)
          alerts.push({ id: `doc_${d.id}`, tone: d.expiresOn < w.today ? "danger" : "attention", title: `${m.name}: ${d.name} ${d.expiresOn < w.today ? "has expired" : "expires soon"}`, detail: `Expiry date ${d.expiresOn}.`, href: `${base}/team/${m.id}?tab=documents` });
    for (const m of team)
      for (const t of m.training)
        if (t.status !== "completed" && t.dueOn && t.dueOn < w.today) alerts.push({ id: `tr_${t.id}`, tone: "attention", title: `${m.name}: ${t.course} is overdue`, detail: `It was due on ${t.dueOn}.`, href: `${base}/team/${m.id}?tab=training` });
  }
  if (bookings && can("bookings.manage")) {
    const unassigned = bookings.filter((x) => x.status === "requested" && x.start >= nowIso);
    if (unassigned.length) alerts.push({ id: "requested", tone: "info", title: `${unassigned.length} booking request${unassigned.length === 1 ? "" : "s"} to confirm`, detail: "Assign someone and confirm the time with the client.", href: `${base}/bookings?status=requested` });
  }

  alerts.push(...dashboardSales(w, locs));
  alerts.push(...dashboardOps(w, locs));
  const work = dashboardWork(w, locs);
  alerts.unshift(...work.alerts.map((a) => ({ id: a.id, tone: a.tone, title: a.title, detail: a.detail, href: `${base}/schedule${a.date ? `?date=${a.date}` : ""}` })));
  const unreadThreads = on("messaging") && can("messages.use") ? threadsFor(w).map((t) => toThread(w, t)) : null;

  const pendingLeave = can("leave.approve")
    ? [...db.leave.values()]
        .filter((l) => l.businessId === w.b.id && l.status === "pending" && l.memberId !== w.m.id && db.members.get(l.memberId)?.locationIds.some((x) => locs.includes(x)))
        .sort((a, b) => a.from.localeCompare(b.from))
        .map(toLeave)
    : null;

  const staffRole = !customer && !ownerView && !can("finance.view");
  const client = customer && w.m.clientId ? db.clients.get(w.m.clientId) : undefined;

  return {
    today: w.today,
    locationId,
    kpis: {
      revenueThisMonth: invoices && can("finance.view") ? money(w, paidIn(thisMonth)) : null,
      revenueLastMonth: invoices && can("finance.view") ? money(w, paidIn(months[4]!)) : null,
      bookingsThisWeek: bookings && !staffRole ? bookings.filter((x) => x.status !== "cancelled" && dateOf(x.start) >= w.today && dateOf(x.start) < weekEnd).length : null,
      taskCompletion: tasks && can("tasks.manage") && tasks.length ? Math.round((tasks.filter((t) => t.status === "done").length / tasks.length) * 100) : null,
      utilisation: shifts && ownerView && shiftHours ? Math.min(100, Math.round((bookedHours / shiftHours) * 100)) : null,
    },
    onDuty: shifts && ownerView ? shifts.filter((s) => s.start <= nowIso && s.end > nowIso).map(toShift) : null,
    upcomingShifts: shifts && ownerView ? shifts.filter((s) => s.start > nowIso).slice(0, 8).map(toShift) : null,
    openTasks: tasks && can("tasks.manage") ? tasks.filter((t) => t.status !== "done").slice(0, 6).map(toTask) : null,
    approvals: pendingLeave || work.swaps || work.timesheets || work.reviews ? { leave: pendingLeave ?? [], swaps: work.swaps, timesheets: work.timesheets, reviews: work.reviews } : null,
    bookingsToday: bookings && !staffRole ? bookings.filter((x) => dateOf(x.start) === w.today).map((x) => toBooking(w, x)) : null,
    bookingsByDay: bookings && !staffRole ? Array.from({ length: 7 }, (_, i) => addDaysToLocalDate(w.today, i)).map((date) => ({ date, count: bookings.filter((x) => x.status !== "cancelled" && dateOf(x.start) === date).length })) : null,
    revenueByMonth: invoices && (can("finance.view") || can("reports.view")) ? months.map((month) => ({ month, amountMinor: paidIn(month) })) : null,
    invoiceStatus:
      invoices && can("finance.view")
        ? (["draft", "sent", "partially_paid", "overdue", "paid"] as const).map((status) => {
            const list = invoices.filter((i) => invoiceStatusOf(w, i) === status && (status !== "paid" || monthKey(i.issuedOn) === thisMonth));
            return { status, count: list.length, amount: money(w, list.reduce((n, i) => n + invoiceTotalMinor(i), 0)) };
          })
        : null,
    unread: unreadThreads ? { total: unreadThreads.reduce((n, t) => n + t.unread, 0), threads: unreadThreads.filter((t) => t.unread > 0) } : null,
    alerts: alerts.slice(0, 8),
    mine: staffRole
      ? {
          shifts: (shifts ?? []).filter((s) => s.memberId === w.m.id && s.end > nowIso).slice(0, 5).map(toShift),
          tasks: (tasks ?? []).filter((t) => t.assigneeId === w.m.id && t.status !== "done").map(toTask),
          leave: leaveOf(w.m).map(toLeave).slice(0, 4),
          training: toMember(w, w.m).detail?.training.filter((t) => t.status !== "completed") ?? [],
        }
      : null,
    portal: customer
      ? client
        ? {
            client: toClient(w, client),
            bookings: [...db.bookings.values()].filter((x) => x.clientId === client.id).sort((a, b) => b.start.localeCompare(a.start)).map((x) => toBooking(w, x)),
            invoices: w.features.includes("invoicing") ? clientInvoices(client.id).filter((i) => i.status !== "draft" && i.status !== "void").sort((a, b) => b.issuedOn.localeCompare(a.issuedOn)).map((i) => toInvoice(w, i)) : [],
          }
        : null
      : null,
  };
}

function validateLocation(input: LocationInput) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (!has(input.name) || input.name.trim().length > 60) errors.push({ field: "name", code: "required", message: "Enter a location name (up to 60 characters)." });
  if (!has(input.address)) errors.push({ field: "address", code: "required", message: "Enter the street address." });
  if (!has(input.city)) errors.push({ field: "city", code: "required", message: "Enter the town or city." });
  if (errors.length) throw validation(errors);
}

function uniqueSlug(name: string) {
  let base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "business";
  if (base === "new") base = "new-business";
  const taken = new Set([...businessesDb().businesses.values()].map((b) => b.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

function managerLimit(w: Who, locationIds: string[], exceptId?: string) {
  const limit = limitsOf(w.b.sub.plan).managersPerLocation;
  if (limit === null) return;
  for (const l of locationIds) {
    const count = [...businessesDb().members.values()].filter((m) => m.businessId === w.b.id && m.id !== exceptId && m.role === "manager" && m.status !== "ended" && m.locationIds.includes(l)).length;
    if (count >= limit) throw conflict("manager_limit", `${catalogOf(w.b.sub.plan).name} allows ${limit} manager per location, and ${businessesDb().locations.get(l)?.name ?? "this location"} has one. Business Pro allows several.`);
  }
}

function addPlatformInvoice(b: StoredBusiness, today: string) {
  const db = businessesDb();
  const cat = catalogOf(b.sub.plan);
  const n = db.platformInvoices.filter((i) => i.businessId === b.id).length + 1;
  db.platformInvoices.unshift({
    id: nextId("binv"),
    businessId: b.id,
    number: `BC-${b.id.slice(4, 8).toUpperCase()}-${1000 + n}`,
    issuedOn: today,
    periodFrom: today,
    periodTo: b.sub.renewsOn ?? addDaysToLocalDate(today, 30),
    amount: { amountMinor: b.sub.interval === "annual" ? cat.annualMinor : cat.monthlyMinor, currency: b.currency },
    status: "paid",
    pdfUrl: "/mock/admin/invoice-sample.pdf",
    description: `${cat.name}, ${b.sub.interval}`,
  });
}

/** Switching plans keeps every record. Modules a downgrade switched off come back when the plan includes them. */
function applyPlan(b: StoredBusiness, plan: BusinessPlanKey, today: string) {
  const from = b.sub.plan;
  const lost = catalogOf(from).features.filter((f) => !catalogOf(plan).features.includes(f));
  const down = PLAN_ORDER.indexOf(plan) < PLAN_ORDER.indexOf(from);
  if (down) {
    b.modulesBeforeDowngrade = [...new Set([...(b.modulesBeforeDowngrade ?? []), ...b.modules])];
    b.modules = b.modules.filter((m) => catalogOf(plan).features.includes(m));
    b.sub.downgrade = { from, on: today, lockedFeatures: [...new Set([...(b.sub.downgrade?.lockedFeatures ?? []), ...lost])], retainedUntil: addDaysToLocalDate(today, RETENTION_DAYS) };
  } else {
    const restore = (b.modulesBeforeDowngrade ?? []).filter((m) => catalogOf(plan).features.includes(m));
    b.modules = [...new Set([...b.modules, ...restore])];
    const stillLocked = (b.sub.downgrade?.lockedFeatures ?? []).filter((f) => !catalogOf(plan).features.includes(f));
    b.sub.downgrade = stillLocked.length && b.sub.downgrade ? { ...b.sub.downgrade, lockedFeatures: stillLocked } : undefined;
    if (!stillLocked.length) b.modulesBeforeDowngrade = undefined;
  }
  b.sub.plan = plan;
}

// ---- Adapter ------------------------------------------------------------------------------------------------------

export const businessesMock: BusinessesApi = {
  ...businessWorkMock,
  ...businessSalesMock,
  ...businessOpsMock,
  async myWorkspaces(session) {
    await delay();
    return workspacesFor(session);
  },

  async myBusinesses(session) {
    await delay();
    const person = personFrom(session);
    const db = businessesDb();
    return [...db.members.values()]
      .filter((m) => m.personId === person.id && (m.status === "active" || m.status === "on_leave"))
      .flatMap((m) => {
        const b = db.businesses.get(m.businessId);
        return b ? [{ id: b.id, slug: b.slug, name: b.name, industry: b.industry, plan: b.sub.plan, status: b.sub.status, role: m.role, locations: locationsOf(b.id).length }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async createBusiness(session, input, key) {
    await delay();
    const person = personFrom(session);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name) || input.name.trim().length > 60) errors.push({ field: "name", code: "required", message: "Enter your business name (up to 60 characters)." });
    if (!has(input.industry)) errors.push({ field: "industry", code: "required", message: "Choose what your business does." });
    if (!has(input.location?.name)) errors.push({ field: "location.name", code: "required", message: "Name your first location, for example Main shop." });
    if (!has(input.location?.city)) errors.push({ field: "location.city", code: "required", message: "Enter the town or city." });
    if (errors.length) throw validation(errors);
    return once(`create:${key}`, () => {
      const db = businessesDb();
      const id = nextId("biz_new");
      const tz = input.timeZone || "UTC";
      const today = todayIn(tz);
      const b: StoredBusiness = {
        id,
        slug: uniqueSlug(input.name),
        name: input.name.trim(),
        industry: input.industry.trim(),
        timeZone: tz,
        currency: input.currency || "USD",
        createdOn: today,
        // D-M4-03: a new business starts a 14-day Business Team trial with no card, with only the basics switched on.
        sub: { plan: "team", status: "trialing", interval: "monthly", trialEndsOn: addDaysToLocalDate(today, 14), version: 1 },
        modules: ["tasks", "clients", "bookings", "messaging"],
        version: 1,
      };
      db.businesses.set(id, b);
      const locId = nextId("loc");
      db.locations.set(locId, { id: locId, businessId: id, name: input.location.name.trim(), address: input.location.address?.trim() || input.location.city.trim(), city: input.location.city.trim(), timeZone: tz, order: 0, version: 1 });
      const memberId = nextId("m");
      db.members.set(memberId, {
        id: memberId,
        businessId: id,
        personId: person.id,
        name: person.name,
        email: person.email,
        jobTitle: "Owner",
        role: "owner",
        employment: "full_time",
        status: "active",
        locationIds: [locId],
        startDate: today,
        onboarding: [],
        training: [],
        documents: [],
        reviews: [],
        goals: [],
        version: 1,
      });
      const tid = nextId("th");
      db.threads.set(tid, { id: tid, businessId: id, title: `${input.location.name.trim()} team`, kind: "location", locationId: locId, memberIds: [] });
      return toBusiness(who(session, id));
    });
  },

  async business(session, businessId) {
    await delay();
    return toBusiness(who(session, businessId));
  },

  async updateBusiness(session, businessId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "workspace.manage");
    checkVersion(w.b.version, version);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name) || input.name.trim().length > 60) errors.push({ field: "name", code: "required", message: "Enter your business name (up to 60 characters)." });
    if (!has(input.industry)) errors.push({ field: "industry", code: "required", message: "Choose what your business does." });
    if (errors.length) throw validation(errors);
    w.b.name = input.name.trim();
    w.b.industry = input.industry.trim();
    w.b.version++;
    return toBusiness(w);
  },

  async setBusinessModules(session, businessId, modules, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "workspace.manage");
    checkVersion(w.b.version, version);
    const unknown = modules.filter((m) => !MODULES.includes(m));
    if (unknown.length) throw validation([{ field: "modules", code: "invalid", message: "Choose from the listed modules." }]);
    const locked = modules.find((m) => !w.features.includes(m));
    if (locked) feature(w, locked);
    w.b.modules = [...new Set(modules)];
    w.b.version++;
    return toBusiness(w);
  },

  async businessDashboard(session, businessId, locationId) {
    await delay();
    return dashboard(who(session, businessId), locationId);
  },

  async addLocation(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "locations.manage");
    validateLocation(input);
    const count = locationsOf(w.b.id).length;
    const limit = limitsOf(w.b.sub.plan).locations;
    if (limit !== null && count >= limit) throw conflict("location_limit", `${catalogOf(w.b.sub.plan).name} includes ${limit} location${limit === 1 ? "" : "s"}. Choose a larger plan to add another.`);
    return once(`loc:${key}`, () => {
      const db = businessesDb();
      const id = nextId("loc");
      const l: StoredLocation = { id, businessId: w.b.id, name: input.name.trim(), address: input.address.trim(), city: input.city.trim(), timeZone: input.timeZone || w.b.timeZone, order: count, qrRequired: Boolean(input.qrRequired), version: 1 };
      db.locations.set(id, l);
      const tid = nextId("th");
      db.threads.set(tid, { id: tid, businessId: w.b.id, title: `${l.name} team`, kind: "location", locationId: id, memberIds: [] });
      // The person who adds it can work there straight away.
      if (!ALL_LOCATIONS_ROLES.includes(w.m.role)) w.m.locationIds.push(id);
      return toLocation(w, l);
    });
  },

  async updateLocation(session, businessId, locationId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "locations.manage");
    const l = businessesDb().locations.get(locationId);
    if (!l || l.businessId !== w.b.id) throw notFound();
    checkVersion(l.version, version);
    validateLocation(input);
    Object.assign(l, { name: input.name.trim(), address: input.address.trim(), city: input.city.trim(), timeZone: input.timeZone || l.timeZone, qrRequired: input.qrRequired ?? l.qrRequired, version: l.version + 1 });
    return toLocation(w, l);
  },

  async businessMembers(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "team.view");
    const locs = inScope(w, locationId);
    const rank: Record<MemberStatus, number> = { active: 0, on_leave: 1, invited: 2, ended: 3 };
    return [...businessesDb().members.values()]
      .filter((m) => m.businessId === w.b.id && (m.locationIds.some((l) => locs.includes(l)) || (m.role === "owner" && !locationId)) && (m.role !== "customer" || w.perms.includes("members.manage")))
      .map((m) => toMember(w, m))
      .sort((a, b) => rank[a.status] - rank[b.status] || ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.name.localeCompare(b.name));
  },

  async businessMember(session, businessId, memberId) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    if (m.id !== w.m.id) {
      need(w, "team.view");
      if (!m.locationIds.some((l) => w.scope.includes(l)) && m.role !== "owner") throw notFound();
      if (m.role === "customer" && !w.perms.includes("members.manage")) throw notFound();
    }
    return toMember(w, m);
  },

  async inviteBusinessMember(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "members.manage");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter their name." });
    if (!EMAIL.test(input.email ?? "")) errors.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
    if (!has(input.jobTitle)) errors.push({ field: "jobTitle", code: "required", message: "Enter a job title." });
    if (!ROLE_ORDER.slice(1).includes(input.role)) errors.push({ field: "role", code: "invalid", message: "Choose a role." });
    if (!input.locationIds?.length || input.locationIds.some((l) => !w.scope.includes(l))) errors.push({ field: "locationIds", code: "required", message: "Choose at least one of your locations." });
    if (input.role === "customer" && !(input.clientId && businessesDb().clients.get(input.clientId)?.businessId === w.b.id)) errors.push({ field: "clientId", code: "required", message: "Choose the client this person belongs to." });
    if (errors.length) throw validation(errors);
    const db = businessesDb();
    const active = [...db.members.values()].filter((m) => m.businessId === w.b.id && m.status !== "ended" && m.role !== "customer").length;
    const limit = limitsOf(w.b.sub.plan).members;
    if (input.role !== "customer" && limit !== null && active >= limit) throw conflict("member_limit", `${catalogOf(w.b.sub.plan).name} includes up to ${limit} people. Choose a larger plan to invite more.`);
    if (input.role === "manager") managerLimit(w, input.locationIds);
    return once(`member:${key}`, () => {
      const email = input.email.trim().toLowerCase();
      if ([...db.members.values()].some((m) => m.businessId === w.b.id && m.email.toLowerCase() === email && m.status !== "ended")) throw conflict("member_exists", `${email} is already in this business.`);
      const existing = store().people.find((p) => p.email.toLowerCase() === email);
      const id = nextId("m");
      const m: StoredMember = {
        id,
        businessId: w.b.id,
        personId: existing?.id,
        name: input.name.trim(),
        email,
        jobTitle: input.jobTitle.trim(),
        role: input.role,
        employment: input.role === "customer" ? "client" : input.employment,
        status: "invited",
        locationIds: [...input.locationIds],
        startDate: w.today,
        clientId: input.role === "customer" ? input.clientId : undefined,
        onboarding: input.role === "customer" ? [] : ONBOARDING_TEMPLATE.map((label, i) => ({ id: `ob_${id}_${i}`, label, done: false })),
        training: [],
        documents: [],
        reviews: [],
        goals: [],
        version: 1,
      };
      db.members.set(id, m);
      return toMember(w, m);
    });
  },

  async updateBusinessMember(session, businessId, memberId, body, version) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    checkVersion(m.version, version);
    if (body.role !== undefined && body.role !== m.role) {
      need(w, "members.manage");
      if (m.id === w.m.id) throw forbidden("You can't change your own role.");
      if (m.role === "owner" || (body.role as BusinessRole) === "owner") throw validation([{ field: "role", code: "owner_transfer", message: "Transferring ownership isn't part of this release. Choose another role." }]);
      if (m.role === "customer" || body.role === "customer") throw validation([{ field: "role", code: "customer_role", message: "Customer Portal access is given to a client's contact, not changed from a staff role." }]);
      if (body.role === "manager") managerLimit(w, body.locationIds ?? m.locationIds, m.id);
    }
    const rest = body.locationIds !== undefined || body.jobTitle !== undefined || body.employment !== undefined || body.status !== undefined;
    if (rest) manageable(w, m);
    if (body.locationIds && (!body.locationIds.length || body.locationIds.some((l) => !w.scope.includes(l)))) throw validation([{ field: "locationIds", code: "required", message: "Choose at least one of your locations." }]);
    if (body.jobTitle !== undefined && !has(body.jobTitle)) throw validation([{ field: "jobTitle", code: "required", message: "Enter a job title." }]);
    if (body.status === "ended" && m.id === w.m.id) throw forbidden("You can't end your own membership.");
    if (body.role) m.role = body.role;
    if (body.locationIds) m.locationIds = [...body.locationIds];
    if (body.jobTitle) m.jobTitle = body.jobTitle.trim();
    if (body.employment) m.employment = body.employment;
    if (body.status) m.status = body.status;
    m.version++;
    return toMember(w, m);
  },

  async setOnboardingItem(session, businessId, memberId, itemId, done) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    manageable(w, m);
    const item = m.onboarding.find((i) => i.id === itemId);
    if (!item) throw notFound();
    item.done = done;
    item.doneOn = done ? w.today : undefined;
    m.version++;
    return toMember(w, m);
  },

  async assignTraining(session, businessId, memberId, input, key) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    manageable(w, m);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.course) || input.course.trim().length > 80) errors.push({ field: "course", code: "required", message: "Enter the course name." });
    if (input.dueOn && (!DATE.test(input.dueOn) || input.dueOn < w.today)) errors.push({ field: "dueOn", code: "invalid", message: "Choose today or a later date." });
    if (errors.length) throw validation(errors);
    return once(`training:${key}`, () => {
      m.training.push({ id: nextId("tr"), course: input.course.trim(), status: "assigned", dueOn: input.dueOn || undefined });
      m.version++;
      return toMember(w, m);
    });
  },

  async completeTraining(session, businessId, memberId, trainingId) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    if (m.id !== w.m.id) manageable(w, m);
    const t = m.training.find((x) => x.id === trainingId);
    if (!t) throw notFound();
    t.status = "completed";
    t.completedOn = w.today;
    m.version++;
    return toMember(w, m);
  },

  async addMemberDocument(session, businessId, memberId, input, key) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    if (m.id !== w.m.id) manageable(w, m);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.uploadId)) errors.push({ field: "file", code: "required", message: "Choose a file to upload." });
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Give the document a name." });
    if (input.expiresOn && (!DATE.test(input.expiresOn) || input.expiresOn < w.today)) errors.push({ field: "expiresOn", code: "invalid", message: "The expiry date is in the past." });
    if (errors.length) throw validation(errors);
    return once(`doc:${key}`, () => {
      const upload = store().uploads.get(input.uploadId);
      m.documents.unshift({ id: nextId("doc"), name: input.name.trim(), kind: input.kind, uploadedOn: w.today, expiresOn: input.expiresOn || undefined, url: upload?.dataUrl });
      m.version++;
      return toMember(w, m);
    });
  },

  async removeMemberDocument(session, businessId, memberId, documentId) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    manageable(w, m);
    const before = m.documents.length;
    m.documents = m.documents.filter((d) => d.id !== documentId);
    if (m.documents.length === before) throw notFound();
    m.version++;
    return toMember(w, m);
  },

  async businessLeave(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    const locs = inScope(w, locationId);
    const db = businessesDb();
    const all = w.perms.includes("leave.approve") || manages(w);
    return [...db.leave.values()]
      .filter((l) => l.businessId === w.b.id && (all ? db.members.get(l.memberId)?.locationIds.some((x) => locs.includes(x)) : l.memberId === w.m.id))
      .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || a.from.localeCompare(b.from))
      .map(toLeave);
  },

  async requestLeave(session, businessId, memberId, input, key) {
    await delay();
    const w = who(session, businessId);
    const m = memberIn(w, memberId);
    if (m.id !== w.m.id) manageable(w, m);
    if (m.role === "customer") throw forbidden("Customer Portal accounts don't have leave.");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!DATE.test(input.from ?? "")) errors.push({ field: "from", code: "required", message: "Choose the first day." });
    if (!DATE.test(input.to ?? "")) errors.push({ field: "to", code: "required", message: "Choose the last day." });
    if (DATE.test(input.from ?? "") && DATE.test(input.to ?? "") && input.to < input.from) errors.push({ field: "to", code: "invalid", message: "The last day can't be before the first day." });
    if (!["annual", "sick", "unpaid", "other"].includes(input.kind)) errors.push({ field: "kind", code: "invalid", message: "Choose the kind of leave." });
    if (errors.length) throw validation(errors);
    const overlap = leaveOf(m).find((l) => (l.status === "pending" || l.status === "approved") && l.from <= input.to && l.to >= input.from);
    if (overlap) throw conflict("leave_overlap", `This overlaps leave from ${overlap.from} to ${overlap.to}.`);
    return once(`leave:${key}`, () => {
      const days = Math.round((Date.parse(`${input.to}T00:00:00Z`) - Date.parse(`${input.from}T00:00:00Z`)) / 86_400_000) + 1;
      const l: StoredLeave = { id: nextId("lv"), businessId: w.b.id, memberId: m.id, kind: input.kind, from: input.from, to: input.to, days, status: "pending", note: input.note?.trim() || undefined, version: 1 };
      businessesDb().leave.set(l.id, l);
      return toLeave(l);
    });
  },

  async decideLeave(session, businessId, leaveId, decision, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "leave.approve");
    const db = businessesDb();
    const l = db.leave.get(leaveId);
    if (!l || l.businessId !== w.b.id) throw notFound();
    const m = db.members.get(l.memberId)!;
    if (!m.locationIds.some((x) => w.scope.includes(x))) throw notFound();
    if (m.id === w.m.id) throw forbidden("You can't approve your own leave. Another manager or an admin decides it.");
    checkVersion(l.version, version);
    if (l.status !== "pending") throw conflict("already_decided", "This request has already been decided.");
    l.status = decision;
    l.decidedBy = w.m.name;
    l.version++;
    if (decision === "approved") db.shifts = db.shifts.filter((s) => !(s.memberId === m.id && localDateInZone(new Date(s.start), w.b.timeZone) >= l.from && localDateInZone(new Date(s.start), w.b.timeZone) <= l.to));
    return toLeave(l);
  },

  async addReview(session, businessId, memberId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "performance.manage");
    const m = memberIn(w, memberId);
    if (!m.locationIds.some((l) => w.scope.includes(l))) throw notFound();
    if (m.id === w.m.id) throw forbidden("You can't review yourself.");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.period)) errors.push({ field: "period", code: "required", message: "Enter the period, for example Q4." });
    if (![1, 2, 3, 4, 5].includes(input.rating)) errors.push({ field: "rating", code: "invalid", message: "Choose a rating from 1 to 5." });
    if (!has(input.summary) || input.summary.trim().length > 600) errors.push({ field: "summary", code: "required", message: "Write a short summary (up to 600 characters)." });
    if (errors.length) throw validation(errors);
    return once(`review:${key}`, () => {
      m.reviews.unshift({ id: nextId("rv"), period: input.period.trim(), rating: input.rating as PerformanceReview["rating"], summary: input.summary.trim(), reviewer: w.m.name, on: w.today });
      m.version++;
      return toMember(w, m);
    });
  },

  async addGoal(session, businessId, memberId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "performance.manage");
    const m = memberIn(w, memberId);
    if (!m.locationIds.some((l) => w.scope.includes(l))) throw notFound();
    if (!has(input.title) || input.title.trim().length > 120) throw validation([{ field: "title", code: "required", message: "Describe the goal (up to 120 characters)." }]);
    if (input.dueOn && (!DATE.test(input.dueOn) || input.dueOn < w.today)) throw validation([{ field: "dueOn", code: "invalid", message: "Choose today or a later date." }]);
    return once(`goal:${key}`, () => {
      m.goals.push({ id: nextId("gl"), title: input.title.trim(), progress: 0, dueOn: input.dueOn || undefined });
      m.version++;
      return toMember(w, m);
    });
  },

  async businessRoles(session, businessId) {
    await delay();
    const w = who(session, businessId);
    const ms = [...businessesDb().members.values()].filter((m) => m.businessId === w.b.id && m.status !== "ended");
    const editable = w.perms.includes("roles.manage") && w.features.includes("advanced_permissions");
    return ROLE_ORDER.map((role) => ({ role, permissions: permissionsOf(w.b, role), editable: editable && role !== "owner" && role !== "customer", memberCount: ms.filter((m) => m.role === role).length }));
  },

  async setBusinessRole(session, businessId, role, permissions) {
    await delay();
    const w = who(session, businessId);
    need(w, "roles.manage");
    feature(w, "advanced_permissions");
    if ((role as BusinessRole) === "owner" || (role as BusinessRole) === "customer") throw forbidden("The owner always has every permission, and the Customer Portal only ever sees the client's own records.");
    const bad = permissions.filter((p) => OWNER_ONLY.includes(p) || p === "portal.use" || !ALL.includes(p));
    if (bad.length) throw validation([{ field: "permissions", code: "owner_only", message: "Plan and billing stay with the owner." }]);
    if (role === "admin" && !permissions.includes("roles.manage") && w.m.role === "admin") throw validation([{ field: "permissions", code: "self_lockout", message: "Keep “Change role permissions” for admins, or you'd lock yourself out." }]);
    businessesDb().rolePerms.set(`${w.b.id}~${role}`, [...new Set(permissions)]);
    const ms = [...businessesDb().members.values()].filter((m) => m.businessId === w.b.id && m.role === role && m.status !== "ended");
    return { role, permissions: permissionsOf(w.b, role), editable: true, memberCount: ms.length };
  },

  async businessShifts(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "schedule.view");
    moduleOn(w, "scheduling");
    const nowIso = new Date().toISOString();
    return visibleShifts(w, locationId)
      .filter((s) => s.end > nowIso)
      .map(toShift);
  },

  async createBusinessBooking(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const db = businessesDb();
    const errors: { field: string; code: string; message: string }[] = [];
    const client = db.clients.get(input.clientId);
    if (!client || client.businessId !== w.b.id) errors.push({ field: "clientId", code: "required", message: "Choose a client." });
    if (!has(input.service)) errors.push({ field: "service", code: "required", message: "Choose a service." });
    if (!DATE.test(input.date ?? "") || input.date < w.today) errors.push({ field: "date", code: "invalid", message: "Choose today or a later date." });
    if (!/^\d{2}:\d{2}$/.test(input.startTime ?? "")) errors.push({ field: "startTime", code: "invalid", message: "Choose a start time." });
    if (!(input.durationMinutes >= 15 && input.durationMinutes <= 600)) errors.push({ field: "durationMinutes", code: "invalid", message: "Choose a length between 15 minutes and 10 hours." });
    if (input.staffId) {
      const s = db.members.get(input.staffId);
      if (!s || s.businessId !== w.b.id || s.status === "ended" || s.role === "customer" || !s.locationIds.includes(input.locationId)) errors.push({ field: "staffId", code: "invalid", message: "Choose someone who works at this location." });
    }
    if (errors.length) throw validation(errors);
    writableLocation(w, input.locationId);
    const start = zonedToUtc(input.date, input.startTime, w.b.timeZone);
    const end = new Date(Date.parse(start) + input.durationMinutes * 60_000).toISOString();
    if (input.staffId) {
      const busy = [...db.bookings.values()].find((x) => x.staffId === input.staffId && x.status !== "cancelled" && x.start < end && x.end > start);
      if (busy) throw conflict("staff_busy", `${memberName(input.staffId)} already has ${busy.service} for ${db.clients.get(busy.clientId)?.name ?? "a client"} at that time.`);
    }
    return once(`booking:${key}`, () => {
      const x: StoredBooking = { id: nextId("bk"), businessId: w.b.id, clientId: input.clientId, service: input.service.trim(), locationId: input.locationId, start, end, staffId: input.staffId || undefined, status: input.staffId ? "confirmed" : "requested", priceMinor: input.priceMinor, version: 1 };
      db.bookings.set(x.id, x);
      return toBooking(w, x);
    });
  },

  async setBookingStatus(session, businessId, bookingId, status, version) {
    await delay();
    const w = who(session, businessId);
    moduleOn(w, "bookings");
    const x = businessesDb().bookings.get(bookingId);
    if (!x || x.businessId !== w.b.id || !w.scope.includes(x.locationId)) throw notFound();
    const own = x.staffId === w.m.id && status === "completed";
    if (!w.perms.includes("bookings.manage") && !own) throw forbidden("Only a manager can change this booking. You can mark your own job as done.");
    writableLocation(w, x.locationId);
    checkVersion(x.version, version);
    if (status === "confirmed" && !x.staffId) throw validation([{ field: "staffId", code: "required", message: "Assign someone before confirming." }]);
    x.status = status;
    x.version++;
    return toBooking(w, x);
  },

  async businessBilling(session, businessId) {
    await delay();
    const w = who(session, businessId);
    need(w, "billing.manage");
    return {
      subscription: subscriptionOf(w.b),
      plans: planOptions(w.b),
      invoices: businessesDb()
        .platformInvoices.filter((i) => i.businessId === w.b.id)
        .map(({ businessId: _b, ...i }) => (void _b, i)),
    };
  },

  async businessInvoicesBilling(session, businessId) {
    await delay();
    const w = who(session, businessId);
    need(w, "billing.manage");
    return businessesDb()
      .platformInvoices.filter((i) => i.businessId === w.b.id)
      .map(({ businessId: _b, ...i }) => (void _b, i));
  },

  async previewBusinessPlan(session, businessId, plan) {
    await delay();
    const w = who(session, businessId);
    need(w, "billing.manage");
    if (!PLAN_ORDER.includes(plan)) throw validation([{ field: "plan", code: "invalid", message: "Choose a plan." }]);
    const from = catalogOf(w.b.sub.plan).features;
    const to = catalogOf(plan).features;
    const lost = from.filter((f) => !to.includes(f));
    const limit = catalogOf(plan).limits.locations;
    return {
      plan,
      direction: plan === w.b.sub.plan ? "same" : PLAN_ORDER.indexOf(plan) > PLAN_ORDER.indexOf(w.b.sub.plan) ? "upgrade" : "downgrade",
      gained: to.filter((f) => !from.includes(f)),
      lost,
      retained: retainedCounts(w.b, lost),
      pausedLocations: limit === null ? [] : locationsOf(w.b.id).slice(limit).map((l) => l.name),
      retainedUntil: addDaysToLocalDate(w.today, RETENTION_DAYS),
    };
  },

  async businessCheckout(session, businessId, input) {
    await delay();
    const w = who(session, businessId);
    need(w, "billing.manage");
    if (!PLAN_ORDER.includes(input.plan)) throw validation([{ field: "plan", code: "invalid", message: "Choose a plan." }]);
    if (PLAN_ORDER.indexOf(input.plan) < PLAN_ORDER.indexOf(w.b.sub.plan) && w.b.sub.paymentMethod) throw conflict("use_downgrade", "Moving to a smaller plan doesn't need checkout. Confirm the change on this page.");
    const sessionId = nextId("bcs");
    businessesDb().checkout.set(sessionId, { businessId: w.b.id, plan: input.plan, interval: input.interval });
    const ret = /^\/business\/[a-z0-9-]+\/settings\/billing$/.test(input.returnUrl) ? input.returnUrl : `/business/${w.b.slug}/settings/billing`;
    return { url: `/provider/checkout?session=${sessionId}&business=${encodeURIComponent(w.b.id)}&return=${encodeURIComponent(ret)}` };
  },

  async completeBusinessCheckout(session, businessId, sessionId, outcome) {
    await delay();
    const w = who(session, businessId);
    need(w, "billing.manage");
    const db = businessesDb();
    const c = db.checkout.get(sessionId);
    if (!c || c.businessId !== w.b.id) throw notFound();
    db.checkout.delete(sessionId);
    if (outcome === "success") {
      const wasTrial = w.b.sub.status === "trialing" && Boolean(w.b.sub.trialEndsOn && w.b.sub.trialEndsOn > w.today);
      applyPlan(w.b, c.plan, w.today);
      w.b.sub = {
        ...w.b.sub,
        interval: c.interval,
        // Paying during a trial keeps the trial; billing starts when it ends.
        status: wasTrial ? "trialing" : "active",
        renewsOn: wasTrial ? w.b.sub.trialEndsOn : addDaysToLocalDate(w.today, c.interval === "annual" ? 365 : 30),
        paymentMethod: { brand: "Visa", last4: "4242", expMonth: 12, expYear: 2029 },
        version: w.b.sub.version + 1,
      };
      if (!wasTrial) addPlatformInvoice(w.b, w.today);
      w.b.version++;
    }
    return subscriptionOf(w.b);
  },

  async downgradeBusiness(session, businessId, plan, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "billing.manage");
    checkVersion(w.b.sub.version, version);
    if (!PLAN_ORDER.includes(plan) || PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(w.b.sub.plan)) throw validation([{ field: "plan", code: "invalid", message: "Choose a smaller plan than the one you have." }]);
    // D-M4-05: the downgrade applies now and deletes nothing. Locked records stay readable and exportable for a year.
    applyPlan(w.b, plan, w.today);
    w.b.sub.version++;
    w.b.version++;
    return subscriptionOf(w.b);
  },
};

/** Upload scope "biz:<businessId>": only members of that business may upload into it (mock). */
export function checkBusinessUploadScope(session: Session, businessId: string) {
  who(session, businessId);
}
