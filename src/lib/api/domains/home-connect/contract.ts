// HomeConnect Lite and staff workspace contract (docs/api-contract.md § HomeConnect Lite and staff workspace).
// Household-side methods derive the household from the session and never take a household id; staff-side methods take
// one of the caller's employers. Every method returns 423 plan_locked (feature home_connect) below Plus, 403 to
// callers outside the household (or without the staff workspace) and 404 for another household's ids.
// `key` is the Idempotency-Key, `ifMatch` the record's version.
import type { Session } from "../../contract";
import type {
  AcceptSuggestionInput,
  GroceryBudgetReport,
  LeaveBalance,
  MealSuggestionSet,
  NutritionInput,
  NutritionPreference,
  RecordLeaveInput,
  RecurringOrder,
  RecurringOrderInput,
  Timesheet,
  AddStaffInput,
  AssistantSuggestion,
  AttendanceRecord,
  AuditEntry,
  CheckResult,
  Checklist,
  ChecklistInput,
  ChecklistRun,
  ChecklistTemplate,
  Employer,
  EmploymentInput,
  GroceryItem,
  GroceryItemInput,
  GroceryItemStatus,
  HcPerson,
  HomeConnectRole,
  HouseRequest,
  HouseRequestInput,
  HouseRequestStatus,
  HouseholdExpense,
  HouseholdSummary,
  Ingredient,
  InventoryEntry,
  InventoryLocation,
  LeaveImpact,
  LeaveInput,
  LeaveRequest,
  ListItem,
  MealEntryInput,
  MealPlan,
  Money,
  Occurrence,
  PaidBy,
  PersonKind,
  PersonProfile,
  PurchaseState,
  Recognition,
  RecognitionKind,
  ReconcileInput,
  ScheduleDay,
  ShoppingListDetail,
  ShoppingListSummary,
  StaffCalendarItem,
  StaffCandidate,
  StaffGroceries,
  StaffProfile,
  StaffStatus,
  StaffWorkspace,
  TaskDetail,
  TaskInput,
  TaskPatch,
  TaskSeries,
  TransitionAction,
} from "./types";

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
export type TickInput = { done: boolean; clientAt: string };
export type PurchaseInput = { state: PurchaseState | "open"; actualCost?: Money; clientAt: string };
export type ReceiptInput = { uploadIds: string[]; totalPaid: Money; purchasedAt: string; allowDuplicate?: boolean };
export type ListInput = { title: string; itemIds: string[]; shopperId: string; store?: string; dueDate: string; budget?: Money };
export type ListPatch = Partial<Omit<ListInput, "itemIds">> & { addItemIds?: string[]; removeItemIds?: string[] };

export interface HomeConnectApi {
  // ---- Household dashboard and people (HCL-01…03) ----
  hcSummary(session: Session, campId: string): Promise<HouseholdSummary>;
  hcPeople(session: Session, campId: string, query?: { kind?: PersonKind; status?: StaffStatus }): Promise<{ items: HcPerson[] }>;
  hcPerson(session: Session, campId: string, personId: string): Promise<PersonProfile>;
  hcStaffHistory(session: Session, campId: string, staffId: string): Promise<{ items: AuditEntry[] }>;
  hcUpdateMemberRole(session: Session, campId: string, personId: string, role: HomeConnectRole, ifMatch: number): Promise<PersonProfile>;
  hcStaffCandidates(session: Session, campId: string, q: string): Promise<{ items: StaffCandidate[] }>;
  hcAddStaff(session: Session, campId: string, input: AddStaffInput, key: string): Promise<StaffProfile>;
  hcUpdateEmployment(session: Session, campId: string, staffId: string, employment: Partial<EmploymentInput>, ifMatch: number): Promise<StaffProfile>;
  hcUpdateSchedule(
    session: Session,
    campId: string,
    staffId: string,
    days: ScheduleDay[],
    ifMatch: number,
  ): Promise<{ profile: StaffProfile; outsideHours: { taskId: string; occurrenceId: string; dueDate: string; dueTime: string; title: string }[] }>;
  hcEndEmployment(session: Session, campId: string, staffId: string, input: { endDate: string; reason?: string }, key: string): Promise<StaffProfile>;
  hcResendInvitation(session: Session, campId: string, staffId: string): Promise<void>;

