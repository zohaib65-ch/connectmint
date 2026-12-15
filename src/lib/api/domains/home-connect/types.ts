// HomeConnect Lite and staff workspace types (docs/api-contract.md § HomeConnect Lite and staff workspace).
// Ids are the API's own ids and household records keep the API's shape, so a later upgrade to full HomeConnect reads
// them unchanged. Dates are camp-local "YYYY-MM-DD", times "HH:mm", instants ISO strings, money minor units.

export type Money = { amountMinor: number; currency: string };
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type RecurrenceType = "one_time" | "daily" | "weekly" | "weekdays" | "biweekly" | "monthly" | "custom";
export type Recurrence = {
  type: RecurrenceType;
  weekdays?: Weekday[];
  interval?: number;
  unit?: "day" | "week" | "month";
  startDate: string;
  endDate?: string;
  count?: number;
  dueTime?: string;
  /** Dates the series doesn't happen on (holidays, days out). Proposed field: see api-contract.md "HomeConnect mock notes". */
  skipDates?: string[];
};
export type LeaveRule = { mode: "skip" | "reassign"; fallbackPersonId?: string };

export type PersonKind = "member" | "staff";
export type PersonRef = { id: string; name: string; avatarUrl?: string; kind: PersonKind };
export type HomeConnectRole = "manager" | "contributor";
export type ViewerRole = HomeConnectRole;

export type JobRole = "housekeeper" | "cook" | "driver" | "gardener" | "nanny" | "caregiver" | "other";
export type EmploymentType = "full_time" | "part_time" | "live_in" | "occasional";
export type PayFrequency = "hourly" | "weekly" | "monthly";
/** What a staff member may do for this household (proposed with "Edit role"; see api-contract.md mock notes). */
export type StaffPermission = "request_groceries" | "shop" | "view_meal_plan";
export type StaffStatus = "invited" | "active" | "ended";

export type ScheduleDay = { weekday: Weekday; start: string; end: string };
export type Employment = {
  jobRole: JobRole;
  jobTitle?: string;
  employmentType: EmploymentType;
  startDate: string;
  endDate?: string;
  endReason?: string;
  pay?: { amount: Money; frequency: PayFrequency };
  permissions: StaffPermission[];
};
export type EmploymentInput = Omit<Employment, "endDate" | "endReason">;

export type HcPerson = PersonRef & { homeConnectRole?: HomeConnectRole; jobRole?: JobRole; jobTitle?: string; status: StaffStatus | "active" };

export type AuditEntry = { id: string; at: string; actor: string; action: string; detail?: string };

export type LoginState = { state: "active" | "invited" | "not_invited"; via?: "email" | "phone"; invitedAt?: string; lastSignInAt?: string };

export type MemberProfile = {
  kind: "member";
  person: PersonRef;
  homeConnectRole: HomeConnectRole;
  email?: string;
  phone?: string;
  isSelf: boolean;
  managerCount: number;
  version: number;
};
export type StaffProfile = {
  kind: "staff";
  person: PersonRef;
  status: StaffStatus;
  login: LoginState;
  employment: Employment;
  schedule: { days: ScheduleDay[] };
  next14Days: { date: string; hours?: { start: string; end: string }; leave?: { type: LeaveType; partOfDay: PartOfDay; status: "approved" | "pending" } }[];
  tasks: { id: string; title: string; recurrence: Recurrence }[];
  recognition: Recognition[];
  version: number;
};
export type PersonProfile = MemberProfile | StaffProfile;

export type StaffCandidate = { staffUserId?: string; listingId?: string; name: string; avatarUrl?: string; jobRoles: JobRole[]; verified: boolean };
export type AddStaffInput = {
  source: "account" | "listing" | "invite";
  staffUserId?: string;
  listingId?: string;
  invite?: { name: string; email?: string; phone?: string };
  employment: EmploymentInput;
  schedule: { days: ScheduleDay[] };
};

// ---- Tasks ----------------------------------------------------------------------------------------------------

