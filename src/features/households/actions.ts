"use server";

// Thin callers of the standalone HomeConnect service layer (M3). Each validates its input with zod, calls `api` and
// returns the data or the problem, then revalidates the household's routes. Payments are never optimistic.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/);
const id = z.string().min(1).max(120);
const key = z.string().min(8).max(80);
const ver = z.number().int().min(0);
const role = z.enum(["manager", "adult", "teen", "viewer"]);
const perm = z.enum(["members.manage", "staff.manage", "staff.message", "tasks.manage", "groceries.approve", "payroll.view", "budgets.view", "properties.manage", "maintenance.view", "assistant.use", "billing.manage"]);
const jobRole = z.enum(["housekeeper", "cook", "driver", "gardener", "nanny", "caregiver", "other"]);
const employmentType = z.enum(["full_time", "part_time", "live_in", "occasional"]);
const time = z.string().regex(/^\d{2}:\d{2}$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const plan = z.enum(["home", "family", "estate"]);
const interval = z.enum(["monthly", "annual"]);

async function run<T>(householdId: string | null, call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await call();
    void householdId;
    revalidatePath("/homeconnect", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    if (e instanceof z.ZodError)
      return { ok: false, problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", errors: e.issues.map((i) => ({ field: String(i.path[0] ?? "form"), code: i.code, message: i.message })) } };
    throw e;
  }
}

export async function createHouseholdAction(input: { name: string; timeZone: string; currency: string; key: string }) {
  return run(null, async () => {
    const v = z.object({ name: z.string().max(60), timeZone: z.string().max(60), currency: z.string().length(3), key }).parse(input);
    return api.createHousehold(await getSession(), { name: v.name, timeZone: v.timeZone, currency: v.currency }, v.key);
  });
}

export async function addMemberAction(householdId: string, input: { name: string; email: string; relation?: string; role: string; key: string }) {
  return run(householdId, async () => {
    const v = z.object({ name: z.string().max(80), email: z.string().max(120), relation: z.string().max(40).optional(), role, key }).parse(input);
    return api.addHouseholdMember(await getSession(), id.parse(householdId), { name: v.name, email: v.email, relation: v.relation, role: v.role }, v.key);
  });
}

export async function setMemberRoleAction(householdId: string, personId: string, newRole: string, version: number) {
  return run(householdId, async () => api.setHouseholdMemberRole(await getSession(), id.parse(householdId), id.parse(personId), role.parse(newRole), ver.parse(version)));
}

export async function setRolePermissionsAction(householdId: string, forRole: string, permissions: string[]) {
  return run(householdId, async () => api.setRolePermissions(await getSession(), id.parse(householdId), role.parse(forRole), z.array(perm).max(9).parse(permissions)));
}

export async function addPropertyAction(householdId: string, input: { name: string; kind: string; city: string; key: string }) {
  return run(householdId, async () => {
    const v = z.object({ name: z.string().max(60), kind: z.enum(["primary", "holiday", "rental", "other"]), city: z.string().max(80), key }).parse(input);
    return api.addProperty(await getSession(), id.parse(householdId), { name: v.name, kind: v.kind, city: v.city }, v.key);
  });
}

export async function assignTaskPropertyAction(householdId: string, taskId: string, propertyId: string, version: number) {
  return run(householdId, async () => api.assignTaskProperty(await getSession(), id.parse(householdId), id.parse(taskId), id.parse(propertyId), ver.parse(version)));
}

export async function inviteStaffAction(householdId: string, input: { name: string; jobRole: string; employmentType: string; email?: string; phone?: string; propertyIds: string[]; key: string }) {
  return run(householdId, async () => {
    const v = z
      .object({ name: z.string().max(80), jobRole, employmentType, email: z.string().max(120).optional(), phone: z.string().max(30).optional(), propertyIds: z.array(id).max(20), key })
      .parse(input);
    const { key: k, ...rest } = v;
    return api.inviteHouseholdStaff(await getSession(), id.parse(householdId), rest, k);
  });
}

const staffPatch = z.object({
  jobRole: jobRole.optional(),
  jobTitle: z.string().max(60).optional(),
  employmentType: employmentType.optional(),
  schedule: z.array(z.object({ weekday: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), start: time, end: time })).max(7).optional(),
  propertyIds: z.array(id).max(20).optional(),
  status: z.enum(["invited", "active", "on_leave", "ended"]).optional(),
  leaveUntil: date.optional(),
  endReason: z.string().max(200).optional(),
});

export async function updateStaffAction(householdId: string, staffId: string, patch: z.input<typeof staffPatch>, version: number) {
  return run(householdId, async () => api.updateHouseholdStaff(await getSession(), id.parse(householdId), id.parse(staffId), staffPatch.parse(patch), ver.parse(version)));
}

const docInput = z.object({
  uploadId: id,
  name: z.string().trim().min(1, "Choose a file.").max(120),
  kind: z.enum(["contract", "id", "certificate", "other"]),
  sizeBytes: z.number().int().min(1).max(10 * 1024 * 1024, "Choose a file up to 10 MB."),
  contentType: z.string().max(120),
  expiresOn: date.optional(),
});
export async function inviteStaffLoginAction(householdId: string, staffId: string, input: { via: string; email?: string; phone?: string }, k: string) {
  return run(householdId, async () => {
    const v = z.object({ via: z.enum(["email", "phone"]), email: z.string().max(120).optional(), phone: z.string().max(30).optional() }).parse(input);
    return api.inviteStaffLogin(await getSession(), id.parse(householdId), id.parse(staffId), v, key.parse(k));
  });
}

export async function addStaffDocumentAction(householdId: string, staffId: string, input: z.input<typeof docInput>, k: string) {
  return run(householdId, async () => api.addStaffDocument(await getSession(), id.parse(householdId), id.parse(staffId), docInput.parse(input), key.parse(k)));
}
export async function removeStaffDocumentAction(householdId: string, staffId: string, documentId: string, version: number) {
  return run(householdId, async () => api.removeStaffDocument(await getSession(), id.parse(householdId), id.parse(staffId), id.parse(documentId), ver.parse(version)));
}

export async function sendStaffMessageAction(householdId: string, staffId: string, body: string, k: string) {
  return run(householdId, async () => api.sendStaffMessage(await getSession(), id.parse(householdId), id.parse(staffId), z.string().max(2000).parse(body), key.parse(k)));
}

export async function householdCheckoutAction(householdId: string, input: { plan: string; interval: string; slug: string }) {
  return run(householdId, async () =>
    api.householdCheckout(await getSession(), id.parse(householdId), { plan: plan.parse(input.plan), interval: interval.parse(input.interval), returnUrl: `/homeconnect/${slug.parse(input.slug)}/billing` }),
  );
}

/** Called by the demo provider page (mock mode), as the provider's webhook would in real mode. */
export async function completeHouseholdCheckoutAction(householdId: string, sessionId: string, outcome: "success" | "cancel") {
  return run(householdId, async () => api.completeHouseholdCheckout(await getSession(), id.parse(householdId), id.parse(sessionId), outcome));
}

export async function upgradeHouseholdAction(householdId: string, input: { plan: string; interval: string; key: string; slug: string }) {
  return run(householdId, async () =>
    api.upgradeHousehold(await getSession(), id.parse(householdId), { plan: plan.parse(input.plan), interval: interval.parse(input.interval), returnUrl: `/homeconnect/${slug.parse(input.slug)}/billing` }, key.parse(input.key)),
  );
}

// ---- Household operations (M3 Batch 3) ----------------------------------------------------------------------------

const minor = z.number().int().min(0).max(1_000_000_000);
const assignee = z.object({ kind: z.enum(["vendor", "staff"]), id }).optional();

export async function saveSalaryAction(householdId: string, staffId: string, input: { basis: string; rateMinor: number; period: string; overtimeMultiplier: number; standardHoursPerWeek: number; effectiveFrom: string }, version: number) {
  return run(householdId, async () => {
    const v = z.object({ basis: z.enum(["salary", "hourly"]), rateMinor: minor, period: z.enum(["weekly", "biweekly", "monthly"]), overtimeMultiplier: z.number().min(1).max(3), standardHoursPerWeek: z.number().min(1).max(80), effectiveFrom: date }).parse(input);
    return api.saveSalary(await getSession(), id.parse(householdId), id.parse(staffId), v, ver.parse(version));
  });
}

export async function createPayPeriodAction(householdId: string, input: { from: string; to: string }, k: string) {
  return run(householdId, async () => api.createPayPeriod(await getSession(), id.parse(householdId), z.object({ from: date, to: date }).parse(input), key.parse(k)));
}

export async function addPayAdjustmentAction(householdId: string, periodId: string, staffId: string, input: { kind: string; label: string; amountMinor: number }, k: string) {
  return run(householdId, async () => {
    const v = z.object({ kind: z.enum(["bonus", "deduction", "advance"]), label: z.string().max(80), amountMinor: minor }).parse(input);
    return api.addPayAdjustment(await getSession(), id.parse(householdId), id.parse(periodId), id.parse(staffId), v, key.parse(k));
  });
}

export async function removePayAdjustmentAction(householdId: string, periodId: string, staffId: string, adjustmentId: string, version: number) {
  return run(householdId, async () => api.removePayAdjustment(await getSession(), id.parse(householdId), id.parse(periodId), id.parse(staffId), id.parse(adjustmentId), ver.parse(version)));
}

export async function approvePayPeriodAction(householdId: string, periodId: string, version: number) {
  return run(householdId, async () => api.approvePayPeriod(await getSession(), id.parse(householdId), id.parse(periodId), ver.parse(version)));
}

export async function recordPaymentAction(householdId: string, periodId: string, staffId: string, input: { status: string; paidOn: string; method: string; reference?: string; receipt?: { uploadId: string; name: string } }, version: number) {
  return run(householdId, async () => {
    const v = z
      .object({ status: z.enum(["paid", "failed"]), paidOn: date, method: z.enum(["bank_transfer", "cash", "mobile_money", "cheque"]), reference: z.string().max(60).optional(), receipt: z.object({ uploadId: id, name: z.string().max(200) }).optional() })
      .parse(input);
    return api.recordPayment(await getSession(), id.parse(householdId), id.parse(periodId), id.parse(staffId), v, ver.parse(version));
  });
}

const category = z.enum(["groceries", "staff", "maintenance", "utilities", "other"]);

export async function setHouseholdBudgetAction(householdId: string, cat: string, amountMinor: number) {
  return run(householdId, async () => api.setHouseholdBudget(await getSession(), id.parse(householdId), category.parse(cat), minor.parse(amountMinor)));
}

export async function addHouseholdExpenseAction(householdId: string, input: { date: string; category: string; propertyId?: string; description: string; amountMinor: number }, k: string) {
  return run(householdId, async () => {
    const v = z.object({ date, category: z.enum(["utilities", "other"]), propertyId: id.optional(), description: z.string().max(80), amountMinor: minor }).parse(input);
    return api.addHouseholdExpense(await getSession(), id.parse(householdId), v, key.parse(k));
  });
}

const scheduleInput = z.object({
  title: z.string().max(80),
  propertyId: id,
  every: z.number().int().min(1).max(52),
  unit: z.enum(["week", "month", "year"]),
  nextDue: date,
  remindDaysBefore: z.number().int().min(0).max(60),
  assignee,
  estimatedMinor: minor.optional(),
  notes: z.string().max(500).optional(),
});

export async function saveMaintenanceScheduleAction(householdId: string, scheduleId: string | null, input: z.input<typeof scheduleInput>, version: number | null, k: string) {
  return run(householdId, async () => api.saveMaintenanceSchedule(await getSession(), id.parse(householdId), scheduleId ? id.parse(scheduleId) : null, scheduleInput.parse(input), version === null ? null : ver.parse(version), key.parse(k)));
}

export async function setMaintenanceScheduleActiveAction(householdId: string, scheduleId: string, active: boolean, version: number) {
  return run(householdId, async () => api.setMaintenanceScheduleActive(await getSession(), id.parse(householdId), id.parse(scheduleId), z.boolean().parse(active), ver.parse(version)));
}

export async function completeMaintenanceAction(householdId: string, scheduleId: string, input: { date: string; assignee?: { kind: string; id: string }; costMinor?: number; notes?: string }, k: string) {
  return run(householdId, async () => {
    const v = z.object({ date, assignee, costMinor: minor.optional(), notes: z.string().max(500).optional() }).parse(input);
    return api.completeMaintenance(await getSession(), id.parse(householdId), id.parse(scheduleId), v, key.parse(k));
  });
}

export async function logMaintenanceJobAction(householdId: string, input: { title: string; propertyId: string; date: string; assignee?: { kind: string; id: string }; costMinor?: number; notes?: string }, k: string) {
  return run(householdId, async () => {
    const v = z.object({ title: z.string().max(80), propertyId: id, date, assignee, costMinor: minor.optional(), notes: z.string().max(500).optional() }).parse(input);
    return api.logMaintenanceJob(await getSession(), id.parse(householdId), v, key.parse(k));
  });
}

const vendorInput = z.object({
  name: z.string().max(80),
  serviceType: z.enum(["hvac", "plumbing", "electrical", "cleaning", "garden", "pool", "pest", "appliance", "general", "other"]),
  contactName: z.string().max(80).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
});

export async function saveVendorAction(householdId: string, vendorId: string | null, input: z.input<typeof vendorInput>, version: number | null, k: string) {
  return run(householdId, async () => api.saveVendor(await getSession(), id.parse(householdId), vendorId ? id.parse(vendorId) : null, vendorInput.parse(input), version === null ? null : ver.parse(version), key.parse(k)));
}

export async function setVendorArchivedAction(householdId: string, vendorId: string, archived: boolean, version: number) {
  return run(householdId, async () => api.setVendorArchived(await getSession(), id.parse(householdId), id.parse(vendorId), z.boolean().parse(archived), ver.parse(version)));
}

const ruleInput = z.object({
  name: z.string().max(60),
  kind: z.enum(["perfect_attendance", "tasks_completed", "custom"]),
  threshold: z.number().int().min(1).max(500).optional(),
  periodDays: z.number().int().min(7).max(90),
  points: z.number().int().min(0).max(1000),
  bonusMinor: minor.optional(),
  active: z.boolean(),
});

export async function saveRewardRuleAction(householdId: string, ruleId: string | null, input: z.input<typeof ruleInput>, version: number | null, k: string) {
  return run(householdId, async () => api.saveRewardRule(await getSession(), id.parse(householdId), ruleId ? id.parse(ruleId) : null, ruleInput.parse(input), version === null ? null : ver.parse(version), key.parse(k)));
}

export async function giveAwardAction(householdId: string, input: { ruleId: string; staffId: string; note?: string }, k: string) {
  return run(householdId, async () => api.giveAward(await getSession(), id.parse(householdId), z.object({ ruleId: id, staffId: id, note: z.string().max(300).optional() }).parse(input), key.parse(k)));
}

export async function requestBonusAction(householdId: string, input: { staffId: string; amountMinor: number; reason: string }, k: string) {
  return run(householdId, async () => api.requestBonus(await getSession(), id.parse(householdId), z.object({ staffId: id, amountMinor: minor, reason: z.string().max(160) }).parse(input), key.parse(k)));
}

export async function decideBonusAction(householdId: string, bonusId: string, decision: string, reason: string | undefined, version: number) {
  return run(householdId, async () => api.decideBonus(await getSession(), id.parse(householdId), id.parse(bonusId), z.enum(["approve", "decline"]).parse(decision), z.string().max(200).optional().parse(reason), ver.parse(version)));
}

export async function askAssistantAction(householdId: string, prompt: string, k: string) {
  return run(householdId, async () => api.askHouseholdAssistant(await getSession(), id.parse(householdId), z.string().max(1000).parse(prompt), key.parse(k)));
}

const proposal = z.object({ id, kind: z.enum(["checklist", "reminder", "shopping"]), title: z.string().max(200), detail: z.string().max(500), items: z.array(z.string().max(120)).max(30), date: date.optional(), assignee: z.object({ id, name: z.string() }).optional() });

export async function applyAssistantProposalAction(householdId: string, input: z.input<typeof proposal>, k: string) {
  return run(householdId, async () => api.applyAssistantProposal(await getSession(), id.parse(householdId), proposal.parse(input), key.parse(k)));
}

export async function setReminderDoneAction(householdId: string, reminderId: string, done: boolean, version: number) {
  return run(householdId, async () => api.setReminderDone(await getSession(), id.parse(householdId), id.parse(reminderId), z.boolean().parse(done), ver.parse(version)));
}

// ---- Staff hiring (Batch 4) ---------------------------------------------------------------------------------------

export async function requestContactAction(householdId: string, listingId: string, message: string, k: string) {
  return run(householdId, async () => api.requestContact(await getSession(), id.parse(householdId), id.parse(listingId), { message: z.string().max(1000).parse(message) }, key.parse(k)));
}
export async function recordConsentAction(householdId: string, appId: string, decision: string, version: number) {
  return run(householdId, async () => api.recordConsent(await getSession(), id.parse(householdId), id.parse(appId), z.enum(["granted", "declined"]).parse(decision), ver.parse(version)));
}
const interviewInput = z.object({ date, time, mode: z.enum(["in_person", "video", "phone"]), location: z.string().max(120).optional() });
export async function scheduleInterviewAction(householdId: string, appId: string, input: z.input<typeof interviewInput>, version: number) {
  return run(householdId, async () => api.scheduleInterview(await getSession(), id.parse(householdId), id.parse(appId), interviewInput.parse(input), ver.parse(version)));
}
export async function recordInterviewAction(householdId: string, appId: string, input: { outcome: string; notes?: string }, version: number) {
  return run(householdId, async () =>
    api.recordInterview(await getSession(), id.parse(householdId), id.parse(appId), z.object({ outcome: z.enum(["passed", "not_passed"]), notes: z.string().max(1000).optional() }).parse(input), ver.parse(version)),
  );
}
export async function recordCheckAction(householdId: string, appId: string, checkId: string, input: { status: string; detail: string }, version: number) {
  return run(householdId, async () =>
    api.recordCheck(await getSession(), id.parse(householdId), id.parse(appId), id.parse(checkId), z.object({ status: z.enum(["verified", "failed"]), detail: z.string().max(500) }).parse(input), ver.parse(version)),
  );
}
const offerInput = z.object({ jobRole, employmentType, startDate: date, payMinor: z.number().int().min(1).max(100_000_000), payPer: z.enum(["hour", "month"]), propertyIds: z.array(id).max(20) });
export async function sendOfferAction(householdId: string, appId: string, input: z.input<typeof offerInput>, version: number) {
  return run(householdId, async () => api.sendOffer(await getSession(), id.parse(householdId), id.parse(appId), offerInput.parse(input), ver.parse(version)));
}
export async function recordOfferAnswerAction(householdId: string, appId: string, decision: string, version: number) {
  return run(householdId, async () => api.recordOfferAnswer(await getSession(), id.parse(householdId), id.parse(appId), z.enum(["accepted", "declined"]).parse(decision), ver.parse(version)));
}
export async function assignCandidateAction(householdId: string, appId: string, version: number, k: string) {
  return run(householdId, async () => api.assignCandidate(await getSession(), id.parse(householdId), id.parse(appId), ver.parse(version), key.parse(k)));
}
export async function addHiringNoteAction(householdId: string, appId: string, body: string, k: string) {
  return run(householdId, async () => api.addHiringNote(await getSession(), id.parse(householdId), id.parse(appId), z.string().max(1000).parse(body), key.parse(k)));
}
export async function closeApplicationAction(householdId: string, appId: string, version: number) {
  return run(householdId, async () => api.closeApplication(await getSession(), id.parse(householdId), id.parse(appId), ver.parse(version)));
}

// ---- CampConnect integration (Batch 4) ----------------------------------------------------------------------------

const shareKeys = z.array(z.enum(["staff_schedule_times", "staff_names", "staff_leave"])).max(3);
export async function connectCampAction(householdId: string, campId: string, shares: string[], k: string) {
  return run(householdId, async () => api.connectCamp(await getSession(), id.parse(householdId), id.parse(campId), shareKeys.parse(shares), key.parse(k)));
}
export async function setCampSharesAction(householdId: string, shares: string[], version: number) {
  return run(householdId, async () => api.setCampShares(await getSession(), id.parse(householdId), shareKeys.parse(shares), ver.parse(version)));
}
export async function disconnectCampAction(householdId: string, version: number) {
  return run(householdId, async () => api.disconnectCamp(await getSession(), id.parse(householdId), ver.parse(version)));
}

// ---- Staff workspace (Batch 4): the staff member's own messages -----------------------------------------------------

export async function sendStaffSelfMessageAction(householdId: string, body: string, k: string) {
  return run(householdId, async () => api.sendStaffSelfMessage(await getSession(), id.parse(householdId), z.string().max(2000).parse(body), key.parse(k)));
}