  // ---- Tasks (HCL-04, HCL-05) ----
  hcOccurrences(
    session: Session,
    campId: string,
    query: { view: "today" | "upcoming" | "awaiting_verification"; assigneeId?: string; status?: string; recurrence?: string; propertyId?: string },
  ): Promise<{ items: Occurrence[] }>;
  hcTaskSeries(session: Session, campId: string, query: { view: "series" | "archived"; assigneeId?: string; recurrence?: string; propertyId?: string; page?: number; pageSize?: number }): Promise<Page<TaskSeries>>;
  hcCreateTask(session: Session, campId: string, input: TaskInput, key: string): Promise<{ task: TaskSeries; firstOccurrence?: Occurrence }>;
  hcTask(session: Session, campId: string, taskId: string, occurrenceId?: string): Promise<TaskDetail>;
  hcUpdateTask(session: Session, campId: string, taskId: string, patch: TaskPatch, ifMatch: number): Promise<TaskDetail>;
  hcTransition(session: Session, campId: string, taskId: string, occurrenceId: string, input: { action: TransitionAction; note?: string; clientAt?: string }, key: string): Promise<Occurrence>;
  hcTickTaskItem(session: Session, campId: string, taskId: string, occurrenceId: string, itemId: string, input: TickInput, key: string): Promise<Occurrence>;
  hcReassign(session: Session, campId: string, taskId: string, occurrenceId: string, input: { assigneeId: string; scope: "this" | "future" }, key: string): Promise<Occurrence>;
  hcArchiveTask(session: Session, campId: string, taskId: string, key: string): Promise<TaskSeries>;
  hcRestoreTask(session: Session, campId: string, taskId: string, key: string): Promise<TaskSeries>;

  // ---- Checklists and templates (HCL-06) ----
  hcChecklists(session: Session, campId: string, status: "active" | "archived"): Promise<{ items: Checklist[] }>;
  hcCreateChecklist(session: Session, campId: string, input: ChecklistInput, key: string): Promise<Checklist>;
  hcChecklist(session: Session, campId: string, checklistId: string, date?: string): Promise<{ checklist: Checklist; run: ChecklistRun }>;
  hcUpdateChecklist(session: Session, campId: string, checklistId: string, input: ChecklistInput & { effectiveFrom: string }, ifMatch: number): Promise<Checklist>;
  hcArchiveChecklist(session: Session, campId: string, checklistId: string, archive: boolean, key: string): Promise<Checklist>;
  hcTickChecklist(session: Session, campId: string, checklistId: string, date: string, itemId: string, input: TickInput, key: string): Promise<{ progress: { done: number; total: number } }>;
  hcTemplates(session: Session, campId: string, status: "active" | "archived"): Promise<{ items: ChecklistTemplate[] }>;
  hcCreateTemplate(session: Session, campId: string, input: { title: string; items: { label: string; required: boolean }[] }, key: string): Promise<ChecklistTemplate>;
  hcUpdateTemplate(session: Session, campId: string, templateId: string, input: { title: string; items: { label: string; required: boolean }[] }, ifMatch: number): Promise<ChecklistTemplate>;
  hcArchiveTemplate(session: Session, campId: string, templateId: string, archive: boolean, key: string): Promise<ChecklistTemplate>;

  // ---- Groceries (HCL-07) ----
  hcGroceryItems(session: Session, campId: string, query?: { status?: GroceryItemStatus }): Promise<{ items: GroceryItem[]; stores: string[]; budgetLabels: string[] }>;
  hcCreateGroceryItem(session: Session, campId: string, input: GroceryItemInput, key: string): Promise<GroceryItem>;
  hcUpdateGroceryItem(session: Session, campId: string, itemId: string, input: Partial<GroceryItemInput>, ifMatch: number): Promise<GroceryItem>;
  hcReviewGroceries(session: Session, campId: string, decisions: { itemId: string; version: number; decision: "approve" | "reject"; reason?: string }[], key: string): Promise<{ items: GroceryItem[] }>;
  hcLists(session: Session, campId: string, status: "active" | "reconciled"): Promise<{ items: ShoppingListSummary[] }>;
  hcCreateList(session: Session, campId: string, input: ListInput, key: string): Promise<ShoppingListSummary>;
  hcList(session: Session, campId: string, listId: string): Promise<ShoppingListDetail>;
  hcUpdateList(session: Session, campId: string, listId: string, patch: ListPatch, ifMatch: number): Promise<ShoppingListDetail>;
  hcPurchase(session: Session, campId: string, listId: string, itemId: string, input: PurchaseInput, key: string): Promise<{ item: ListItem; list: ShoppingListSummary }>;
  hcCompleteList(session: Session, campId: string, listId: string, key: string): Promise<ShoppingListSummary>;
  hcAttachReceipt(session: Session, campId: string, listId: string, input: ReceiptInput, key: string): Promise<ShoppingListSummary>;
  hcReconcile(session: Session, campId: string, listId: string, input: ReconcileInput, ifMatch: number, key: string): Promise<{ list: ShoppingListSummary; expense: HouseholdExpense }>;
  hcInventory(session: Session, campId: string): Promise<{ items: InventoryEntry[] }>;
  hcAdjustInventory(session: Session, campId: string, entryId: string, input: { quantity: number; location?: InventoryLocation }, ifMatch: number): Promise<InventoryEntry>;
  hcRequestFromInventory(session: Session, campId: string, entryId: string, quantity: number | undefined, key: string): Promise<GroceryItem>;
  hcExpenses(session: Session, campId: string, month: string): Promise<{ items: HouseholdExpense[]; total: Money; months: string[] }>;

