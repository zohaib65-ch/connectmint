// HomeConnect Lite demo data (docs/screens.md § HomeConnect Lite, mock scenarios). Records only: dates are day offsets
// from today in the camp's time zone (`d`), times are camp-local "HH:mm" and money is minor units in the camp currency.
// The builder in src/lib/api/mock/seeds/home-connect.ts turns them into the home-connect domain store.
//
// House 214 (Stephanie, Plus): Noor Haddad (Manager) and Karim Haddad (Contributor) employ Rosa Dela Cruz
// (housekeeper, checked in today) and Maribel Santos (cook, approved leave today and tomorrow). Lito Ramos is invited
// by phone and Amira Yusuf's employment ended (kept as history). House 305 (Priya and Arjun Nair) also employs Maribel,
// for the privacy checks. House 11 at Elm Crossing (Premium) employs Divya Pillai and gets Household Assistant
// suggestions. Joy Mwangi is household staff with no employer yet.

import type {
  EmploymentType,
  GroceryCategory,
  GroceryPriority,
  GroceryUnit,
  HouseRequestArea,
  HouseRequestStatus,
  InventoryLocation,
  JobRole,
  LeaveStatus,
  LeaveType,
  MealType,
  PaidBy,
  PartOfDay,
  RecognitionKind,
  RecurrenceType,
  StaffPermission,
  Weekday,
} from "@/lib/api/domains/home-connect/types";

export type SeedHcMember = { householdId: string; personId: string; role: "manager" | "contributor" };
export const hcMembers: SeedHcMember[] = [
  { householdId: "hh_214", personId: "u_noor", role: "manager" },
  { householdId: "hh_214", personId: "u_karim", role: "contributor" },
  { householdId: "hh_305", personId: "u_priya", role: "manager" },
  { householdId: "hh_305", personId: "u_arjun", role: "manager" },
  { householdId: "hh_e11", personId: "u_ingrid", role: "manager" },
];

export type SeedHcStaff = {
  id: string;
  householdId: string;
  /** The staff member's CollabMint account; absent while an invitation is open. */
  personId?: string;
  name: string;
  status: "invited" | "active" | "ended";
  invite?: { via: "email" | "phone"; sentD: number };
  lastSignInD?: number;
  jobRole: JobRole;
  jobTitle?: string;
  employmentType: EmploymentType;
  startD: number;
  endD?: number;
  endReason?: string;
  pay?: { amountMinor: number; frequency: "hourly" | "weekly" | "monthly" };
  permissions: StaffPermission[];
  schedule: { weekday: Weekday; start: string; end: string }[];
};

const weekdays = (days: Weekday[], start: string, end: string) => days.map((weekday) => ({ weekday, start, end }));
const allWeek: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const monToFri: Weekday[] = ["mon", "tue", "wed", "thu", "fri"];

export const hcStaff: SeedHcStaff[] = [
  {
    id: "stf_rosa_214",
    householdId: "hh_214",
    personId: "u_rosa",
    name: "Rosa Dela Cruz",
    status: "active",
    lastSignInD: 0,
    jobRole: "housekeeper",
    employmentType: "full_time",
    startD: -420,
    pay: { amountMinor: 350000, frequency: "monthly" },
    permissions: ["request_groceries", "shop", "view_meal_plan"],
    schedule: weekdays(["mon", "tue", "wed", "thu", "fri", "sat"], "08:00", "16:00"),
  },
  {
    id: "stf_maribel_214",
    householdId: "hh_214",
    personId: "u_maribel",
    name: "Maribel Santos",
    status: "active",
    lastSignInD: -1,
    jobRole: "cook",
    employmentType: "part_time",
    startD: -200,
    pay: { amountMinor: 4500, frequency: "hourly" },
    permissions: ["request_groceries", "view_meal_plan"],
    schedule: weekdays(monToFri, "14:00", "20:00"),
  },
  {
    id: "stf_lito_214",
    householdId: "hh_214",
    name: "Lito Ramos",
    status: "invited",
    invite: { via: "phone", sentD: -2 },
    jobRole: "driver",
    employmentType: "occasional",
    startD: 3,
    permissions: [],
    schedule: weekdays(["sat"], "09:00", "13:00"),
  },
  {
    id: "stf_amira_214",
    householdId: "hh_214",
    personId: "u_amira",
    name: "Amira Yusuf",
    status: "ended",
    lastSignInD: -64,
    jobRole: "nanny",
    employmentType: "full_time",
    startD: -700,
    endD: -60,
    endReason: "Moved to another city.",
    permissions: ["view_meal_plan"],
    schedule: weekdays(monToFri, "07:00", "15:00"),
  },
  {
    id: "stf_maribel_305",
    householdId: "hh_305",
    personId: "u_maribel",
    name: "Maribel Santos",
    status: "active",
    lastSignInD: -1,
    jobRole: "housekeeper",
    employmentType: "part_time",
    startD: -150,
    pay: { amountMinor: 120000, frequency: "monthly" },
    permissions: ["request_groceries", "shop", "view_meal_plan"],
    schedule: weekdays(["sat", "sun"], "09:00", "13:00").concat(weekdays(["wed"], "08:00", "12:00")),
  },
  {
    id: "stf_divya_e11",
    householdId: "hh_e11",
    personId: "u_divya",
    name: "Divya Pillai",
    status: "active",
    lastSignInD: 0,
    jobRole: "housekeeper",
    employmentType: "full_time",
    startD: -90,
    permissions: ["request_groceries", "shop", "view_meal_plan"],
    schedule: weekdays(allWeek.slice(0, 6), "09:00", "17:00"),
  },
];