export type OccurrenceStatus = "assigned" | "in_progress" | "awaiting_verification" | "completed" | "verified" | "skipped" | "overdue" | "archived";
export type OccurrenceAction = "start" | "complete" | "verify" | "send_back" | "skip" | "reassign" | "tick";
export type TimelineStage = "assigned" | "notified" | "started" | "completed" | "verified" | "sent_back" | "skipped" | "reassigned" | "archived";
export type ChecklistTick = { id: string; label: string; required: boolean; done: boolean; doneAt?: string; doneBy?: string };
export type Occurrence = {
  id: string;
  taskId: string;
  /** M3: the task's property (households with properties). */
  propertyId?: string;
  title: string;
  dueDate: string;
  dueTime?: string;
  assignee: PersonRef;
  status: OccurrenceStatus;
  requiresVerification: boolean;
  checklist?: { items: ChecklistTick[] };
  timeline: { stage: TimelineStage; actor?: string; at: string; note?: string }[];
  allowedActions: OccurrenceAction[];
  /** The assignee is on leave that day and the task has no leave rule: the household should reassign it. */
  assigneeOnLeave?: "approved" | "pending";
  leaveNote?: string;
  version: number;
};
export type TaskSeries = {
  id: string;
  title: string;
  details?: string;
  assignee: PersonRef;
  recurrence: Recurrence;
  leaveRule?: LeaveRule;
  leaveFallback?: PersonRef;
  requiresVerification: boolean;
  checklistTemplateId?: string;
  checklistTitle?: string;
  propertyId?: string;
  nextDue?: string;
  archivedAt?: string;
  createdBy: PersonRef;
  version: number;
};
export type TaskView = "today" | "upcoming" | "awaiting_verification" | "series" | "archived";
export type TaskInput = {
  title: string;
  details?: string;
  assigneeId: string;
  recurrence: Recurrence;
  leaveRule?: LeaveRule;
  requiresVerification: boolean;
  checklistTemplateId?: string;
  acknowledgeOutsideHours?: boolean;
  /** M3: the property this task is for (households with properties). */
  propertyId?: string;
};
export type TaskPatch = Partial<TaskInput> & { scope: "this" | "future"; occurrenceId: string };
export type TaskDetail = {
  task: TaskSeries;
  occurrence: Occurrence;
  previous: Occurrence[];
  next: Occurrence[];
  viewer: "household" | "staff";
  viewerRole?: ViewerRole;
  household: { houseNumber: string };
  createdBy: PersonRef;
};
export type TransitionAction = "start" | "complete" | "verify" | "send_back" | "skip";

// ---- Checklists -----------------------------------------------------------------------------------------------

export type ChecklistItemDef = { id: string; label: string; required: boolean };
export type ChecklistRun = {
  date: string;
  assignee: PersonRef;
  status: "scheduled" | "skipped" | "none";
  note?: string;
  items: { itemId: string; label: string; required: boolean; done: boolean; doneAt?: string; doneBy?: string }[];
};
export type Checklist = {
  id: string;
  title: string;
  items: ChecklistItemDef[];
  assignee: PersonRef;
  recurrence: Recurrence;
  leaveRule?: LeaveRule;
  today?: { done: number; total: number };
  archivedAt?: string;
  fromTemplateId?: string;
  createdBy: PersonRef;
  version: number;
};
export type ChecklistInput = {
  title: string;
  items: { id?: string; label: string; required: boolean }[];
  assigneeId: string;
  recurrence: Recurrence;
  leaveRule?: LeaveRule;
  fromTemplateId?: string;
};
export type ChecklistTemplate = {
  id: string;
  title: string;
  itemCount: number;
  items: { label: string; required: boolean }[];
  source: "household" | "starter";
  archivedAt?: string;
  usedBy: number;
  version?: number;
};

// ---- Groceries ------------------------------------------------------------------------------------------------