  // ---- Meal plans (HCL-08) ----
  hcMealPlan(session: Session, campId: string, weekStart: string): Promise<MealPlan>;
  hcSaveMealPlan(session: Session, campId: string, weekStart: string, entries: MealEntryInput[], ifMatch: number | undefined): Promise<MealPlan>;
  hcCopyMealPlan(session: Session, campId: string, weekStart: string, sourceWeekStart: string, key: string): Promise<MealPlan>;
  hcMealGroceries(session: Session, campId: string, weekStart: string, lines: (Ingredient & { entryId: string })[], key: string): Promise<{ items: GroceryItem[] }>;

  // ---- Attendance and leave (HCL-09) ----
  hcAttendance(session: Session, campId: string, query: { from: string; to: string; staffId?: string; page?: number; pageSize?: number }): Promise<Page<AttendanceRecord>>;
  hcCorrectAttendance(session: Session, campId: string, recordId: string, input: { checkInAt?: string; checkOutAt?: string; reason: string }, ifMatch: number, key: string): Promise<AttendanceRecord>;
  hcLeaveRequests(session: Session, campId: string, status: "pending" | "decided"): Promise<{ items: LeaveRequest[] }>;
  hcLeaveImpact(session: Session, campId: string, leaveId: string): Promise<LeaveImpact>;
  hcDecideLeave(session: Session, campId: string, leaveId: string, input: { decision: "approve" | "decline"; reason?: string }, ifMatch: number, key: string): Promise<LeaveRequest>;

  // ---- Recognition (HCL-10) ----
  hcRecognition(session: Session, campId: string, staffId?: string): Promise<{ items: Recognition[] }>;
  hcGiveRecognition(session: Session, campId: string, input: { staffId: string; kind: RecognitionKind; message: string }, key: string): Promise<Recognition>;

  // ---- Household maintenance requests and Household Assistant (proposed; see api-contract.md mock notes) ----
  hcHouseRequests(session: Session, campId: string, status?: HouseRequestStatus | "all"): Promise<{ items: HouseRequest[] }>;
  hcCreateHouseRequest(session: Session, campId: string, input: HouseRequestInput, key: string): Promise<HouseRequest>;
  hcUpdateHouseRequest(session: Session, campId: string, requestId: string, input: { status?: HouseRequestStatus; assigneeId?: string | null; note?: string }, ifMatch: number): Promise<HouseRequest>;
  hcAssistantDecision(session: Session, campId: string, suggestionId: string, decision: "accept" | "dismiss", key: string): Promise<{ suggestion: AssistantSuggestion; result?: string }>;