export type SeedHcRecurrence = { type: RecurrenceType; weekdays?: Weekday[]; interval?: number; unit?: "day" | "week" | "month"; startD: number; endD?: number; count?: number; dueTime?: string; skipD?: number[] };
export type SeedHcTask = {
  id: string;
  householdId: string;
  title: string;
  details?: string;
  assigneeId: string;
  recurrence: SeedHcRecurrence;
  leaveRule?: { mode: "skip" | "reassign"; fallbackPersonId?: string };
  requiresVerification: boolean;
  checklistTemplateId?: string;
  createdById: string;
  createdD: number;
  archivedD?: number;
};

export const hcTasks: SeedHcTask[] = [
  {
    id: "tsk_kitchen",
    householdId: "hh_214",
    title: "Clean the kitchen",
    details: "Counters, hob and sink. Mop the floor last. Staff can see this.",
    assigneeId: "u_rosa",
    recurrence: { type: "daily", startD: -60, dueTime: "09:00" },
    leaveRule: { mode: "skip" },
    requiresVerification: true,
    createdById: "u_noor",
    createdD: -60,
  },
  {
    id: "tsk_laundry",
    householdId: "hh_214",
    title: "Laundry",
    assigneeId: "u_rosa",
    recurrence: { type: "weekdays", weekdays: ["mon", "wed", "fri"], startD: -45, dueTime: "10:00" },
    leaveRule: { mode: "reassign", fallbackPersonId: "u_maribel" },
    requiresVerification: false,
    checklistTemplateId: "tpl_laundry",
    createdById: "u_noor",
    createdD: -45,
  },
  {
    id: "tsk_dinner",
    householdId: "hh_214",
    title: "Prepare dinner",
    details: "Follow the meal plan. Leave portions for two lunches.",
    assigneeId: "u_maribel",
    recurrence: { type: "weekdays", weekdays: monToFri, startD: -30, dueTime: "18:00" },
    leaveRule: { mode: "reassign", fallbackPersonId: "u_rosa" },
    requiresVerification: false,
    createdById: "u_noor",
    createdD: -30,
  },
  {
    id: "tsk_windows",
    householdId: "hh_214",
    title: "Wash the windows",
    assigneeId: "u_rosa",
    recurrence: { type: "biweekly", weekdays: ["sat"], startD: -28, dueTime: "11:00" },
    leaveRule: { mode: "skip" },
    requiresVerification: true,
    createdById: "u_karim",
    createdD: -28,
  },
  {
    id: "tsk_pantry",
    householdId: "hh_214",
    title: "Pantry stock check",
    details: "Check dates and add anything running low to the grocery list.",
    assigneeId: "u_maribel",
    recurrence: { type: "monthly", startD: -29, dueTime: "15:00" },
    leaveRule: { mode: "skip" },
    requiresVerification: false,
    createdById: "u_noor",
    createdD: -29,
  },
  {
    id: "tsk_plants",
    householdId: "hh_214",
    title: "Water the plants",
    assigneeId: "u_rosa",
    recurrence: { type: "custom", interval: 3, unit: "day", startD: -12, dueTime: "08:30", skipD: [9] },
    leaveRule: { mode: "reassign", fallbackPersonId: "u_karim" },
    requiresVerification: false,
    createdById: "u_karim",
    createdD: -12,
  },
  {
    id: "tsk_drycleaning",
    householdId: "hh_214",
    title: "Collect the dry cleaning",
    assigneeId: "u_maribel",
    recurrence: { type: "one_time", startD: 0, dueTime: "16:00" },
    requiresVerification: false,
    createdById: "u_karim",
    createdD: -2,
  },
  {
    id: "tsk_uniforms",
    householdId: "hh_214",
    title: "Iron the school uniforms",
    assigneeId: "u_rosa",
    recurrence: { type: "one_time", startD: -1, dueTime: "15:00" },
    requiresVerification: true,
    createdById: "u_noor",
    createdD: -3,
  },
  {
    id: "tsk_ac",
    householdId: "hh_214",
    title: "Book the AC service",
    assigneeId: "u_noor",
    recurrence: { type: "one_time", startD: 2 },
    requiresVerification: false,
    createdById: "u_noor",
    createdD: -1,
  },
  {
    id: "tsk_pool",
    householdId: "hh_214",
    title: "Cover the pool",
    assigneeId: "u_rosa",
    recurrence: { type: "weekly", weekdays: ["thu"], startD: -90, dueTime: "17:00" },
    requiresVerification: false,
    createdById: "u_noor",
    createdD: -90,
    archivedD: -20,
  },
  {
    id: "tsk_vacuum_305",
    householdId: "hh_305",
    title: "Vacuum the living room",
    assigneeId: "u_maribel",
    recurrence: { type: "weekdays", weekdays: ["wed", "sat", "sun"], startD: -40, dueTime: "10:00" },
    leaveRule: { mode: "skip" },
    requiresVerification: true,
    createdById: "u_priya",
    createdD: -40,
  },
  {
    id: "tsk_beds_305",
    householdId: "hh_305",
    title: "Change the bed linen",
    assigneeId: "u_maribel",
    recurrence: { type: "weekly", weekdays: ["sat"], startD: -40, dueTime: "11:00" },
    leaveRule: { mode: "skip" },
    requiresVerification: false,
    createdById: "u_priya",
    createdD: -40,
  },
  {
    id: "tsk_floors_e11",
    householdId: "hh_e11",
    title: "Mop the floors",
    assigneeId: "u_divya",
    recurrence: { type: "daily", startD: -30, dueTime: "10:00" },
    leaveRule: { mode: "skip" },
    requiresVerification: true,
    createdById: "u_ingrid",
    createdD: -30,
  },
];