export type GroceryUnit = "each" | "pack" | "kg" | "g" | "l" | "ml" | "dozen" | "bunch";
export type GroceryCategory = "produce" | "dairy" | "meat_fish" | "bakery" | "pantry" | "frozen" | "household" | "personal_care" | "other";
export type GroceryPriority = "low" | "normal" | "urgent";
export type GroceryItemStatus = "requested" | "approved" | "rejected" | "on_list" | "purchased" | "not_available";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type GroceryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: GroceryUnit;
  store?: string;
  category: GroceryCategory;
  priority: GroceryPriority;
  budgetLabel?: string;
  estimatedCost?: Money;
  mealEntry?: { weekStart: string; date: string; meal: MealType; title: string };
  note?: string;
  status: GroceryItemStatus;
  requestedBy: PersonRef;
  requestedAt: string;
  reviewedBy?: string;
  rejectReason?: string;
  listId?: string;
  version: number;
};
export type GroceryItemInput = {
  name: string;
  quantity: number;
  unit: GroceryUnit;
  store?: string;
  category: GroceryCategory;
  priority: GroceryPriority;
  budgetLabel?: string;
  estimatedCost?: Money;
  mealEntryRef?: { weekStart: string; entryId: string };
  note?: string;
};
export type ListStatus = "assigned" | "shopping" | "purchased" | "receipt_attached" | "reconciled";
export type ShoppingListSummary = {
  id: string;
  title: string;
  shopper: PersonRef;
  store?: string;
  dueDate: string;
  budget?: Money;
  estimatedTotal: Money;
  actualTotal: Money;
  bought: number;
  total: number;
  status: ListStatus;
  houseNumber?: string;
};
export type PurchaseState = "purchased" | "not_available";
export type ListItem = GroceryItem & { purchase?: { state: PurchaseState; actualCost?: Money; at: string; by: string } };
export type Receipt = { id: string; files: { url: string; contentType: string; name: string }[]; totalPaid: Money; purchasedAt: string };
export type HouseholdExpense = { id: string; date: string; store?: string; listId: string; listTitle: string; paidBy: PaidBy; amount: Money };
export type PaidBy = "household_card" | "household_cash" | "shopper";
export type ShoppingListDetail = {
  list: ShoppingListSummary;
  items: ListItem[];
  receipts: Receipt[];
  expense?: { id: string; amount: Money; paidBy: PaidBy };
  isShopper: boolean;
  version: number;
};
export type InventoryLocation = "pantry" | "fridge" | "freezer" | "other";
export type InventoryEntry = {
  id: string;
  name: string;
  quantity: number;
  unit: GroceryUnit;
  location: InventoryLocation;
  lastPurchasedAt?: string;
  /** M3 pantry: at or below this level the item is low in stock. */
  lowAt?: number;
  version: number;
};
export type ReconcileInput = { items: { itemId: string; toInventory: boolean; location?: InventoryLocation }[]; expense: { amount: Money; paidBy: PaidBy } };

// ---- Meals ----------------------------------------------------------------------------------------------------

export type Ingredient = { name: string; quantity: number; unit: GroceryUnit; category: GroceryCategory };
export type MealEntry = {
  id: string;
  date: string;
  meal: MealType;
  title?: string;
  servings?: number;
  notes?: string;
  groceryRequested: boolean;
  /** Ingredient lines kept with the dish so "Add ingredients to groceries" can prefill them (proposed field). */
  ingredients?: Ingredient[];
};
export type MealPlan = { weekStart: string; entries: MealEntry[]; updatedBy?: string; updatedAt?: string; version: number; readOnly?: boolean };
export type MealEntryInput = { date: string; meal: MealType; title?: string; servings?: number; notes?: string; ingredients?: Ingredient[] };

// ---- Attendance, leave, recognition ---------------------------------------------------------------------------