  // ---- Full HomeConnect (M3 Batch 2). Standalone households only: `campId` is the scope "hh:<householdId>" and the
  // real paths are /households/{householdId}/home-connect/... A camp Lite household gets 423 plan_locked. ----
  hcGroceryBudgets(session: Session, campId: string, month: string): Promise<GroceryBudgetReport>;
  hcSetGroceryBudget(session: Session, campId: string, label: string, amountMinor: number): Promise<GroceryBudgetReport>;
  hcSetInventoryLowAt(session: Session, campId: string, itemId: string, lowAt: number | null, ifMatch: number): Promise<InventoryEntry>;
  hcRecurringOrders(session: Session, campId: string): Promise<{ items: RecurringOrder[] }>;
  hcSaveRecurringOrder(session: Session, campId: string, orderId: string | null, input: RecurringOrderInput, ifMatch: number | null, key: string): Promise<RecurringOrder>;
  hcSetRecurringOrderActive(session: Session, campId: string, orderId: string, active: boolean, ifMatch: number): Promise<RecurringOrder>;
  /** Adds the order's items to the approved list now and moves the next date on. */
  hcRunRecurringOrder(session: Session, campId: string, orderId: string, key: string): Promise<{ order: RecurringOrder; added: number }>;
  hcNutrition(session: Session, campId: string): Promise<{ items: NutritionPreference[] }>;
  hcSaveNutrition(session: Session, campId: string, personId: string, input: NutritionInput, ifMatch: number): Promise<NutritionPreference>;
  hcMealSuggestions(session: Session, campId: string, weekStart: string): Promise<MealSuggestionSet>;
  hcAcceptMealSuggestion(session: Session, campId: string, weekStart: string, input: AcceptSuggestionInput, key: string): Promise<{ plan: MealPlan; groceryItems: number }>;
  hcTimesheet(session: Session, campId: string, query: { from: string; to: string; staffId?: string }): Promise<Timesheet>;
  hcLeaveBalances(session: Session, campId: string, year: number): Promise<{ items: LeaveBalance[] }>;
  /** The household records leave for staff without an account; it then follows the usual approval. */
  hcRecordLeave(session: Session, campId: string, input: RecordLeaveInput, key: string): Promise<LeaveRequest>;

  // ---- Staff workspace (STF-01…06 and the staff side of HCL-05/HCL-08) ----
  staffEmployers(session: Session, campId: string): Promise<{ items: Employer[] }>;
  staffWorkspace(session: Session, campId: string, householdId: string): Promise<StaffWorkspace>;
  staffCheckIn(session: Session, campId: string, input: { householdId: string; clientAt: string; note?: string }, key: string): Promise<CheckResult>;
  staffCheckOut(session: Session, campId: string, input: { householdId: string; clientAt: string; note?: string }, key: string): Promise<CheckResult>;
  staffTickChecklist(session: Session, campId: string, checklistId: string, date: string, itemId: string, input: TickInput, key: string): Promise<{ progress: { done: number; total: number } }>;
  staffCalendar(session: Session, campId: string, query: { from: string; to: string; householdId?: string }): Promise<{ items: StaffCalendarItem[] }>;
  staffGroceries(session: Session, campId: string, householdId: string): Promise<StaffGroceries>;
  staffRequestItem(session: Session, campId: string, input: GroceryItemInput & { householdId: string }, key: string): Promise<GroceryItem>;
  staffList(session: Session, campId: string, listId: string): Promise<ShoppingListDetail>;
  staffPurchase(session: Session, campId: string, listId: string, itemId: string, input: PurchaseInput, key: string): Promise<{ item: ListItem; list: ShoppingListSummary }>;
  staffCompleteList(session: Session, campId: string, listId: string, key: string): Promise<ShoppingListSummary>;
  staffAttachReceipt(session: Session, campId: string, listId: string, input: ReceiptInput, key: string): Promise<ShoppingListSummary>;
  staffLeave(session: Session, campId: string, householdId: string): Promise<{ items: LeaveRequest[] }>;
  staffRequestLeave(session: Session, campId: string, input: LeaveInput, key: string): Promise<LeaveRequest>;
  staffCancelLeave(session: Session, campId: string, leaveId: string, key: string): Promise<LeaveRequest>;
  staffTasks(session: Session, campId: string, householdId: string, view: "today" | "upcoming" | "done"): Promise<{ items: Occurrence[] }>;
  staffTask(session: Session, campId: string, taskId: string, occurrenceId?: string): Promise<TaskDetail>;
  staffTransition(session: Session, campId: string, taskId: string, occurrenceId: string, input: { action: "start" | "complete"; note?: string; clientAt: string }, key: string): Promise<Occurrence>;
  staffTickTaskItem(session: Session, campId: string, taskId: string, occurrenceId: string, itemId: string, input: TickInput, key: string): Promise<Occurrence>;
  staffMealPlan(session: Session, campId: string, weekStart: string, householdId: string): Promise<MealPlan>;
  staffRecognition(session: Session, campId: string, householdId?: string): Promise<{ items: Recognition[] }>;
}

export type { PaidBy };