/** Seeded state for particular occurrences; everything else starts Assigned. */
export const hcOccurrenceState: {
  taskId: string;
  d: number;
  status: "in_progress" | "awaiting_verification" | "completed" | "verified" | "skipped";
  byId?: string;
  atTime?: string;
  note?: string;
  ticks?: number[];
  sentBack?: boolean;
}[] = [
  { taskId: "tsk_kitchen", d: -1, status: "awaiting_verification", byId: "u_rosa", atTime: "10:05" },
  { taskId: "tsk_kitchen", d: -2, status: "verified", byId: "u_rosa", atTime: "09:50" },
  { taskId: "tsk_kitchen", d: -3, status: "verified", byId: "u_rosa", atTime: "09:41", sentBack: true },
  { taskId: "tsk_kitchen", d: 0, status: "in_progress", byId: "u_rosa", atTime: "08:40" },
  { taskId: "tsk_windows", d: -14, status: "verified", byId: "u_rosa", atTime: "12:10" },
  { taskId: "tsk_plants", d: -3, status: "completed", byId: "u_rosa", atTime: "08:20" },
  { taskId: "tsk_plants", d: -6, status: "skipped", byId: "u_noor", note: "Rain all morning." },
  { taskId: "tsk_laundry", d: 0, status: "in_progress", byId: "u_rosa", atTime: "10:10", ticks: [0, 1] },
  { taskId: "tsk_dinner", d: -1, status: "completed", byId: "u_maribel", atTime: "18:40" },
  { taskId: "tsk_vacuum_305", d: -4, status: "awaiting_verification", byId: "u_maribel", atTime: "10:30" },
  { taskId: "tsk_floors_e11", d: -1, status: "verified", byId: "u_divya", atTime: "10:20" },
];

