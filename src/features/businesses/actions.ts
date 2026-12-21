"use server";

// Thin callers of the BusinessConnect service layer (M4). Each validates its input with zod, calls `api` and returns
// the data or the problem, then revalidates the business routes. Payments are never optimistic.

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { LOCATION_COOKIE } from "./api";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/);
const id = z.string().min(1).max(120);
const key = z.string().min(8).max(80);
const ver = z.number().int().min(0);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const optDate = z.union([date, z.literal("")]).optional();
const role = z.enum(["admin", "manager", "employee", "contractor", "finance", "customer"]);
const gridRole = z.enum(["admin", "manager", "employee", "contractor", "finance"]);
const employment = z.enum(["full_time", "part_time", "contract", "client"]);
const plan = z.enum(["starter", "team", "pro", "enterprise"]);
const interval = z.enum(["monthly", "annual"]);
const mod = z.enum(["tasks", "clients", "bookings", "messaging", "scheduling", "timesheets", "invoicing", "reports", "inventory", "automation", "ai"]);
const perm = z.enum([
  "workspace.manage",
  "billing.manage",
  "members.manage",
  "roles.manage",
  "locations.manage",
  "team.view",
  "team.manage",
  "leave.approve",
  "performance.manage",
  "tasks.view",
  "tasks.manage",
  "clients.view",
  "clients.manage",
  "bookings.view",
  "bookings.manage",
  "schedule.view",
  "schedule.manage",
  "finance.view",
  "finance.manage",
  "reports.view",
  "messages.use",
  "inventory.view",
  "inventory.manage",
  "purchasing.approve",
  "documents.view",
  "documents.manage",
  "portal.use",
]);
const location = z.object({ name: z.string().max(60), address: z.string().max(120), city: z.string().max(80), timeZone: z.string().max(60), qrRequired: z.boolean().optional() });

async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await call();
    revalidatePath("/business", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    if (e instanceof z.ZodError)
      return { ok: false, problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", errors: e.issues.map((i) => ({ field: String(i.path[0] ?? "form"), code: i.code, message: i.message })) } };
    throw e;
  }
}

// ---- Workspace, settings and locations -----------------------------------------------------------------------------

export async function createBusinessAction(input: { name: string; industry: string; timeZone: string; currency: string; location: { name: string; address: string; city: string }; key: string }) {
  return run(async () => {
    const v = z.object({ name: z.string().max(60), industry: z.string().max(60), timeZone: z.string().max(60), currency: z.string().length(3), location: location.omit({ timeZone: true }), key }).parse(input);
    return api.createBusiness(await getSession(), { name: v.name, industry: v.industry, timeZone: v.timeZone, currency: v.currency, location: { ...v.location, timeZone: v.timeZone } }, v.key);
  });
}

export async function updateBusinessAction(businessId: string, input: { name: string; industry: string }, version: number) {
  return run(async () => api.updateBusiness(await getSession(), id.parse(businessId), z.object({ name: z.string().max(60), industry: z.string().max(60) }).parse(input), ver.parse(version)));
}

export async function setModulesAction(businessId: string, modules: string[], version: number) {
  return run(async () => api.setBusinessModules(await getSession(), id.parse(businessId), z.array(mod).max(11).parse(modules), ver.parse(version)));
}

export async function addLocationAction(businessId: string, input: { name: string; address: string; city: string; timeZone: string; qrRequired?: boolean; key: string }) {
  return run(async () => {
    const { key: k, ...rest } = input;
    return api.addLocation(await getSession(), id.parse(businessId), location.parse(rest), key.parse(k));
  });
}

export async function updateLocationAction(businessId: string, locationId: string, input: { name: string; address: string; city: string; timeZone: string; qrRequired?: boolean }, version: number) {
  return run(async () => api.updateLocation(await getSession(), id.parse(businessId), id.parse(locationId), location.parse(input), ver.parse(version)));
}

