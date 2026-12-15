"use server";

// Thin callers of the HomeConnect service layer. Each validates its input with zod, calls `api` and returns the data
// or the problem. Mutations carry the form's Idempotency-Key; versioned records also carry the version the screen
// loaded. Household-side calls never take a household id (the API derives it from the session).

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const id = z.string().min(1).max(120);
const key = z.string().min(8).max(80);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const time = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");
const ver = z.number().int().min(0);
const iso = z.string().min(10).max(40);
const camp = z.object({ campId: id });
const wd = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
const money = z.object({ amountMinor: z.number().int().min(0).max(100_000_000), currency: z.string().length(3) });
const note = z.string().max(500).optional();

const recurrence = z.object({
  type: z.enum(["one_time", "daily", "weekly", "weekdays", "biweekly", "monthly", "custom"]),
  weekdays: z.array(wd).max(7).optional(),
  interval: z.number().int().min(1).max(365).optional(),
  unit: z.enum(["day", "week", "month"]).optional(),
  startDate: date,
  endDate: date.optional(),
  count: z.number().int().min(1).max(500).optional(),
  dueTime: time.optional(),
  skipDates: z.array(date).max(60).optional(),
});
const leaveRule = z.object({ mode: z.enum(["skip", "reassign"]), fallbackPersonId: id.optional() });
const taskInput = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(120),
  details: z.string().max(1000).optional(),
  assigneeId: id,
  recurrence,
  leaveRule: leaveRule.optional(),
  requiresVerification: z.boolean(),
  checklistTemplateId: id.optional(),
  acknowledgeOutsideHours: z.boolean().optional(),
  propertyId: id.optional(),
});
const scheduleDays = z.array(z.object({ weekday: wd, start: time, end: time })).max(7);
const permission = z.enum(["request_groceries", "shop", "view_meal_plan"]);
const employment = z.object({
  jobRole: z.enum(["housekeeper", "cook", "driver", "gardener", "nanny", "caregiver", "other"]),
  jobTitle: z.string().max(60).optional(),
  employmentType: z.enum(["full_time", "part_time", "live_in", "occasional"]),
  startDate: date,
  pay: z.object({ amount: money, frequency: z.enum(["hourly", "weekly", "monthly"]) }).optional(),
  permissions: z.array(permission).max(3),
});
const checklistItems = z.array(z.object({ id: id.optional(), label: z.string().trim().min(1, "Enter the step.").max(120), required: z.boolean() })).min(1, "Add at least one step.").max(40);
const checklistInput = z.object({ title: z.string().trim().min(1, "Enter a title.").max(80), items: checklistItems, assigneeId: id, recurrence, leaveRule: leaveRule.optional(), fromTemplateId: id.optional() });
const templateInput = z.object({ title: z.string().trim().min(1, "Enter a title.").max(80), items: z.array(z.object({ label: z.string().trim().min(1).max(120), required: z.boolean() })).min(1).max(40) });
const unit = z.enum(["each", "pack", "kg", "g", "l", "ml", "dozen", "bunch"]);
const category = z.enum(["produce", "dairy", "meat_fish", "bakery", "pantry", "frozen", "household", "personal_care", "other"]);
const priority = z.enum(["low", "normal", "urgent"]);
const groceryInput = z.object({
  name: z.string().trim().min(1, "Enter the item.").max(80),
  quantity: z.number().positive("Enter a quantity.").max(9999),
  unit,
  store: z.string().max(60).optional(),
  category,
  priority,
  budgetLabel: z.string().max(40).optional(),
  estimatedCost: money.optional(),
  mealEntryRef: z.object({ weekStart: date, entryId: id }).optional(),
  note: z.string().max(300).optional(),
});
const tick = z.object({ done: z.boolean(), clientAt: iso });
const purchase = z.object({ state: z.enum(["purchased", "not_available", "open"]), actualCost: money.optional(), clientAt: iso });
const receipt = z.object({ uploadIds: z.array(id).min(1, "Attach the receipt.").max(5), totalPaid: money, purchasedAt: date, allowDuplicate: z.boolean().optional() });
const ingredient = z.object({ name: z.string().trim().min(1).max(80), quantity: z.number().positive().max(9999), unit, category });
const mealEntry = z.object({
  date,
  meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  title: z.string().max(80).optional(),
  servings: z.number().int().min(1).max(50).optional(),
  notes: z.string().max(300).optional(),
  ingredients: z.array(ingredient).max(30).optional(),
});
const location = z.enum(["pantry", "fridge", "freezer", "other"]);