export type SeedHcTemplate = { id: string; householdId?: string; title: string; items: { label: string; required: boolean }[]; archivedD?: number };
export const hcTemplates: SeedHcTemplate[] = [
  {
    id: "tpl_starter_morning",
    title: "Morning routine",
    items: [
      { label: "Open curtains and air the rooms", required: false },
      { label: "Make the beds", required: true },
      { label: "Empty the dishwasher", required: true },
      { label: "Wipe kitchen counters", required: true },
      { label: "Take out the rubbish", required: false },
      { label: "Sweep the entrance", required: false },
    ],
  },
  {
    id: "tpl_starter_deep",
    title: "Weekly deep clean",
    items: [
      { label: "Dust all surfaces and shelves", required: true },
      { label: "Clean bathrooms top to bottom", required: true },
      { label: "Vacuum under furniture", required: true },
      { label: "Clean inside the fridge", required: false },
      { label: "Wash bins", required: false },
      { label: "Mop all floors", required: true },
      { label: "Change towels", required: false },
    ],
  },
  {
    id: "tpl_starter_evening",
    title: "Evening close-down",
    items: [
      { label: "Load and start the dishwasher", required: true },
      { label: "Wipe the hob and counters", required: true },
      { label: "Put leftovers away labelled", required: false },
      { label: "Lock the back door", required: true },
    ],
  },
  {
    id: "tpl_laundry",
    householdId: "hh_214",
    title: "Laundry steps",
    items: [
      { label: "Sort whites and colours", required: true },
      { label: "Check pockets", required: false },
      { label: "Wash and hang to dry", required: true },
      { label: "Fold and put away", required: true },
    ],
  },
  {
    id: "tpl_guest",
    householdId: "hh_214",
    title: "Guest room ready",
    items: [
      { label: "Fresh bed linen", required: true },
      { label: "Towels and toiletries", required: true },
      { label: "Empty the wardrobe", required: false },
    ],
    archivedD: -10,
  },
];

export type SeedHcChecklist = {
  id: string;
  householdId: string;
  title: string;
  items: { label: string; required: boolean }[];
  assigneeId: string;
  recurrence: SeedHcRecurrence;
  leaveRule?: { mode: "skip" | "reassign"; fallbackPersonId?: string };
  fromTemplateId?: string;
  createdById: string;
  /** Ticked item indexes today. */
  tickedToday?: number[];
  archivedD?: number;
};
export const hcChecklists: SeedHcChecklist[] = [
  {
    id: "cl_morning_214",
    householdId: "hh_214",
    title: "Morning routine",
    items: hcTemplates[0]!.items,
    assigneeId: "u_rosa",
    recurrence: { type: "weekdays", weekdays: ["mon", "tue", "wed", "thu", "fri", "sat"], startD: -40 },
    leaveRule: { mode: "reassign", fallbackPersonId: "u_noor" },
    fromTemplateId: "tpl_starter_morning",
    createdById: "u_noor",
    tickedToday: [0, 1],
  },
  {
    id: "cl_evening_214",
    householdId: "hh_214",
    title: "Kitchen close-down",
    items: hcTemplates[2]!.items,
    assigneeId: "u_maribel",
    recurrence: { type: "weekdays", weekdays: monToFri, startD: -25 },
    leaveRule: { mode: "skip" },
    fromTemplateId: "tpl_starter_evening",
    createdById: "u_noor",
  },
  {
    id: "cl_guest_214",
    householdId: "hh_214",
    title: "Guest room ready",
    items: [
      { label: "Fresh bed linen", required: true },
      { label: "Towels and toiletries", required: true },
    ],
    assigneeId: "u_rosa",
    recurrence: { type: "one_time", startD: -30 },
    createdById: "u_karim",
    archivedD: -12,
  },
  {
    id: "cl_deep_305",
    householdId: "hh_305",
    title: "Weekly deep clean",
    items: hcTemplates[1]!.items,
    assigneeId: "u_maribel",
    recurrence: { type: "weekly", weekdays: ["sat"], startD: -35 },
    leaveRule: { mode: "skip" },
    fromTemplateId: "tpl_starter_deep",
    createdById: "u_priya",
  },
  {
    id: "cl_morning_e11",
    householdId: "hh_e11",
    title: "Morning routine",
    items: hcTemplates[0]!.items,
    assigneeId: "u_divya",
    recurrence: { type: "daily", startD: -20 },
    leaveRule: { mode: "skip" },
    fromTemplateId: "tpl_starter_morning",
    createdById: "u_ingrid",
    tickedToday: [0],
  },
];