export type AttendanceStatus = "checked_in" | "checked_out" | "not_checked_in" | "on_leave" | "not_scheduled";
export type AttendanceRecord = {
  id: string;
  date: string;
  staff: PersonRef;
  scheduled?: { start: string; end: string };
  checkInAt?: string;
  checkOutAt?: string;
  clientCheckInAt?: string;
  clientCheckOutAt?: string;
  note?: string;
  status: AttendanceStatus;
  corrections: { by: string; at: string; before: { checkInAt?: string; checkOutAt?: string }; after: { checkInAt?: string; checkOutAt?: string }; reason: string }[];
  version: number;
};
export type LeaveType = "annual" | "sick" | "unpaid" | "other";
export type PartOfDay = "full" | "morning" | "afternoon";
export type LeaveStatus = "pending" | "approved" | "declined" | "cancelled";
export type LeaveRequest = {
  id: string;
  staff: PersonRef;
  type: LeaveType;
  startDate: string;
  endDate: string;
  partOfDay: PartOfDay;
  reason?: string;
  status: LeaveStatus;
  createdAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionReason?: string;
  houseNumber?: string;
  version: number;
};
export type LeaveImpact = {
  occurrences: { taskId: string; occurrenceId: string; title: string; dueDate: string; effect: "skip" | "reassign" | "unassigned"; reassignTo?: PersonRef }[];
  checklistRuns: { checklistId: string; title: string; date: string; effect: "skip" | "reassign" | "unassigned"; reassignTo?: PersonRef }[];
};
export type LeaveInput = { householdId: string; type: LeaveType; startDate: string; endDate: string; partOfDay: PartOfDay; reason?: string };

export type RecognitionKind = "thank_you" | "above_and_beyond" | "milestone";
export type Recognition = { id: string; staff: PersonRef; kind: RecognitionKind; message: string; givenBy: PersonRef; createdAt: string; houseNumber?: string };

// ---- Household maintenance (kept inside the household; proposed) ----------------------------------------------

export type HouseRequestStatus = "open" | "in_progress" | "done" | "cancelled";
export type HouseRequestArea = "kitchen" | "bathroom" | "bedroom" | "living" | "outdoor" | "laundry" | "other";
export type HouseRequest = {
  id: string;
  title: string;
  details?: string;
  area: HouseRequestArea;
  priority: GroceryPriority;
  status: HouseRequestStatus;
  assignee?: PersonRef;
  reportedBy: PersonRef;
  createdAt: string;
  updatedAt: string;
  notes: { id: string; by: string; at: string; text: string }[];
  version: number;
};
export type HouseRequestInput = { title: string; details?: string; area: HouseRequestArea; priority: GroceryPriority; assigneeId?: string };

// ---- Household Assistant (Premium; proposed) ------------------------------------------------------------------

export type AssistantSuggestion = {
  id: string;
  kind: "add_task" | "grocery" | "reassign" | "recognition";
  title: string;
  detail: string;
  acceptLabel: string;
};

// ---- Dashboard ------------------------------------------------------------------------------------------------

export type StaffOnDuty = {
  person: PersonRef;
  jobRole: JobRole;
  jobTitle?: string;
  scheduledToday?: { start: string; end: string };
  attendance: AttendanceStatus;
  checkedInAt?: string;
  checkedOutAt?: string;
};
export type HouseholdSummary = {
  household: { houseNumber: string };
  viewerRole: ViewerRole;
  viewerId: string;
  date: string;
  weekStart: string;
  counts: { dueToday: number; awaitingVerification: number; overdue: number; groceryToReview?: number; leavePending?: number; openRepairs: number };
  today: Occurrence[];
  staff: StaffOnDuty[];
  members: HcPerson[];
  groceries: { toReview: GroceryItem[]; activeLists: ShoppingListSummary[] };
  leavePending: LeaveRequest[];
  mealsToday: { meal: MealType; title: string }[];
  week: MealEntry[];
  recentRecognition: Recognition[];
  assistant: { plan: "premium" | "locked"; suggestions: AssistantSuggestion[] };
};

// ---- Staff side -----------------------------------------------------------------------------------------------