async function run<S extends z.ZodType, T>(schema: S, input: unknown, fn: (d: z.infer<S>, s: Awaited<ReturnType<typeof getSession>>) => Promise<T>): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      problem: {
        status: 422,
        code: "validation_failed",
        title: "Check the highlighted fields",
        errors: parsed.error.issues.map((i) => ({ field: i.path.map(String).join("."), code: i.code, message: i.message })),
      },
    };
  const session = await getSession();
  try {
    return { ok: true, data: await fn(parsed.data, session) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

// ---- People and staff (HCL-02, HCL-03) ----
export const updateMemberRoleAction = async (input: unknown) =>
  run(camp.extend({ personId: id, role: z.enum(["manager", "contributor"]), version: ver }), input, (d, s) => api.hcUpdateMemberRole(s, d.campId, d.personId, d.role, d.version));
export const searchCandidatesAction = async (input: unknown) => run(camp.extend({ q: z.string().max(80) }), input, async (d, s) => (await api.hcStaffCandidates(s, d.campId, d.q)).items);
export const addStaffAction = async (input: unknown) =>
  run(
    camp.extend({
      key,
      source: z.enum(["account", "listing", "invite"]),
      staffUserId: id.optional(),
      listingId: id.optional(),
      invite: z.object({ name: z.string().trim().min(1, "Enter their name.").max(80), email: z.string().email("Enter a valid email.").optional(), phone: z.string().min(6, "Enter a phone number.").max(30).optional() }).optional(),
      employment,
      schedule: z.object({ days: scheduleDays }),
    }),
    input,
    (d, s) => api.hcAddStaff(s, d.campId, { source: d.source, staffUserId: d.staffUserId, listingId: d.listingId, invite: d.invite, employment: d.employment, schedule: d.schedule }, d.key),
  );
export const updateEmploymentAction = async (input: unknown) =>
  run(camp.extend({ staffId: id, version: ver, employment: employment.partial() }), input, (d, s) => api.hcUpdateEmployment(s, d.campId, d.staffId, d.employment, d.version));
export const updateScheduleAction = async (input: unknown) =>
  run(camp.extend({ staffId: id, version: ver, days: scheduleDays }), input, (d, s) => api.hcUpdateSchedule(s, d.campId, d.staffId, d.days, d.version));
export const endEmploymentAction = async (input: unknown) =>
  run(camp.extend({ staffId: id, key, endDate: date, reason: z.string().max(300).optional() }), input, (d, s) => api.hcEndEmployment(s, d.campId, d.staffId, { endDate: d.endDate, reason: d.reason }, d.key));
export const resendInvitationAction = async (input: unknown) => run(camp.extend({ staffId: id }), input, (d, s) => api.hcResendInvitation(s, d.campId, d.staffId));

// ---- Tasks (HCL-04, HCL-05) ----
export const createTaskAction = async (input: unknown) => run(camp.extend({ key, task: taskInput }), input, (d, s) => api.hcCreateTask(s, d.campId, d.task, d.key));
export const updateTaskAction = async (input: unknown) =>
  run(camp.extend({ taskId: id, version: ver, patch: taskInput.partial().extend({ scope: z.enum(["this", "future"]), occurrenceId: id }) }), input, (d, s) =>
    api.hcUpdateTask(s, d.campId, d.taskId, d.patch, d.version),
  );
export const transitionAction = async (input: unknown) =>
  run(camp.extend({ key, taskId: id, occurrenceId: id, action: z.enum(["start", "complete", "verify", "send_back", "skip"]), note, clientAt: iso.optional() }), input, (d, s) =>
    api.hcTransition(s, d.campId, d.taskId, d.occurrenceId, { action: d.action, note: d.note, clientAt: d.clientAt }, d.key),
  );
export const tickTaskItemAction = async (input: unknown) =>
  run(camp.extend({ key, taskId: id, occurrenceId: id, itemId: id, tick }), input, (d, s) => api.hcTickTaskItem(s, d.campId, d.taskId, d.occurrenceId, d.itemId, d.tick, d.key));
export const reassignAction = async (input: unknown) =>
  run(camp.extend({ key, taskId: id, occurrenceId: id, assigneeId: id, scope: z.enum(["this", "future"]) }), input, (d, s) =>
    api.hcReassign(s, d.campId, d.taskId, d.occurrenceId, { assigneeId: d.assigneeId, scope: d.scope }, d.key),
  );
export const archiveTaskAction = async (input: unknown) =>
  run(camp.extend({ key, taskId: id, restore: z.boolean() }), input, (d, s) => (d.restore ? api.hcRestoreTask(s, d.campId, d.taskId, d.key) : api.hcArchiveTask(s, d.campId, d.taskId, d.key)));

// ---- Checklists and templates (HCL-06) ----
export const createChecklistAction = async (input: unknown) => run(camp.extend({ key, checklist: checklistInput }), input, (d, s) => api.hcCreateChecklist(s, d.campId, d.checklist, d.key));
export const updateChecklistAction = async (input: unknown) =>
  run(camp.extend({ checklistId: id, version: ver, checklist: checklistInput.extend({ effectiveFrom: date }) }), input, (d, s) => api.hcUpdateChecklist(s, d.campId, d.checklistId, d.checklist, d.version));
export const archiveChecklistAction = async (input: unknown) =>
  run(camp.extend({ key, checklistId: id, archive: z.boolean() }), input, (d, s) => api.hcArchiveChecklist(s, d.campId, d.checklistId, d.archive, d.key));
export const tickChecklistAction = async (input: unknown) =>
  run(camp.extend({ key, checklistId: id, date, itemId: id, tick }), input, (d, s) => api.hcTickChecklist(s, d.campId, d.checklistId, d.date, d.itemId, d.tick, d.key));
export const createTemplateAction = async (input: unknown) => run(camp.extend({ key, template: templateInput }), input, (d, s) => api.hcCreateTemplate(s, d.campId, d.template, d.key));
export const updateTemplateAction = async (input: unknown) =>
  run(camp.extend({ templateId: id, version: ver, template: templateInput }), input, (d, s) => api.hcUpdateTemplate(s, d.campId, d.templateId, d.template, d.version));
export const archiveTemplateAction = async (input: unknown) =>
  run(camp.extend({ key, templateId: id, archive: z.boolean() }), input, (d, s) => api.hcArchiveTemplate(s, d.campId, d.templateId, d.archive, d.key));

// ---- Groceries (HCL-07) ----
export const createGroceryAction = async (input: unknown) => run(camp.extend({ key, item: groceryInput }), input, (d, s) => api.hcCreateGroceryItem(s, d.campId, d.item, d.key));
export const updateGroceryAction = async (input: unknown) =>
  run(camp.extend({ itemId: id, version: ver, item: groceryInput.partial() }), input, (d, s) => api.hcUpdateGroceryItem(s, d.campId, d.itemId, d.item, d.version));
export const reviewGroceriesAction = async (input: unknown) =>
  run(
    camp.extend({ key, decisions: z.array(z.object({ itemId: id, version: ver, decision: z.enum(["approve", "reject"]), reason: z.string().max(200).optional() })).min(1).max(100) }),
    input,
    (d, s) => api.hcReviewGroceries(s, d.campId, d.decisions, d.key),
  );
const listInput = z.object({ title: z.string().trim().min(1, "Enter a name for the list.").max(80), itemIds: z.array(id).min(1, "Choose at least one item.").max(200), shopperId: id, store: z.string().max(60).optional(), dueDate: date, budget: money.optional() });
export const createListAction = async (input: unknown) => run(camp.extend({ key, list: listInput }), input, (d, s) => api.hcCreateList(s, d.campId, d.list, d.key));
export const updateListAction = async (input: unknown) =>
  run(camp.extend({ listId: id, version: ver, patch: listInput.omit({ itemIds: true }).partial().extend({ addItemIds: z.array(id).optional(), removeItemIds: z.array(id).optional() }) }), input, (d, s) =>
    api.hcUpdateList(s, d.campId, d.listId, d.patch, d.version),
  );
export const purchaseAction = async (input: unknown) =>
  run(camp.extend({ key, listId: id, itemId: id, staff: z.boolean(), purchase }), input, (d, s) =>
    d.staff ? api.staffPurchase(s, d.campId, d.listId, d.itemId, d.purchase, d.key) : api.hcPurchase(s, d.campId, d.listId, d.itemId, d.purchase, d.key),
  );
export const completeListAction = async (input: unknown) =>
  run(camp.extend({ key, listId: id, staff: z.boolean() }), input, (d, s) => (d.staff ? api.staffCompleteList(s, d.campId, d.listId, d.key) : api.hcCompleteList(s, d.campId, d.listId, d.key)));
export const attachReceiptAction = async (input: unknown) =>
  run(camp.extend({ key, listId: id, staff: z.boolean(), receipt }), input, (d, s) =>
    d.staff ? api.staffAttachReceipt(s, d.campId, d.listId, d.receipt, d.key) : api.hcAttachReceipt(s, d.campId, d.listId, d.receipt, d.key),
  );
export const reconcileAction = async (input: unknown) =>
  run(
    camp.extend({
      key,
      listId: id,
      version: ver,
      items: z.array(z.object({ itemId: id, toInventory: z.boolean(), location: location.optional() })).max(200),
      expense: z.object({ amount: money, paidBy: z.enum(["household_card", "household_cash", "shopper"]) }),
    }),
    input,
    (d, s) => api.hcReconcile(s, d.campId, d.listId, { items: d.items, expense: d.expense }, d.version, d.key),
  );
export const adjustInventoryAction = async (input: unknown) =>
  run(camp.extend({ entryId: id, version: ver, quantity: z.number().min(0).max(9999), location: location.optional() }), input, (d, s) =>
    api.hcAdjustInventory(s, d.campId, d.entryId, { quantity: d.quantity, location: d.location }, d.version),
  );
export const requestFromInventoryAction = async (input: unknown) =>
  run(camp.extend({ key, entryId: id, quantity: z.number().positive().max(9999).optional() }), input, (d, s) => api.hcRequestFromInventory(s, d.campId, d.entryId, d.quantity, d.key));

// ---- Meals (HCL-08) ----
export const saveMealPlanAction = async (input: unknown) =>
  run(camp.extend({ weekStart: date, version: ver.optional(), entries: z.array(mealEntry).max(28) }), input, (d, s) => api.hcSaveMealPlan(s, d.campId, d.weekStart, d.entries, d.version));
export const copyMealPlanAction = async (input: unknown) =>
  run(camp.extend({ key, weekStart: date, sourceWeekStart: date }), input, (d, s) => api.hcCopyMealPlan(s, d.campId, d.weekStart, d.sourceWeekStart, d.key));
export const mealGroceriesAction = async (input: unknown) =>
  run(camp.extend({ key, weekStart: date, lines: z.array(ingredient.extend({ entryId: id })).min(1, "Choose at least one ingredient.").max(60) }), input, (d, s) =>
    api.hcMealGroceries(s, d.campId, d.weekStart, d.lines, d.key),
  );

// ---- Attendance and leave (HCL-09) ----
export const correctAttendanceAction = async (input: unknown) =>
  run(camp.extend({ key, recordId: id, version: ver, checkInAt: iso.optional(), checkOutAt: iso.optional(), reason: z.string().trim().min(3, "Say why you’re correcting this.").max(300) }), input, (d, s) =>
    api.hcCorrectAttendance(s, d.campId, d.recordId, { checkInAt: d.checkInAt, checkOutAt: d.checkOutAt, reason: d.reason }, d.version, d.key),
  );
export const leaveImpactAction = async (input: unknown) => run(camp.extend({ leaveId: id }), input, (d, s) => api.hcLeaveImpact(s, d.campId, d.leaveId));
export const decideLeaveAction = async (input: unknown) =>
  run(camp.extend({ key, leaveId: id, version: ver, decision: z.enum(["approve", "decline"]), reason: z.string().max(300).optional() }), input, (d, s) =>
    api.hcDecideLeave(s, d.campId, d.leaveId, { decision: d.decision, reason: d.reason }, d.version, d.key),
  );

// ---- Recognition (HCL-10) ----
export const giveRecognitionAction = async (input: unknown) =>
  run(camp.extend({ key, staffId: id, kind: z.enum(["thank_you", "above_and_beyond", "milestone"]), message: z.string().trim().min(3, "Write a short message.").max(500) }), input, (d, s) =>
    api.hcGiveRecognition(s, d.campId, { staffId: d.staffId, kind: d.kind, message: d.message }, d.key),
  );

// ---- Household maintenance and assistant ----
const area = z.enum(["kitchen", "bathroom", "bedroom", "living", "outdoor", "laundry", "other"]);
export const createHouseRequestAction = async (input: unknown) =>
  run(camp.extend({ key, request: z.object({ title: z.string().trim().min(1, "Say what needs fixing.").max(100), details: z.string().max(1000).optional(), area, priority, assigneeId: id.optional() }) }), input, (d, s) =>
    api.hcCreateHouseRequest(s, d.campId, d.request, d.key),
  );
export const updateHouseRequestAction = async (input: unknown) =>
  run(camp.extend({ requestId: id, version: ver, status: z.enum(["open", "in_progress", "done", "cancelled"]).optional(), assigneeId: id.nullable().optional(), note: z.string().max(500).optional() }), input, (d, s) =>
    api.hcUpdateHouseRequest(s, d.campId, d.requestId, { status: d.status, assigneeId: d.assigneeId, note: d.note }, d.version),
  );
export const assistantDecisionAction = async (input: unknown) =>
  run(camp.extend({ key, suggestionId: id, decision: z.enum(["accept", "dismiss"]) }), input, (d, s) => api.hcAssistantDecision(s, d.campId, d.suggestionId, d.decision, d.key));

// ---- Staff workspace (STF-01…06) ----
const hh = z.object({ householdId: id });
export const checkInAction = async (input: unknown) =>
  run(camp.extend({ key, householdId: id, clientAt: iso, note: z.string().max(300).optional(), out: z.boolean() }), input, (d, s) =>
    d.out ? api.staffCheckOut(s, d.campId, { householdId: d.householdId, clientAt: d.clientAt, note: d.note }, d.key) : api.staffCheckIn(s, d.campId, { householdId: d.householdId, clientAt: d.clientAt, note: d.note }, d.key),
  );
export const staffTickChecklistAction = async (input: unknown) =>
  run(camp.extend({ key, checklistId: id, date, itemId: id, tick }), input, (d, s) => api.staffTickChecklist(s, d.campId, d.checklistId, d.date, d.itemId, d.tick, d.key));
export const staffRequestItemAction = async (input: unknown) =>
  run(camp.extend({ key, item: groceryInput.merge(hh) }), input, (d, s) => api.staffRequestItem(s, d.campId, d.item, d.key));
export const staffRequestLeaveAction = async (input: unknown) =>
  run(
    camp.extend({ key, leave: z.object({ householdId: id, type: z.enum(["annual", "sick", "unpaid", "other"]), startDate: date, endDate: date, partOfDay: z.enum(["full", "morning", "afternoon"]), reason: z.string().max(300).optional() }) }),
    input,
    (d, s) => api.staffRequestLeave(s, d.campId, d.leave, d.key),
  );
export const staffCancelLeaveAction = async (input: unknown) => run(camp.extend({ key, leaveId: id }), input, (d, s) => api.staffCancelLeave(s, d.campId, d.leaveId, d.key));
export const staffTransitionAction = async (input: unknown) =>
  run(camp.extend({ key, taskId: id, occurrenceId: id, action: z.enum(["start", "complete"]), note, clientAt: iso }), input, (d, s) =>
    api.staffTransition(s, d.campId, d.taskId, d.occurrenceId, { action: d.action, note: d.note, clientAt: d.clientAt }, d.key),
  );
export const staffTickTaskItemAction = async (input: unknown) =>
  run(camp.extend({ key, taskId: id, occurrenceId: id, itemId: id, tick }), input, (d, s) => api.staffTickTaskItem(s, d.campId, d.taskId, d.occurrenceId, d.itemId, d.tick, d.key));

// ---- Full HomeConnect (M3 Batch 2): `campId` is the standalone scope "hh:<householdId>" ----
const label = z.string().trim().min(1, "Enter a name.").max(40);
const tags = z.array(z.string().trim().min(1).max(40)).max(12, "Use up to 12 entries.");
export const setGroceryBudgetAction = async (input: unknown) =>
  run(camp.extend({ label, amountMinor: z.number().int().min(0, "Enter zero or more.").max(100_000_000) }), input, (d, s) => api.hcSetGroceryBudget(s, d.campId, d.label, d.amountMinor));
export const setInventoryLowAtAction = async (input: unknown) =>
  run(camp.extend({ entryId: id, version: ver, lowAt: z.number().min(0).max(9999).nullable() }), input, (d, s) => api.hcSetInventoryLowAt(s, d.campId, d.entryId, d.lowAt, d.version));
const orderInput = z.object({
  title: z.string().trim().min(1, "Enter a name.").max(60),
  store: z.string().max(60).optional(),
  every: z.enum(["week", "two_weeks", "month"]),
  weekday: wd.optional(),
  nextDate: date,
  shopperId: id,
  items: z
    .array(z.object({ name: z.string().trim().min(1, "Enter the item.").max(80), quantity: z.number().positive("Enter a quantity.").max(9999), unit, category, budgetLabel: z.string().max(40).optional(), estimatedMinor: z.number().int().min(0).max(10_000_000).optional() }))
    .min(1, "Add at least one item.")
    .max(40),
});
export const saveRecurringOrderAction = async (input: unknown) =>
  run(camp.extend({ key, orderId: id.nullable(), version: ver.nullable(), order: orderInput }), input, (d, s) => api.hcSaveRecurringOrder(s, d.campId, d.orderId, d.order, d.version, d.key));
export const setRecurringOrderActiveAction = async (input: unknown) =>
  run(camp.extend({ orderId: id, version: ver, active: z.boolean() }), input, (d, s) => api.hcSetRecurringOrderActive(s, d.campId, d.orderId, d.active, d.version));
export const runRecurringOrderAction = async (input: unknown) => run(camp.extend({ key, orderId: id }), input, (d, s) => api.hcRunRecurringOrder(s, d.campId, d.orderId, d.key));
export const saveNutritionAction = async (input: unknown) =>
  run(camp.extend({ personId: id, version: ver, diets: tags, allergies: tags, dislikes: tags, notes: z.string().max(300).optional() }), input, (d, s) =>
    api.hcSaveNutrition(s, d.campId, d.personId, { diets: d.diets, allergies: d.allergies, dislikes: d.dislikes, notes: d.notes }, d.version),
  );
export const acceptMealSuggestionAction = async (input: unknown) =>
  run(
    camp.extend({
      key,
      weekStart: date,
      suggestion: z.object({
        suggestionId: z.string().min(1).max(200),
        date,
        meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
        title: z.string().trim().min(1, "Enter the dish.").max(80),
        servings: z.number().int().min(1, "Enter 1 to 50.").max(50, "Enter 1 to 50."),
        ingredients: z.array(ingredient).max(30),
        addToGroceries: z.boolean(),
      }),
    }),
    input,
    (d, s) => api.hcAcceptMealSuggestion(s, d.campId, d.weekStart, d.suggestion, d.key),
  );
export const recordLeaveAction = async (input: unknown) =>
  run(
    camp.extend({ key, leave: z.object({ staffId: id, type: z.enum(["annual", "sick", "unpaid", "other"]), startDate: date, endDate: date, partOfDay: z.enum(["full", "morning", "afternoon"]), reason: z.string().max(300).optional() }) }),
    input,
    (d, s) => api.hcRecordLeave(s, d.campId, d.leave, d.key),
  );