export type SeedHcGrocery = {
  id: string;
  householdId: string;
  name: string;
  quantity: number;
  unit: GroceryUnit;
  store?: string;
  category: GroceryCategory;
  priority: GroceryPriority;
  budgetLabel?: string;
  estimatedMinor?: number;
  meal?: { d: number; meal: MealType; title: string };
  note?: string;
  status: "requested" | "approved" | "rejected" | "on_list" | "purchased" | "not_available";
  requestedById: string;
  requestedD: number;
  reviewedById?: string;
  rejectReason?: string;
  listId?: string;
  actualMinor?: number;
};
export const hcGroceries: SeedHcGrocery[] = [
  // To review
  { id: "gi_yogurt", householdId: "hh_214", name: "Greek yogurt", quantity: 4, unit: "pack", store: "Spinneys", category: "dairy", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 2800, status: "requested", requestedById: "u_karim", requestedD: 0 },
  { id: "gi_soap", householdId: "hh_214", name: "Dish soap", quantity: 2, unit: "each", store: "Carrefour", category: "household", priority: "urgent", estimatedMinor: 1600, note: "We ran out this morning.", status: "requested", requestedById: "u_rosa", requestedD: 0 },
  { id: "gi_rice", householdId: "hh_214", name: "Basmati rice", quantity: 5, unit: "kg", store: "Lulu", category: "pantry", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 4500, meal: { d: 2, meal: "dinner", title: "Chicken biryani" }, status: "requested", requestedById: "u_maribel", requestedD: -1 },
  // Approved, not on a list
  { id: "gi_oil", householdId: "hh_214", name: "Olive oil", quantity: 1, unit: "l", store: "Spinneys", category: "pantry", priority: "low", budgetLabel: "Weekly groceries", estimatedMinor: 3900, status: "approved", requestedById: "u_noor", requestedD: -1, reviewedById: "u_noor" },
  { id: "gi_balloons", householdId: "hh_214", name: "Party balloons", quantity: 2, unit: "pack", store: "Carrefour", category: "other", priority: "normal", budgetLabel: "Birthday party", estimatedMinor: 2500, status: "approved", requestedById: "u_karim", requestedD: -2, reviewedById: "u_noor" },
  // Rejected
  { id: "gi_energy", householdId: "hh_214", name: "Energy drinks", quantity: 12, unit: "each", category: "other", priority: "low", status: "rejected", requestedById: "u_karim", requestedD: -4, reviewedById: "u_noor", rejectReason: "Not this week." },
  // On Rosa's list (shopping, 2 of 5 bought)
  { id: "gi_milk", householdId: "hh_214", name: "Milk", quantity: 4, unit: "l", store: "Carrefour", category: "dairy", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 2400, status: "purchased", requestedById: "u_rosa", requestedD: -1, reviewedById: "u_noor", listId: "gl_today", actualMinor: 2600 },
  { id: "gi_bread", householdId: "hh_214", name: "Wholemeal bread", quantity: 2, unit: "each", store: "Carrefour", category: "bakery", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 1200, status: "purchased", requestedById: "u_noor", requestedD: -1, reviewedById: "u_noor", listId: "gl_today", actualMinor: 1100 },
  { id: "gi_tomatoes", householdId: "hh_214", name: "Tomatoes", quantity: 1, unit: "kg", store: "Carrefour", category: "produce", priority: "normal", budgetLabel: "Weekly groceries", estimatedMinor: 800, meal: { d: 0, meal: "dinner", title: "Lentil soup" }, status: "on_list", requestedById: "u_maribel", requestedD: -2, reviewedById: "u_noor", listId: "gl_today" },
  { id: "gi_chicken", householdId: "hh_214", name: "Chicken thighs", quantity: 2, unit: "kg", store: "Carrefour", category: "meat_fish", priority: "urgent", budgetLabel: "Weekly groceries", estimatedMinor: 5200, meal: { d: 2, meal: "dinner", title: "Chicken biryani" }, status: "on_list", requestedById: "u_maribel", requestedD: -2, reviewedById: "u_noor", listId: "gl_today" },
  { id: "gi_bananas", householdId: "hh_214", name: "Bananas", quantity: 1, unit: "bunch", store: "Carrefour", category: "produce", priority: "low", estimatedMinor: 700, status: "on_list", requestedById: "u_noor", requestedD: -2, reviewedById: "u_noor", listId: "gl_today" },
  // Purchased list waiting for reconciliation (over budget)
  { id: "gi_detergent", householdId: "hh_214", name: "Laundry detergent", quantity: 1, unit: "each", store: "Lulu", category: "household", priority: "normal", estimatedMinor: 4200, status: "purchased", requestedById: "u_rosa", requestedD: -5, reviewedById: "u_noor", listId: "gl_lulu", actualMinor: 4600 },
  { id: "gi_flour", householdId: "hh_214", name: "Flour", quantity: 2, unit: "kg", store: "Lulu", category: "pantry", priority: "normal", estimatedMinor: 1400, status: "purchased", requestedById: "u_maribel", requestedD: -5, reviewedById: "u_noor", listId: "gl_lulu", actualMinor: 1500 },
  { id: "gi_salmon", householdId: "hh_214", name: "Salmon fillets", quantity: 1, unit: "kg", store: "Lulu", category: "meat_fish", priority: "normal", estimatedMinor: 6800, status: "purchased", requestedById: "u_noor", requestedD: -5, reviewedById: "u_noor", listId: "gl_lulu", actualMinor: 8900 },
  { id: "gi_saffron", householdId: "hh_214", name: "Saffron", quantity: 1, unit: "g", store: "Lulu", category: "pantry", priority: "low", estimatedMinor: 2000, status: "not_available", requestedById: "u_maribel", requestedD: -5, reviewedById: "u_noor", listId: "gl_lulu" },
  // Reconciled last week
  { id: "gi_eggs", householdId: "hh_214", name: "Eggs", quantity: 2, unit: "dozen", store: "Spinneys", category: "dairy", priority: "normal", estimatedMinor: 2200, status: "purchased", requestedById: "u_rosa", requestedD: -9, reviewedById: "u_noor", listId: "gl_last", actualMinor: 2300 },
  { id: "gi_paper", householdId: "hh_214", name: "Kitchen paper", quantity: 2, unit: "pack", store: "Spinneys", category: "household", priority: "normal", estimatedMinor: 1800, status: "purchased", requestedById: "u_rosa", requestedD: -9, reviewedById: "u_noor", listId: "gl_last", actualMinor: 1800 },
  // House 305 (Maribel shops)
  { id: "gi_coffee_305", householdId: "hh_305", name: "Coffee beans", quantity: 1, unit: "pack", store: "Spinneys", category: "pantry", priority: "normal", estimatedMinor: 5500, status: "on_list", requestedById: "u_priya", requestedD: -1, reviewedById: "u_priya", listId: "gl_305" },
  { id: "gi_spinach_305", householdId: "hh_305", name: "Spinach", quantity: 2, unit: "bunch", store: "Spinneys", category: "produce", priority: "normal", estimatedMinor: 900, status: "on_list", requestedById: "u_maribel", requestedD: -1, reviewedById: "u_priya", listId: "gl_305" },
  { id: "gi_sponges_305", householdId: "hh_305", name: "Sponges", quantity: 1, unit: "pack", category: "household", priority: "low", status: "requested", requestedById: "u_maribel", requestedD: 0 },
  // Elm Crossing
  { id: "gi_oats_e11", householdId: "hh_e11", name: "Oats", quantity: 1, unit: "kg", category: "pantry", priority: "normal", status: "requested", requestedById: "u_divya", requestedD: 0 },
];