/** The shell's location switcher: remembered per business; "all" clears it. Every page reads it on the server. */
export async function switchLocationAction(businessId: string, locationId: string) {
  const b = id.parse(businessId);
  const l = z.union([id, z.literal("all")]).parse(locationId);
  const jar = await cookies();
  if (l === "all") jar.delete(LOCATION_COOKIE(b));
  else jar.set(LOCATION_COOKIE(b), l, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/business", maxAge: 60 * 60 * 24 * 90 });
  revalidatePath("/business", "layout");
  return { ok: true as const, data: l };
}

// ---- People --------------------------------------------------------------------------------------------------------

export async function inviteMemberAction(businessId: string, input: { name: string; email: string; jobTitle: string; role: string; employment: string; locationIds: string[]; clientId?: string; key: string }) {
  return run(async () => {
    const v = z.object({ name: z.string().max(80), email: z.string().max(120), jobTitle: z.string().max(80), role, employment, locationIds: z.array(id).max(50), clientId: id.optional(), key }).parse(input);
    const { key: k, ...rest } = v;
    return api.inviteBusinessMember(await getSession(), id.parse(businessId), rest, k);
  });
}

export async function updateMemberAction(businessId: string, memberId: string, patch: { role?: string; jobTitle?: string; employment?: string; locationIds?: string[]; status?: string }, version: number) {
  return run(async () => {
    const v = z
      .object({ role: role.exclude(["customer"]).optional(), jobTitle: z.string().max(80).optional(), employment: employment.optional(), locationIds: z.array(id).max(50).optional(), status: z.enum(["active", "on_leave", "ended"]).optional() })
      .parse(patch);
    return api.updateBusinessMember(await getSession(), id.parse(businessId), id.parse(memberId), v, ver.parse(version));
  });
}

export async function setOnboardingAction(businessId: string, memberId: string, itemId: string, done: boolean) {
  return run(async () => api.setOnboardingItem(await getSession(), id.parse(businessId), id.parse(memberId), id.parse(itemId), z.boolean().parse(done)));
}

export async function assignTrainingAction(businessId: string, memberId: string, input: { course: string; dueOn?: string }, k: string) {
  return run(async () => {
    const v = z.object({ course: z.string().max(80), dueOn: optDate }).parse(input);
    return api.assignTraining(await getSession(), id.parse(businessId), id.parse(memberId), { course: v.course, dueOn: v.dueOn || undefined }, key.parse(k));
  });
}

export async function completeTrainingAction(businessId: string, memberId: string, trainingId: string) {
  return run(async () => api.completeTraining(await getSession(), id.parse(businessId), id.parse(memberId), id.parse(trainingId)));
}

export async function addDocumentAction(businessId: string, memberId: string, input: { uploadId: string; name: string; kind: string; expiresOn?: string }, k: string) {
  return run(async () => {
    const v = z.object({ uploadId: id, name: z.string().max(120), kind: z.enum(["contract", "id", "certificate", "policy", "other"]), expiresOn: optDate }).parse(input);
    return api.addMemberDocument(await getSession(), id.parse(businessId), id.parse(memberId), { ...v, expiresOn: v.expiresOn || undefined }, key.parse(k));
  });
}

export async function removeDocumentAction(businessId: string, memberId: string, documentId: string) {
  return run(async () => api.removeMemberDocument(await getSession(), id.parse(businessId), id.parse(memberId), id.parse(documentId)));
}

export async function requestLeaveAction(businessId: string, memberId: string, input: { kind: string; from: string; to: string; note?: string }, k: string) {
  return run(async () => {
    const v = z.object({ kind: z.enum(["annual", "sick", "unpaid", "other"]), from: date, to: date, note: z.string().max(300).optional() }).parse(input);
    return api.requestLeave(await getSession(), id.parse(businessId), id.parse(memberId), v, key.parse(k));
  });
}

export async function decideLeaveAction(businessId: string, leaveId: string, decision: "approved" | "declined", version: number) {
  return run(async () => api.decideLeave(await getSession(), id.parse(businessId), id.parse(leaveId), z.enum(["approved", "declined"]).parse(decision), ver.parse(version)));
}

export async function addReviewAction(businessId: string, memberId: string, input: { period: string; rating: number; summary: string }, k: string) {
  return run(async () => {
    const v = z.object({ period: z.string().max(40), rating: z.number().int().min(1).max(5), summary: z.string().max(600) }).parse(input);
    return api.addReview(await getSession(), id.parse(businessId), id.parse(memberId), v, key.parse(k));
  });
}

export async function addGoalAction(businessId: string, memberId: string, input: { title: string; dueOn?: string }, k: string) {
  return run(async () => {
    const v = z.object({ title: z.string().max(120), dueOn: optDate }).parse(input);
    return api.addGoal(await getSession(), id.parse(businessId), id.parse(memberId), { title: v.title, dueOn: v.dueOn || undefined }, key.parse(k));
  });
}

export async function setRolePermissionsAction(businessId: string, forRole: string, permissions: string[]) {
  return run(async () => api.setBusinessRole(await getSession(), id.parse(businessId), gridRole.parse(forRole), z.array(perm).max(22).parse(permissions)));
}

// ---- Work ----------------------------------------------------------------------------------------------------------

const optId = z.union([id, z.literal("")]).optional();
export async function createTaskAction(
  businessId: string,
  input: { title: string; locationId: string; assigneeId?: string; dueOn?: string; priority: string; description?: string; projectId?: string; requiresApproval?: boolean; checklist?: string[] },
  k: string,
) {
  return run(async () => {
    const v = z
      .object({
        title: z.string().max(120),
        locationId: id,
        assigneeId: optId,
        dueOn: optDate,
        priority: z.enum(["low", "normal", "high"]),
        description: z.string().max(1000).optional(),
        projectId: optId,
        requiresApproval: z.boolean().optional(),
        checklist: z.array(z.string().max(120)).max(20).optional(),
      })
      .parse(input);
    return api.createBusinessTask(await getSession(), id.parse(businessId), { ...v, assigneeId: v.assigneeId || undefined, dueOn: v.dueOn || undefined, projectId: v.projectId || undefined }, key.parse(k));
  });
}

const taskStatus = z.enum(["open", "in_progress", "review", "done"]);
export async function setTaskStatusAction(businessId: string, taskId: string, status: string, version: number) {
  return run(async () => api.setBusinessTaskStatus(await getSession(), id.parse(businessId), id.parse(taskId), taskStatus.parse(status), ver.parse(version)));
}
export async function reviewTaskAction(businessId: string, taskId: string, outcome: string, note: string, version: number) {
  return run(async () => api.reviewBusinessTask(await getSession(), id.parse(businessId), id.parse(taskId), z.enum(["approved", "returned"]).parse(outcome), z.string().max(500).parse(note) || undefined, ver.parse(version)));
}
export async function setChecklistItemAction(businessId: string, taskId: string, itemId: string, done: boolean) {
  return run(async () => api.setBusinessChecklistItem(await getSession(), id.parse(businessId), id.parse(taskId), id.parse(itemId), z.boolean().parse(done)));
}

// ---- Projects and recurring checklists -----------------------------------------------------------------------------

export async function createProjectAction(businessId: string, input: { name: string; description?: string; locationId: string; clientId?: string; leadId?: string; dueOn?: string }, k: string) {
  return run(async () => {
    const v = z.object({ name: z.string().max(80), description: z.string().max(500).optional(), locationId: id, clientId: optId, leadId: optId, dueOn: optDate }).parse(input);
    return api.createBusinessProject(await getSession(), id.parse(businessId), { ...v, clientId: v.clientId || undefined, leadId: v.leadId || undefined, dueOn: v.dueOn || undefined }, key.parse(k));
  });
}
export async function setProjectStatusAction(businessId: string, projectId: string, status: string, version: number) {
  return run(async () => api.setBusinessProjectStatus(await getSession(), id.parse(businessId), id.parse(projectId), z.enum(["active", "on_hold", "done"]).parse(status), ver.parse(version)));
}
export async function createRecurringAction(
  businessId: string,
  input: { title: string; locationId: string; assigneeId?: string; items: string[]; repeat: { every: string; weekdays?: number[]; dayOfMonth?: number }; requiresApproval: boolean },
  k: string,
) {
  return run(async () => {
    const v = z
      .object({
        title: z.string().max(80),
        locationId: id,
        assigneeId: optId,
        items: z.array(z.string().max(120)).max(20),
        repeat: z.object({ every: z.enum(["day", "week", "month"]), weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(), dayOfMonth: z.number().int().min(1).max(28).optional() }),
        requiresApproval: z.boolean(),
      })
      .parse(input);
    return api.createBusinessRecurring(await getSession(), id.parse(businessId), { ...v, assigneeId: v.assigneeId || undefined }, key.parse(k));
  });
}
export async function setRecurringActiveAction(businessId: string, checklistId: string, active: boolean, version: number) {
  return run(async () => api.setBusinessRecurringActive(await getSession(), id.parse(businessId), id.parse(checklistId), z.boolean().parse(active), ver.parse(version)));
}

// ---- Scheduling and attendance -------------------------------------------------------------------------------------

const hm = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");
const shiftInput = z.object({ memberId: id, locationId: id, date, startTime: hm, endTime: hm, note: z.string().max(200).optional() });
type ShiftForm = { memberId: string; locationId: string; date: string; startTime: string; endTime: string; note?: string };

export async function createShiftAction(businessId: string, input: ShiftForm, k: string) {
  return run(async () => api.createBusinessShift(await getSession(), id.parse(businessId), shiftInput.parse(input), key.parse(k)));
}
export async function updateShiftAction(businessId: string, shiftId: string, input: ShiftForm, version: number) {
  return run(async () => api.updateBusinessShift(await getSession(), id.parse(businessId), id.parse(shiftId), shiftInput.parse(input), ver.parse(version)));
}
export async function deleteShiftAction(businessId: string, shiftId: string, version: number) {
  return run(async () => api.deleteBusinessShift(await getSession(), id.parse(businessId), id.parse(shiftId), ver.parse(version)));
}
/** Live rule check while the shift form is open (no save, no revalidation). */
export async function checkShiftAction(businessId: string, input: ShiftForm, shiftId?: string) {
  try {
    const v = shiftInput.safeParse(input);
    if (!v.success) return [];
    return await api.checkBusinessShift(await getSession(), id.parse(businessId), v.data, shiftId ? id.parse(shiftId) : undefined);
  } catch {
    return [];
  }
}
export async function clockInAction(businessId: string, input: { locationId: string; method: string; code?: string }, k: string) {
  return run(async () => {
    const v = z.object({ locationId: id, method: z.enum(["app", "qr"]), code: z.string().max(40).optional() }).parse(input);
    return api.businessClockIn(await getSession(), id.parse(businessId), v, key.parse(k));
  });
}
export async function clockOutAction(businessId: string, entryId: string) {
  return run(async () => api.businessClockOut(await getSession(), id.parse(businessId), id.parse(entryId)));
}
export async function submitTimesheetAction(businessId: string, timesheetId: string, version: number) {
  return run(async () => api.submitBusinessTimesheet(await getSession(), id.parse(businessId), id.parse(timesheetId), ver.parse(version)));
}
export async function decideTimesheetAction(businessId: string, timesheetId: string, decision: string, note: string, version: number) {
  return run(async () => api.decideBusinessTimesheet(await getSession(), id.parse(businessId), id.parse(timesheetId), z.enum(["approved", "rejected"]).parse(decision), z.string().max(500).parse(note) || undefined, ver.parse(version)));
}
export async function requestSwapAction(businessId: string, input: { shiftId: string; toMemberId: string; reason?: string }, k: string) {
  return run(async () => {
    const v = z.object({ shiftId: id, toMemberId: id, reason: z.string().max(300).optional() }).parse(input);
    return api.requestBusinessSwap(await getSession(), id.parse(businessId), v, key.parse(k));
  });
}
export async function decideSwapAction(businessId: string, swapId: string, decision: string, note: string, version: number) {
  return run(async () => api.decideBusinessSwap(await getSession(), id.parse(businessId), id.parse(swapId), z.enum(["approved", "declined"]).parse(decision), z.string().max(300).parse(note) || undefined, ver.parse(version)));
}
export async function cancelSwapAction(businessId: string, swapId: string, version: number) {
  return run(async () => api.cancelBusinessSwap(await getSession(), id.parse(businessId), id.parse(swapId), ver.parse(version)));
}

const clientInput = z.object({ name: z.string().max(80), contact: z.string().max(80), email: z.string().max(120), phone: z.string().max(30).optional(), address: z.string().max(200).optional(), locationId: id, status: z.enum(["active", "lead", "inactive"]) });
type ClientForm = { name: string; contact: string; email: string; phone?: string; address?: string; locationId: string; status: string };
export async function createClientAction(businessId: string, input: ClientForm, k: string) {
  return run(async () => api.createBusinessClient(await getSession(), id.parse(businessId), clientInput.parse(input), key.parse(k)));
}

export async function createBookingAction(businessId: string, input: { clientId: string; service: string; locationId: string; date: string; startTime: string; durationMinutes: number; staffId?: string; priceMinor: number }, k: string) {
  return run(async () => {
    const v = z
      .object({ clientId: id, service: z.string().max(80), locationId: id, date, startTime: z.string().regex(/^\d{2}:\d{2}$/, "Choose a start time."), durationMinutes: z.number().int(), staffId: z.union([id, z.literal("")]).optional(), priceMinor: z.number().int().min(0).max(100_000_000) })
      .parse(input);
    return api.createBusinessBooking(await getSession(), id.parse(businessId), { ...v, staffId: v.staffId || undefined }, key.parse(k));
  });
}

export async function setBookingStatusAction(businessId: string, bookingId: string, status: string, version: number) {
  return run(async () => api.setBookingStatus(await getSession(), id.parse(businessId), id.parse(bookingId), z.enum(["requested", "confirmed", "completed", "cancelled"]).parse(status), ver.parse(version)));
}


const attachment = z.object({ uploadId: id, name: z.string().max(200), contentType: z.string().max(120), size: z.number().int().min(0), durationSeconds: z.number().min(0).max(600).optional() });
export async function sendMessageAction(businessId: string, threadId: string, input: { body: string; replyToId?: string; attachments?: z.infer<typeof attachment>[] }, k: string) {
  return run(async () => {
    const v = z.object({ body: z.string().max(4000), replyToId: id.optional(), attachments: z.array(attachment).max(10).optional() }).parse(input);
    return api.sendBusinessMessage(await getSession(), id.parse(businessId), id.parse(threadId), v, key.parse(k));
  });
}
export async function createThreadAction(businessId: string, input: { kind: string; title?: string; description?: string; memberIds: string[] }, k: string) {
  return run(async () => {
    const v = z.object({ kind: z.enum(["group", "channel", "direct"]), title: z.string().max(60).optional(), description: z.string().max(200).optional(), memberIds: z.array(id).max(100) }).parse(input);
    return api.createBusinessThread(await getSession(), id.parse(businessId), v, key.parse(k));
  });
}
export async function editMessageAction(businessId: string, messageId: string, body: string) {
  return run(async () => api.editBusinessMessage(await getSession(), id.parse(businessId), id.parse(messageId), z.string().max(4000).parse(body)));
}
export async function deleteMessageAction(businessId: string, messageId: string) {
  return run(async () => api.deleteBusinessMessage(await getSession(), id.parse(businessId), id.parse(messageId)));
}
export async function reactMessageAction(businessId: string, messageId: string, emoji: string) {
  return run(async () => api.reactBusinessMessage(await getSession(), id.parse(businessId), id.parse(messageId), z.string().min(1).max(16).parse(emoji)));
}
export async function createPollAction(businessId: string, threadId: string, input: { question: string; options: string[]; multiple: boolean }, k: string) {
  return run(async () => {
    const v = z.object({ question: z.string().max(140), options: z.array(z.string().max(80)).max(10), multiple: z.boolean() }).parse(input);
    return api.createBusinessPoll(await getSession(), id.parse(businessId), id.parse(threadId), v, key.parse(k));
  });
}
export async function votePollAction(businessId: string, pollId: string, optionIds: string[]) {
  return run(async () => api.voteBusinessPoll(await getSession(), id.parse(businessId), id.parse(pollId), z.array(id).max(10).parse(optionIds)));
}

// ---- Billing -------------------------------------------------------------------------------------------------------

export async function previewPlanAction(businessId: string, p: string) {
  return run(async () => api.previewBusinessPlan(await getSession(), id.parse(businessId), plan.parse(p)));
}

export async function businessCheckoutAction(businessId: string, input: { plan: string; interval: string; slug: string }) {
  return run(async () =>
    api.businessCheckout(await getSession(), id.parse(businessId), { plan: plan.parse(input.plan), interval: interval.parse(input.interval), returnUrl: `/business/${slug.parse(input.slug)}/settings/billing` }),
  );
}

/** Called by the demo provider page (mock mode), as the provider's webhook would in real mode. */
export async function completeBusinessCheckoutAction(businessId: string, sessionId: string, outcome: "success" | "cancel") {
  return run(async () => api.completeBusinessCheckout(await getSession(), id.parse(businessId), id.parse(sessionId), outcome));
}

export async function downgradeAction(businessId: string, p: string, version: number) {
  return run(async () => api.downgradeBusiness(await getSession(), id.parse(businessId), plan.parse(p), ver.parse(version)));
}

/** Rows for a CSV export (built in the browser). Reads with the caller's own permissions, so it never widens access. */
export async function exportRowsAction(businessId: string, kind: "clients" | "invoices" | "team" | "bookings") {
  return run(async () => {
    const s = await getSession();
    const b = id.parse(businessId);
    switch (z.enum(["clients", "invoices", "team", "bookings"]).parse(kind)) {
      case "clients":
        return { header: ["Name", "Contact", "Email", "Status", "Bookings"], rows: (await api.businessClients(s, b, null)).map((c) => [c.name, c.contact, c.email, c.status, c.bookings]) };
      case "invoices":
        return { header: ["Number", "Client", "Issued", "Due", "Total", "Paid", "Balance", "Currency", "Status"], rows: (await api.businessInvoices(s, b, null)).map((i) => [i.number, i.clientName, i.issuedOn, i.dueOn, (i.totals.total.amountMinor / 100).toFixed(2), (i.paid.amountMinor / 100).toFixed(2), (i.balance.amountMinor / 100).toFixed(2), i.totals.total.currency, i.status]) };
      case "team":
        return { header: ["Name", "Email", "Job title", "Role", "Status", "Started"], rows: (await api.businessMembers(s, b, null)).map((m) => [m.name, m.email, m.jobTitle, m.role, m.status, m.startDate]) };
      case "bookings":
        return { header: ["Client", "Service", "Start", "End", "Status", "Price"], rows: (await api.businessBookings(s, b, null)).bookings.map((x) => [x.clientName, x.service, x.start, x.end, x.status, (x.price.amountMinor / 100).toFixed(2)]) };
    }
  });
}

// ---- Customers (Batch 3) ---------------------------------------------------------------------------------------------

const hm3 = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");
const optText = (n: number) => z.string().max(n).optional();
const money_ = z.number().int().min(0).max(1_000_000_000);

export async function updateClientAction(businessId: string, clientId: string, input: ClientForm, version: number) {
  return run(async () => api.updateBusinessClient(await getSession(), id.parse(businessId), id.parse(clientId), clientInput.parse(input), ver.parse(version)));
}
export async function addContactAction(businessId: string, clientId: string, input: { name: string; role?: string; email?: string; phone?: string; primary: boolean }) {
  return run(async () => {
    const v = z.object({ name: z.string().max(80), role: optText(60), email: optText(120), phone: optText(30), primary: z.boolean() }).parse(input);
    return api.addClientContact(await getSession(), id.parse(businessId), id.parse(clientId), { ...v, email: v.email || undefined, phone: v.phone || undefined, role: v.role || undefined });
  });
}
export async function removeContactAction(businessId: string, clientId: string, contactId: string) {
  return run(async () => api.removeClientContact(await getSession(), id.parse(businessId), id.parse(clientId), id.parse(contactId)));
}
export async function addNoteAction(businessId: string, clientId: string, body: string, k: string) {
  return run(async () => api.addClientNote(await getSession(), id.parse(businessId), id.parse(clientId), z.string().max(2000).parse(body), key.parse(k)));
}
export async function createFollowUpAction(businessId: string, input: { title: string; clientId?: string; inquiryId?: string; dueOn: string; assigneeId?: string; note?: string }, k: string) {
  return run(async () => {
    const v = z.object({ title: z.string().max(120), clientId: id.optional(), inquiryId: id.optional(), dueOn: date, assigneeId: z.union([id, z.literal("")]).optional(), note: optText(500) }).parse(input);
    return api.createFollowUp(await getSession(), id.parse(businessId), { ...v, assigneeId: v.assigneeId || undefined }, key.parse(k));
  });
}
export async function setFollowUpDoneAction(businessId: string, followUpId: string, done: boolean, version: number) {
  return run(async () => api.setFollowUpDone(await getSession(), id.parse(businessId), id.parse(followUpId), z.boolean().parse(done), ver.parse(version)));
}
const channel = z.enum(["web", "phone", "email", "walk_in", "portal"]);
export async function createInquiryAction(businessId: string, input: { name: string; email?: string; phone?: string; locationId: string; channel: string; serviceName?: string; message: string }, k: string) {
  return run(async () => {
    const v = z.object({ name: z.string().max(80), email: optText(120), phone: optText(30), locationId: id, channel, serviceName: optText(80), message: z.string().max(2000) }).parse(input);
    return api.createInquiry(await getSession(), id.parse(businessId), { ...v, email: v.email || undefined, phone: v.phone || undefined, serviceName: v.serviceName || undefined }, key.parse(k));
  });
}
export async function setInquiryStatusAction(businessId: string, inquiryId: string, status: string, version: number) {
  return run(async () => api.setInquiryStatus(await getSession(), id.parse(businessId), id.parse(inquiryId), z.enum(["new", "contacted", "won", "lost"]).parse(status), ver.parse(version)));
}
export async function convertInquiryAction(businessId: string, inquiryId: string, version: number, k: string) {
  return run(async () => api.convertInquiry(await getSession(), id.parse(businessId), id.parse(inquiryId), ver.parse(version), key.parse(k)));
}
export async function createAppointmentAction(businessId: string, input: { clientId: string; title: string; kind: string; date: string; startTime: string; durationMinutes: number; staffId?: string; note?: string }, k: string) {
  return run(async () => {
    const v = z.object({ clientId: id, title: z.string().max(120), kind: z.enum(["consultation", "site_survey", "review", "other"]), date, startTime: hm3, durationMinutes: z.number().int(), staffId: z.union([id, z.literal("")]).optional(), note: optText(500) }).parse(input);
    return api.createAppointment(await getSession(), id.parse(businessId), { ...v, staffId: v.staffId || undefined }, key.parse(k));
  });
}
export async function setAppointmentStatusAction(businessId: string, appointmentId: string, status: string, version: number) {
  return run(async () => api.setAppointmentStatus(await getSession(), id.parse(businessId), id.parse(appointmentId), z.enum(["done", "cancelled"]).parse(status), ver.parse(version)));
}

// ---- Services and work (Batch 3) -------------------------------------------------------------------------------------

const serviceInput = z.object({ name: z.string().max(80), description: optText(300), category: z.string().max(40), minutes: z.number().int(), priceMinor: money_, taxRateBps: z.number().int().min(0).max(5000), formIds: z.array(id).max(10), active: z.boolean() });
type ServiceForm = z.infer<typeof serviceInput>;
export async function createServiceAction(businessId: string, input: ServiceForm, k: string) {
  return run(async () => api.createBusinessService(await getSession(), id.parse(businessId), serviceInput.parse(input), key.parse(k)));
}
export async function updateServiceAction(businessId: string, serviceId: string, input: ServiceForm, version: number) {
  return run(async () => api.updateBusinessService(await getSession(), id.parse(businessId), id.parse(serviceId), serviceInput.parse(input), ver.parse(version)));
}
const dispatchInput = z.object({ staffIds: z.array(id).max(10), resourceIds: z.array(id).max(10), date, startTime: hm3, durationMinutes: z.number().int() });
type DispatchForm = z.infer<typeof dispatchInput>;
export async function createJobAction(businessId: string, input: { clientId: string; serviceId: string; instructions?: string; dispatch?: DispatchForm }, k: string) {
  return run(async () => {
    const v = z.object({ clientId: id, serviceId: id, instructions: optText(1000), dispatch: dispatchInput.optional() }).parse(input);
    return api.createBusinessJob(await getSession(), id.parse(businessId), v, key.parse(k));
  });
}
const jobStatus = z.enum(["requested", "scheduled", "dispatched", "in_progress", "completed", "verified"]);
export async function setJobStatusAction(businessId: string, jobId: string, status: string, note: string, version: number) {
  return run(async () => api.setBusinessJobStatus(await getSession(), id.parse(businessId), id.parse(jobId), jobStatus.parse(status), z.string().max(500).parse(note) || undefined, ver.parse(version)));
}
export async function dispatchJobAction(businessId: string, jobId: string, input: DispatchForm, version: number) {
  return run(async () => api.dispatchBusinessJob(await getSession(), id.parse(businessId), id.parse(jobId), dispatchInput.parse(input), ver.parse(version)));
}
/** Live clash check while the dispatch form is open (no save, no revalidation). */
export async function checkDispatchAction(businessId: string, jobId: string, input: DispatchForm) {
  try {
    const v = dispatchInput.safeParse(input);
    if (!v.success) return [];
    return await api.checkBusinessDispatch(await getSession(), id.parse(businessId), id.parse(jobId), v.data);
  } catch {
    return [];
  }
}
const answers = z.array(z.object({ fieldId: id, value: z.string().max(2000) })).max(40);
export async function jobCheckInAction(businessId: string, jobId: string, input: { method: string; code?: string; forms?: { formId: string; answers: { fieldId: string; value: string }[] }[] }, k: string) {
  return run(async () => {
    const v = z.object({ method: z.enum(["qr", "app"]), code: optText(40), forms: z.array(z.object({ formId: id, answers })).max(5).optional() }).parse(input);
    return api.jobCheckIn(await getSession(), id.parse(businessId), id.parse(jobId), v, key.parse(k));
  });
}
export async function jobCheckOutAction(businessId: string, jobId: string) {
  return run(async () => api.jobCheckOut(await getSession(), id.parse(businessId), id.parse(jobId)));
}
export async function submitJobFormAction(businessId: string, jobId: string, formId: string, input: { fieldId: string; value: string }[]) {
  return run(async () => api.submitJobForm(await getSession(), id.parse(businessId), id.parse(jobId), id.parse(formId), answers.parse(input)));
}
export async function createRequestAction(businessId: string, input: { clientId?: string; serviceId: string; preferredDate?: string; preferredTime: string; details: string }, k: string) {
  return run(async () => {
    const v = z.object({ clientId: id.optional(), serviceId: id, preferredDate: optDate, preferredTime: z.enum(["morning", "afternoon", "any"]), details: z.string().max(1000) }).parse(input);
    return api.createServiceRequest(await getSession(), id.parse(businessId), { ...v, preferredDate: v.preferredDate || undefined }, key.parse(k));
  });
}
export async function declineRequestAction(businessId: string, requestId: string, reason: string, version: number) {
  return run(async () => api.declineServiceRequest(await getSession(), id.parse(businessId), id.parse(requestId), z.string().max(500).parse(reason), ver.parse(version)));
}
export async function quoteRequestAction(businessId: string, requestId: string, version: number, k: string) {
  return run(async () => api.quoteServiceRequest(await getSession(), id.parse(businessId), id.parse(requestId), ver.parse(version), key.parse(k)));
}
export async function scheduleRequestAction(businessId: string, requestId: string, input: DispatchForm | null, version: number, k: string) {
  return run(async () => api.scheduleServiceRequest(await getSession(), id.parse(businessId), id.parse(requestId), input ? dispatchInput.parse(input) : null, ver.parse(version), key.parse(k)));
}
export async function createContractAction(businessId: string, input: { clientId: string; serviceId: string; repeat: { every: string; weekdays?: number[]; dayOfMonth?: number }; startTime: string; startOn: string; endOn?: string; staffId?: string; pricePerVisitMinor: number }, k: string) {
  return run(async () => {
    const v = z
      .object({ clientId: id, serviceId: id, repeat: z.object({ every: z.enum(["day", "week", "month"]), weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(), dayOfMonth: z.number().int().optional() }), startTime: hm3, startOn: date, endOn: optDate, staffId: z.union([id, z.literal("")]).optional(), pricePerVisitMinor: money_ })
      .parse(input);
    return api.createBusinessContract(await getSession(), id.parse(businessId), { ...v, endOn: v.endOn || undefined, staffId: v.staffId || undefined }, key.parse(k));
  });
}
export async function setContractStatusAction(businessId: string, contractId: string, status: string, version: number) {
  return run(async () => api.setBusinessContractStatus(await getSession(), id.parse(businessId), id.parse(contractId), z.enum(["active", "paused", "ended"]).parse(status), ver.parse(version)));
}
const formInput = z.object({
  name: z.string().max(80),
  description: optText(300),
  attachTo: z.enum(["job", "check_in"]),
  audience: z.enum(["staff", "customer"]),
  fields: z.array(z.object({ label: z.string().max(200), kind: z.enum(["text", "long_text", "number", "yes_no", "choice", "date", "signature"]), required: z.boolean(), options: z.array(z.string().max(80)).max(12).optional(), help: optText(200) })).max(30),
  serviceIds: z.array(id).max(50),
  active: z.boolean(),
});
type FormForm = z.infer<typeof formInput>;
export async function createFormAction(businessId: string, input: FormForm, k: string) {
  return run(async () => api.createBusinessForm(await getSession(), id.parse(businessId), formInput.parse(input), key.parse(k)));
}
export async function updateFormAction(businessId: string, formId: string, input: FormForm, version: number) {
  return run(async () => api.updateBusinessForm(await getSession(), id.parse(businessId), id.parse(formId), formInput.parse(input), ver.parse(version)));
}

// ---- Money (Batch 3) ---------------------------------------------------------------------------------------------------

const lineInput = z.object({ description: z.string().max(200), serviceId: id.optional(), quantity: z.number().min(0).max(10_000), unitMinor: money_, taxRateBps: z.number().int().min(0).max(5000) });
const quoteInput = z.object({ clientId: id, title: z.string().max(120), validUntil: date, lines: z.array(lineInput).max(40), note: optText(1000), requestId: id.optional() });
type QuoteForm = z.infer<typeof quoteInput>;
export async function createQuoteAction(businessId: string, input: QuoteForm, k: string) {
  return run(async () => api.createQuote(await getSession(), id.parse(businessId), quoteInput.parse(input), key.parse(k)));
}
export async function updateQuoteAction(businessId: string, quoteId: string, input: QuoteForm, version: number) {
  return run(async () => api.updateQuote(await getSession(), id.parse(businessId), id.parse(quoteId), quoteInput.parse(input), ver.parse(version)));
}
export async function sendQuoteAction(businessId: string, quoteId: string, version: number) {
  return run(async () => api.sendQuote(await getSession(), id.parse(businessId), id.parse(quoteId), ver.parse(version)));
}
export async function decideQuoteAction(businessId: string, quoteId: string, decision: string, note: string, version: number) {
  return run(async () => api.decideQuote(await getSession(), id.parse(businessId), id.parse(quoteId), z.enum(["accepted", "declined"]).parse(decision), z.string().max(500).parse(note) || undefined, ver.parse(version)));
}
export async function scheduleQuoteAction(businessId: string, quoteId: string, input: DispatchForm, version: number, k: string) {
  return run(async () => api.scheduleQuote(await getSession(), id.parse(businessId), id.parse(quoteId), dispatchInput.parse(input), ver.parse(version), key.parse(k)));
}
export async function invoiceQuoteAction(businessId: string, quoteId: string, version: number, k: string) {
  return run(async () => api.invoiceQuote(await getSession(), id.parse(businessId), id.parse(quoteId), ver.parse(version), key.parse(k)));
}
export async function createInvoiceAction(businessId: string, input: { clientId: string; dueOn: string; lines: z.infer<typeof lineInput>[]; jobId?: string }, k: string) {
  return run(async () => api.createInvoice(await getSession(), id.parse(businessId), z.object({ clientId: id, dueOn: date, lines: z.array(lineInput).max(40), jobId: id.optional() }).parse(input), key.parse(k)));
}
export async function sendInvoiceAction(businessId: string, invoiceId: string, version: number) {
  return run(async () => api.sendInvoice(await getSession(), id.parse(businessId), id.parse(invoiceId), ver.parse(version)));
}
export async function recordPaymentAction(businessId: string, invoiceId: string, input: { amountMinor: number; on: string; method: string; reference?: string }, version: number) {
  return run(async () => {
    const v = z.object({ amountMinor: money_, on: date, method: z.enum(["bank_transfer", "card", "cash", "cheque"]), reference: optText(60) }).parse(input);
    return api.recordInvoicePayment(await getSession(), id.parse(businessId), id.parse(invoiceId), { ...v, reference: v.reference || undefined }, ver.parse(version));
  });
}
export async function voidInvoiceAction(businessId: string, invoiceId: string, reason: string, version: number) {
  return run(async () => api.voidInvoice(await getSession(), id.parse(businessId), id.parse(invoiceId), z.string().max(500).parse(reason), ver.parse(version)));
}
export async function invoiceJobAction(businessId: string, jobId: string, k: string) {
  return run(async () => api.invoiceJob(await getSession(), id.parse(businessId), id.parse(jobId), key.parse(k)));
}
export async function createExpenseAction(businessId: string, input: { on: string; category: string; vendor: string; description?: string; amountMinor: number; taxMinor: number; locationId: string; jobId?: string; receipt?: { uploadId: string; name: string } }, k: string) {
  return run(async () => {
    const v = z
      .object({ on: date, category: z.enum(["supplies", "fuel", "equipment", "subcontractor", "travel", "other"]), vendor: z.string().max(80), description: optText(300), amountMinor: money_, taxMinor: money_, locationId: id, jobId: id.optional(), receipt: z.object({ uploadId: id, name: z.string().max(200) }).optional() })
      .parse(input);
    return api.createExpense(await getSession(), id.parse(businessId), v, key.parse(k));
  });
}
export async function decideExpenseAction(businessId: string, expenseId: string, decision: string, note: string, version: number) {
  return run(async () => api.decideExpense(await getSession(), id.parse(businessId), id.parse(expenseId), z.enum(["approved", "rejected"]).parse(decision), z.string().max(300).parse(note) || undefined, ver.parse(version)));
}
export async function finalisePayAction(businessId: string, weekStart: string) {
  return run(async () => api.finaliseBusinessPayRun(await getSession(), id.parse(businessId), date.parse(weekStart)));
}

// ---- Batch 4: inventory, compliance, AI, recognition, directory listing ------------------------------------------------

const upload = z.object({ uploadId: id, name: z.string().max(200) });
const count = z.number().int().min(0).max(1_000_000);
export async function createItemAction(businessId: string, input: { name: string; sku: string; category: string; unit: string; locationId: string; reorderLevel: number; reorderQty: number; unitCostMinor: number; supplierId?: string; onHand?: number }, k: string) {
  return run(async () => {
    const v = z.object({ name: z.string().max(80), sku: z.string().max(30), category: z.string().max(40), unit: z.string().max(20), locationId: id, reorderLevel: count, reorderQty: count, unitCostMinor: money_, supplierId: z.union([id, z.literal("")]).optional(), onHand: count.optional() }).parse(input);
    return api.createBusinessItem(await getSession(), id.parse(businessId), { ...v, supplierId: v.supplierId || undefined }, key.parse(k));
  });
}
export async function updateItemAction(businessId: string, itemId: string, input: { name?: string; sku?: string; category?: string; unit?: string; reorderLevel?: number; reorderQty?: number; unitCostMinor?: number; supplierId?: string; active?: boolean }, version: number) {
  return run(async () => {
    const v = z.object({ name: z.string().max(80).optional(), sku: z.string().max(30).optional(), category: z.string().max(40).optional(), unit: z.string().max(20).optional(), reorderLevel: count.optional(), reorderQty: count.optional(), unitCostMinor: money_.optional(), supplierId: z.union([id, z.literal("")]).optional(), active: z.boolean().optional() }).parse(input);
    return api.updateBusinessItem(await getSession(), id.parse(businessId), id.parse(itemId), v, ver.parse(version));
  });
}
export async function moveStockAction(businessId: string, itemId: string, input: { kind: string; quantity: number; note?: string }, version: number, k: string) {
  return run(async () => {
    const v = z.object({ kind: z.enum(["received", "used", "adjusted"]), quantity: z.number().int().min(-1_000_000).max(1_000_000), note: optText(200) }).parse(input);
    return api.moveBusinessStock(await getSession(), id.parse(businessId), id.parse(itemId), v, ver.parse(version), key.parse(k));
  });
}
export async function countStockAction(businessId: string, input: { locationId: string; counts: { itemId: string; counted: number }[]; note?: string }, k: string) {
  return run(async () => {
    const v = z.object({ locationId: id, counts: z.array(z.object({ itemId: id, counted: z.number().int() })).max(500), note: optText(200) }).parse(input);
    return api.countBusinessStock(await getSession(), id.parse(businessId), v, key.parse(k));
  });
}
const supplier = z.object({ name: z.string().max(80), contact: optText(80), email: z.string().max(120).optional(), phone: optText(40), categories: z.array(z.string().max(40)).max(10), leadDays: z.number().int() });
export async function createSupplierAction(businessId: string, input: { name: string; contact?: string; email?: string; phone?: string; categories: string[]; leadDays: number }, k: string) {
  return run(async () => api.createBusinessSupplier(await getSession(), id.parse(businessId), supplier.parse(input), key.parse(k)));
}
export async function updateSupplierAction(businessId: string, supplierId: string, input: { name?: string; contact?: string; email?: string; phone?: string; categories?: string[]; leadDays?: number; active?: boolean }, version: number) {
  return run(async () => api.updateBusinessSupplier(await getSession(), id.parse(businessId), id.parse(supplierId), supplier.partial().extend({ active: z.boolean().optional() }).parse(input), ver.parse(version)));
}
export async function createPurchaseAction(businessId: string, input: { supplierId: string; locationId: string; lines: { itemId: string; quantity: number }[]; neededBy?: string; note?: string }, k: string) {
  return run(async () => {
    const v = z.object({ supplierId: id, locationId: id, lines: z.array(z.object({ itemId: id, quantity: z.number().int() })).max(50), neededBy: optDate, note: optText(300) }).parse(input);
    return api.createBusinessPurchase(await getSession(), id.parse(businessId), { ...v, neededBy: v.neededBy || undefined }, key.parse(k));
  });
}
export async function purchaseStepAction(businessId: string, purchaseId: string, action: string, note: string, version: number) {
  return run(async () => api.businessPurchaseStep(await getSession(), id.parse(businessId), id.parse(purchaseId), z.enum(["approve", "reject", "order", "receive", "cancel"]).parse(action), z.string().max(300).parse(note) || undefined, ver.parse(version)));
}
const docKind = z.enum(["contract", "policy", "licence", "insurance", "other"]);
const docAccess = z.enum(["everyone", "managers", "finance", "owners"]);
export async function createDocumentAction(businessId: string, input: { title: string; kind: string; access: string; locationId?: string; issuer?: string; reference?: string; expiresOn?: string; reminderDays: number; file: { uploadId: string; name: string }; note?: string }, k: string) {
  return run(async () => {
    const v = z.object({ title: z.string().max(120), kind: docKind, access: docAccess, locationId: z.union([id, z.literal("")]).optional(), issuer: optText(120), reference: optText(60), expiresOn: optDate, reminderDays: z.number().int(), file: upload, note: optText(300) }).parse(input);
    return api.createBusinessDocument(await getSession(), id.parse(businessId), { ...v, locationId: v.locationId || undefined, expiresOn: v.expiresOn || undefined }, key.parse(k));
  });
}
export async function updateDocumentAction(businessId: string, documentId: string, input: { access?: string; expiresOn?: string; reminderDays?: number; file?: { uploadId: string; name: string }; note?: string }, version: number) {
  return run(async () => {
    const v = z.object({ access: docAccess.optional(), expiresOn: optDate, reminderDays: z.number().int().min(0).max(180).optional(), file: upload.optional(), note: optText(300) }).parse(input);
    return api.updateBusinessDocument(await getSession(), id.parse(businessId), id.parse(documentId), v, ver.parse(version));
  });
}
export async function createCertificationAction(businessId: string, input: { memberId: string; name: string; issuer?: string; number?: string; issuedOn?: string; expiresOn?: string; file?: { uploadId: string; name: string } }, k: string) {
  return run(async () => {
    const v = z.object({ memberId: id, name: z.string().max(120), issuer: optText(120), number: optText(60), issuedOn: optDate, expiresOn: optDate, file: upload.optional() }).parse(input);
    return api.createBusinessCertification(await getSession(), id.parse(businessId), { ...v, issuedOn: v.issuedOn || undefined, expiresOn: v.expiresOn || undefined }, key.parse(k));
  });
}
export async function renewCertificationAction(businessId: string, certificationId: string, input: { issuedOn?: string; expiresOn?: string; number?: string; file?: { uploadId: string; name: string } }, version: number) {
  return run(async () => {
    const v = z.object({ issuedOn: optDate, expiresOn: optDate, number: optText(60), file: upload.optional() }).parse(input);
    return api.updateBusinessCertification(await getSession(), id.parse(businessId), id.parse(certificationId), v, ver.parse(version));
  });
}
export async function complianceReminderAction(businessId: string, kind: string, itemId: string) {
  return run(async () => api.sendBusinessComplianceReminder(await getSession(), id.parse(businessId), z.enum(["document", "certification"]).parse(kind), id.parse(itemId)));
}
export async function aiSummarizeAction(businessId: string, input: { threadId?: string; notes?: string }) {
  return run(async () => api.businessAiSummarize(await getSession(), id.parse(businessId), z.object({ threadId: id.optional(), notes: z.string().max(8000).optional() }).parse(input)));
}
export async function decideSuggestionAction(businessId: string, suggestionId: string, decision: string, edits: { task?: { title?: string; assigneeId?: string; dueOn?: string; locationId?: string }; reminder?: { text?: string; dueOn?: string } } | undefined, version: number) {
  return run(async () => {
    const e = z.object({ task: z.object({ title: z.string().max(120).optional(), assigneeId: z.string().max(120).optional(), dueOn: z.string().max(10).optional(), locationId: id.optional() }).optional(), reminder: z.object({ text: z.string().max(200).optional(), dueOn: z.string().max(10).optional() }).optional() }).optional().parse(edits);
    return api.decideBusinessAiSuggestion(await getSession(), id.parse(businessId), id.parse(suggestionId), z.enum(["accept", "dismiss"]).parse(decision), e, ver.parse(version));
  });
}
export async function createReminderAction(businessId: string, input: { text: string; dueOn: string; memberId: string }, k: string) {
  return run(async () => api.createBusinessReminder(await getSession(), id.parse(businessId), z.object({ text: z.string().max(200), dueOn: z.string().max(10), memberId: id }).parse(input), key.parse(k)));
}
export async function setReminderDoneAction(businessId: string, reminderId: string, done: boolean, version: number) {
  return run(async () => api.setBusinessReminderDone(await getSession(), id.parse(businessId), id.parse(reminderId), z.boolean().parse(done), ver.parse(version)));
}
export async function giveRecognitionAction(businessId: string, input: { toIds: string[]; value: string; message: string; points: number }, k: string) {
  return run(async () => api.giveBusinessRecognition(await getSession(), id.parse(businessId), z.object({ toIds: z.array(id).max(10), value: z.string().max(60), message: z.string().max(500), points: z.number().int() }).parse(input), key.parse(k)));
}
export async function redeemRewardAction(businessId: string, rewardId: string, k: string) {
  return run(async () => api.redeemBusinessReward(await getSession(), id.parse(businessId), id.parse(rewardId), key.parse(k)));
}
export async function decideRedemptionAction(businessId: string, redemptionId: string, decision: string, version: number) {
  return run(async () => api.decideBusinessRedemption(await getSession(), id.parse(businessId), id.parse(redemptionId), z.enum(["approved", "declined"]).parse(decision), ver.parse(version)));
}
export async function updateListingAction(businessId: string, input: { listed: boolean; summary: string; areas: string[]; email?: string; phone?: string; website?: string }, version: number) {
  return run(async () => {
    const v = z.object({ listed: z.boolean(), summary: z.string().max(300), areas: z.array(z.string().max(60)).max(10), email: optText(120), phone: optText(40), website: optText(200) }).parse(input);
    const r = await api.updateBusinessListing(await getSession(), id.parse(businessId), v, ver.parse(version));
    revalidatePath("/directory", "layout");
    return r;
  });
}