export type Employer = {
  householdId: string;
  houseNumber: string;
  adults: { id: string; name: string }[];
  employment: { jobRole: JobRole; jobTitle?: string; status: StaffStatus; permissions: StaffPermission[]; endDate?: string };
};
export type StaffWorkspace = {
  household: { id: string; houseNumber: string };
  date: string;
  schedule?: { start: string; end: string };
  attendance: { recordId?: string; status: AttendanceStatus; checkInAt?: string; checkOutAt?: string };
  onLeave: boolean;
  checklists: { id: string; title: string; run: ChecklistRun }[];
  dueToday: Occurrence[];
  shopping: ShoppingListSummary[];
  permissions: StaffPermission[];
};
export type StaffCalendarItem = {
  id: string;
  kind: "work" | "leave" | "leave_pending" | "task" | "shopping";
  start: string;
  end: string;
  date: string;
  title: string;
  status?: string;
  householdId: string;
  houseNumber: string;
  ref: { type: "task" | "list" | "leave" | "schedule"; id: string; occurrenceId?: string };
};
export type StaffGroceries = { lists: ShoppingListSummary[]; requests: GroceryItem[]; canRequest: boolean; canShop: boolean };
export type CheckResult = { recordId: string; status: AttendanceStatus; checkInAt?: string; checkOutAt?: string; clientAt: string };

// ---- Full HomeConnect (M3 Batch 2): budgets, recurring orders, nutrition, AI meals, timesheets, leave balances ----

export type GroceryBudget = { label: string; budget: Money; spent: Money };
export type GroceryBudgetReport = {
  month: string;
  budgets: GroceryBudget[];
  /** Totals for this month and the five before it, oldest first. */
  history: { month: string; budget: Money; spent: Money }[];
  unbudgetedSpent: Money;
};

export type RecurringEvery = "week" | "two_weeks" | "month";
export type RecurringOrderItem = { name: string; quantity: number; unit: GroceryUnit; category: GroceryCategory; budgetLabel?: string; estimatedCost?: Money };
export type RecurringOrder = {
  id: string;
  title: string;
  store?: string;
  every: RecurringEvery;
  weekday?: Weekday;
  nextDate: string;
  shopper: PersonRef;
  active: boolean;
  items: RecurringOrderItem[];
  estimatedTotal: Money;
  lastRunOn?: string;
  version: number;
};
export type RecurringOrderInput = {
  title: string;
  store?: string;
  every: RecurringEvery;
  weekday?: Weekday;
  nextDate: string;
  shopperId: string;
  items: { name: string; quantity: number; unit: GroceryUnit; category: GroceryCategory; budgetLabel?: string; estimatedMinor?: number }[];
};

export type NutritionPreference = { person: PersonRef; diets: string[]; allergies: string[]; dislikes: string[]; notes?: string; version: number };
export type NutritionInput = { diets: string[]; allergies: string[]; dislikes: string[]; notes?: string };

/** An AI meal idea. Nothing is saved until a person accepts it (they may edit it first). */
export type MealSuggestion = {
  id: string;
  date: string;
  meal: MealType;
  title: string;
  servings: number;
  /** Why it was suggested, in plain words. */
  reason: string;
  ingredients: Ingredient[];
  fromPantry: string[];
  estimatedCost: Money;
  /** Allergies and dislikes this meal avoids, by person. */
  respects: string[];
};
export type MealSuggestionSet = { weekStart: string; suggestions: MealSuggestion[]; budgetLeft?: Money; basedOn: { people: number; pantryItems: number } };
export type AcceptSuggestionInput = { suggestionId: string; date: string; meal: MealType; title: string; servings: number; ingredients: Ingredient[]; addToGroceries: boolean };

export type TimesheetDay = { date: string; scheduledMinutes: number; workedMinutes: number; checkInAt?: string; checkOutAt?: string; status: AttendanceStatus; late: boolean };
export type TimesheetRow = { staff: PersonRef; days: TimesheetDay[]; scheduledMinutes: number; workedMinutes: number; lateDays: number; absentDays: number; leaveDays: number };
export type Timesheet = { from: string; to: string; rows: TimesheetRow[] };

export type LeaveBalance = {
  staff: PersonRef;
  year: number;
  annual: { allowance: number; carriedOver: number; taken: number; pending: number; remaining: number };
  sick: { allowance: number; taken: number; remaining: number };
  unpaidTaken: number;
};
export type RecordLeaveInput = { staffId: string; type: LeaveType; startDate: string; endDate: string; partOfDay: PartOfDay; reason?: string };