export type SeedHcList = {
  id: string;
  householdId: string;
  title: string;
  shopperId: string;
  store?: string;
  dueD: number;
  budgetMinor?: number;
  status: "assigned" | "shopping" | "purchased" | "receipt_attached" | "reconciled";
  receipt?: { totalMinor: number; purchasedD: number; fileName: string };
  expense?: { amountMinor: number; paidBy: PaidBy; d: number };
};
export const hcLists: SeedHcList[] = [
  { id: "gl_today", householdId: "hh_214", title: "Weekly shop", shopperId: "u_rosa", store: "Carrefour", dueD: 0, budgetMinor: 15000, status: "shopping" },
  { id: "gl_lulu", householdId: "hh_214", title: "Lulu run", shopperId: "u_rosa", store: "Lulu", dueD: -2, budgetMinor: 12000, status: "receipt_attached", receipt: { totalMinor: 15000, purchasedD: -2, fileName: "lulu-receipt.jpg" } },
  { id: "gl_last", householdId: "hh_214", title: "Spinneys top-up", shopperId: "u_noor", store: "Spinneys", dueD: -8, status: "reconciled", receipt: { totalMinor: 4100, purchasedD: -8, fileName: "spinneys.pdf" }, expense: { amountMinor: 4100, paidBy: "household_card", d: -8 } },
  { id: "gl_305", householdId: "hh_305", title: "Weekend shop", shopperId: "u_maribel", store: "Spinneys", dueD: 1, budgetMinor: 8000, status: "assigned" },
];

export const hcInventory: { id: string; householdId: string; name: string; quantity: number; unit: GroceryUnit; location: InventoryLocation; lastD?: number }[] = [
  { id: "inv_eggs", householdId: "hh_214", name: "Eggs", quantity: 2, unit: "dozen", location: "fridge", lastD: -8 },
  { id: "inv_paper", householdId: "hh_214", name: "Kitchen paper", quantity: 2, unit: "pack", location: "pantry", lastD: -8 },
  { id: "inv_rice", householdId: "hh_214", name: "Basmati rice", quantity: 1, unit: "kg", location: "pantry", lastD: -30 },
  { id: "inv_peas", householdId: "hh_214", name: "Frozen peas", quantity: 3, unit: "pack", location: "freezer", lastD: -21 },
];

export type SeedHcMeal = { householdId: string; d: number; meal: MealType; title: string; servings?: number; notes?: string; groceryRequested?: boolean; ingredients?: { name: string; quantity: number; unit: GroceryUnit; category: GroceryCategory }[] };
/** `d` is the day offset of the meal; the builder files it under that date's week. */
export const hcMeals: SeedHcMeal[] = [
  { householdId: "hh_214", d: 0, meal: "breakfast", title: "Oats with berries", servings: 4 },
  { householdId: "hh_214", d: 0, meal: "dinner", title: "Lentil soup", servings: 4, notes: "Mild for the kids. Staff can see this.", groceryRequested: true, ingredients: [{ name: "Red lentils", quantity: 500, unit: "g", category: "pantry" }, { name: "Tomatoes", quantity: 1, unit: "kg", category: "produce" }] },
  { householdId: "hh_214", d: 1, meal: "breakfast", title: "Eggs and toast", servings: 4 },
  { householdId: "hh_214", d: 1, meal: "dinner", title: "Grilled salmon", servings: 4, ingredients: [{ name: "Salmon fillets", quantity: 1, unit: "kg", category: "meat_fish" }, { name: "Lemons", quantity: 4, unit: "each", category: "produce" }] },
  { householdId: "hh_214", d: 2, meal: "dinner", title: "Chicken biryani", servings: 6, groceryRequested: true, ingredients: [{ name: "Chicken thighs", quantity: 2, unit: "kg", category: "meat_fish" }, { name: "Basmati rice", quantity: 5, unit: "kg", category: "pantry" }, { name: "Plain yogurt", quantity: 1, unit: "pack", category: "dairy" }] },
  { householdId: "hh_214", d: 3, meal: "breakfast", title: "Pancakes", servings: 4, ingredients: [{ name: "Flour", quantity: 1, unit: "kg", category: "pantry" }, { name: "Eggs", quantity: 1, unit: "dozen", category: "dairy" }] },
  { householdId: "hh_214", d: 3, meal: "dinner", title: "Vegetable pasta", servings: 4 },
  { householdId: "hh_214", d: 4, meal: "lunch", title: "Falafel wraps", servings: 4 },
  { householdId: "hh_214", d: -7, meal: "dinner", title: "Beef stew", servings: 4 },
  { householdId: "hh_214", d: -6, meal: "dinner", title: "Fish tacos", servings: 4 },
  { householdId: "hh_214", d: -5, meal: "breakfast", title: "Shakshuka", servings: 4 },
  { householdId: "hh_305", d: 0, meal: "dinner", title: "Paneer curry", servings: 2 },
];

export type SeedHcAttendance = { staffId: string; d: number; inTime?: string; outTime?: string; offlineMinutes?: number; note?: string; corrected?: { inTime?: string; outTime?: string; byId: string; reason: string } };
export const hcAttendance: SeedHcAttendance[] = [
  { staffId: "stf_rosa_214", d: 0, inTime: "08:02" },
  { staffId: "stf_rosa_214", d: -1, inTime: "07:58", outTime: "16:05" },
  { staffId: "stf_rosa_214", d: -2, inTime: "08:31", outTime: "16:10", note: "Traffic on the main road." },
  { staffId: "stf_rosa_214", d: -3, inTime: "08:00", outTime: "16:00", offlineMinutes: 22 },
  { staffId: "stf_rosa_214", d: -4, inTime: "08:05" },
  { staffId: "stf_rosa_214", d: -5, inTime: "08:10", outTime: "15:50", corrected: { inTime: "07:55", byId: "u_noor", reason: "Rosa arrived early; the app was offline." } },
  { staffId: "stf_maribel_214", d: -1, inTime: "14:02", outTime: "20:01" },
  { staffId: "stf_maribel_214", d: -2, inTime: "13:58", outTime: "20:10" },
  { staffId: "stf_maribel_214", d: -3, inTime: "14:20", outTime: "19:55" },
  { staffId: "stf_maribel_305", d: -4, inTime: "08:00", outTime: "12:00" },
  { staffId: "stf_divya_e11", d: 0, inTime: "08:55" },
];

export type SeedHcLeave = { id: string; staffId: string; type: LeaveType; startD: number; endD: number; partOfDay: PartOfDay; reason?: string; status: LeaveStatus; createdD: number; decidedById?: string; decidedD?: number; decisionReason?: string };
export const hcLeave: SeedHcLeave[] = [
  { id: "lv_maribel_now", staffId: "stf_maribel_214", type: "annual", startD: 0, endD: 1, partOfDay: "full", reason: "Family visit.", status: "approved", createdD: -9, decidedById: "u_noor", decidedD: -8 },
  { id: "lv_rosa_next", staffId: "stf_rosa_214", type: "annual", startD: 6, endD: 7, partOfDay: "full", reason: "Renewing my passport.", status: "pending", createdD: -1 },
  { id: "lv_rosa_sick", staffId: "stf_rosa_214", type: "sick", startD: -20, endD: -20, partOfDay: "full", status: "approved", createdD: -20, decidedById: "u_noor", decidedD: -20 },
  { id: "lv_maribel_declined", staffId: "stf_maribel_214", type: "unpaid", startD: -14, endD: -12, partOfDay: "full", reason: "Trip home.", status: "declined", createdD: -25, decidedById: "u_noor", decidedD: -24, decisionReason: "We have guests that week. Can we find other dates?" },
  { id: "lv_maribel_305", staffId: "stf_maribel_305", type: "other", startD: 10, endD: 10, partOfDay: "morning", reason: "Doctor's appointment.", status: "pending", createdD: -1 },
];

export const hcRecognition: { id: string; staffId: string; kind: RecognitionKind; message: string; givenById: string; d: number }[] = [
  { id: "rec_1", staffId: "stf_rosa_214", kind: "above_and_beyond", message: "Thank you for staying late to help with the party set-up. Everything looked wonderful.", givenById: "u_noor", d: -3 },
  { id: "rec_2", staffId: "stf_maribel_214", kind: "thank_you", message: "The biryani last week was a huge hit with our guests.", givenById: "u_karim", d: -6 },
  { id: "rec_3", staffId: "stf_rosa_214", kind: "milestone", message: "One year with us. We're so grateful for all you do.", givenById: "u_noor", d: -55 },
  { id: "rec_4", staffId: "stf_maribel_305", kind: "thank_you", message: "The flat looks spotless every weekend. Thank you!", givenById: "u_priya", d: -10 },
];

export const hcHouseRequests: { id: string; householdId: string; title: string; details?: string; area: HouseRequestArea; priority: GroceryPriority; status: HouseRequestStatus; assigneeId?: string; reportedById: string; d: number; notes?: { byId: string; d: number; text: string }[] }[] = [
  { id: "hr_tap", householdId: "hh_214", title: "Guest bathroom tap is dripping", details: "It drips even when fully closed.", area: "bathroom", priority: "normal", status: "open", reportedById: "u_rosa", d: -1 },
  { id: "hr_bulb", householdId: "hh_214", title: "Replace the hallway bulb", area: "living", priority: "low", status: "in_progress", assigneeId: "u_rosa", reportedById: "u_karim", d: -3, notes: [{ byId: "u_rosa", d: -2, text: "Bought a new bulb; fitting it tomorrow." }] },
  { id: "hr_hinge", householdId: "hh_214", title: "Kitchen cupboard hinge is loose", area: "kitchen", priority: "low", status: "done", assigneeId: "u_karim", reportedById: "u_maribel", d: -12 },
  { id: "hr_door_305", householdId: "hh_305", title: "Balcony door sticks", area: "outdoor", priority: "normal", status: "open", reportedById: "u_priya", d: -2 },
];

/** Household Assistant suggestions (Premium only). */
export const hcSuggestions: { id: string; householdId: string; kind: "add_task" | "grocery" | "reassign" | "recognition"; title: string; detail: string; acceptLabel: string }[] = [
  { id: "sg_1", householdId: "hh_e11", kind: "add_task", title: "Add a weekly fridge clean", detail: "Divya has free time on Saturday afternoons. A weekly fridge clean fits there.", acceptLabel: "Add task" },
  { id: "sg_2", householdId: "hh_e11", kind: "grocery", title: "Oats are running low", detail: "You usually buy oats every two weeks. Add 1 kg to the grocery list?", acceptLabel: "Add to groceries" },
  { id: "sg_3", householdId: "hh_e11", kind: "recognition", title: "Thank Divya for 30 days of floors", detail: "Divya has finished the floors every day this month.", acceptLabel: "Send a thank-you" },
];

/** Staff accounts and verified marketplace listings that Add staff can find (never other employers' records). */
export const hcCandidates: { staffUserId?: string; listingId?: string; campId: string; name: string; jobRoles: JobRole[]; verified: boolean }[] = [
  { staffUserId: "u_joy", campId: "camp_alder", name: "Joy Mwangi", jobRoles: ["housekeeper", "nanny"], verified: true },
  { staffUserId: "u_maribel", campId: "camp_alder", name: "Maribel Santos", jobRoles: ["cook", "housekeeper"], verified: true },
  { listingId: "lst_ana", campId: "camp_alder", name: "Ana Reyes", jobRoles: ["caregiver"], verified: true },
  { listingId: "lst_samuel", campId: "camp_alder", name: "Samuel Otieno", jobRoles: ["gardener", "driver"], verified: true },
  { staffUserId: "u_rosa", campId: "camp_alder", name: "Rosa Dela Cruz", jobRoles: ["housekeeper"], verified: true },
];
