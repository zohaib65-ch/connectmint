// Labels for HomeConnect Lite and the staff workspace (client-safe). Server copy (problem.detail) is shown as given;
// these cover badges, enums and short UI words only.
import type { StatusKey } from "@/components/shared/display/status";
import type {
  AttendanceStatus,
  EmploymentType,
  GroceryCategory,
  GroceryItemStatus,
  GroceryPriority,
  GroceryUnit,
  HouseRequestArea,
  HouseRequestStatus,
  InventoryLocation,
  JobRole,
  LeaveStatus,
  LeaveType,
  ListStatus,
  MealType,
  Money,
  OccurrenceStatus,
  PaidBy,
  PartOfDay,
  PayFrequency,
  RecognitionKind,
  Recurrence,
  StaffPermission,
  StaffStatus,
  TimelineStage,
  Weekday,
} from "@/lib/api/domains/home-connect/types";

export const WEEKDAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const weekdayShort: Record<Weekday, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
export const weekdayLong: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export const jobRoleLabel: Record<JobRole, string> = {
  housekeeper: "Housekeeper",
  cook: "Cook",
  driver: "Driver",
  gardener: "Gardener",
  nanny: "Nanny",
  caregiver: "Caregiver",
  other: "Other",
};
export const employmentTypeLabel: Record<EmploymentType, string> = { full_time: "Full time", part_time: "Part time", live_in: "Live-in", occasional: "Occasional" };
export const payFrequencyLabel: Record<PayFrequency, string> = { hourly: "per hour", weekly: "per week", monthly: "per month" };
export const permissionLabel: Record<StaffPermission, { title: string; description: string }> = {
  request_groceries: { title: "Request groceries", description: "Add items for the household to review." },
  shop: { title: "Shop for the household", description: "Be assigned shopping lists, tick purchases and attach receipts." },
  view_meal_plan: { title: "See the meal plan", description: "Read this week’s meals. Only household adults can change them." },
};
export const staffStatusBadge: Record<StaffStatus, { status: StatusKey; label: string }> = {
  active: { status: "active", label: "Active" },
  invited: { status: "invited", label: "Invited" },
  ended: { status: "ended", label: "Ended" },
};

export const occurrenceBadge: Record<OccurrenceStatus, { status: StatusKey; label: string }> = {
  assigned: { status: "assigned", label: "To do" },
  in_progress: { status: "in_progress", label: "In progress" },
  awaiting_verification: { status: "awaiting_verification", label: "Awaiting check" },
  completed: { status: "completed", label: "Done" },
  verified: { status: "verified", label: "Verified" },
  skipped: { status: "skipped", label: "Skipped" },
  overdue: { status: "overdue", label: "Overdue" },
  archived: { status: "archived", label: "Archived" },
};
export const stageLabel: Record<TimelineStage, string> = {
  assigned: "Assigned",
  notified: "Notified",
  started: "Started",
  completed: "Completed",
  verified: "Verified",
  sent_back: "Sent back",
  skipped: "Skipped",
  reassigned: "Reassigned",
  archived: "Archived",
};

export const attendanceBadge: Record<AttendanceStatus, { status: StatusKey; label: string }> = {
  checked_in: { status: "checked_in", label: "Checked in" },
  checked_out: { status: "checked_out", label: "Checked out" },
  not_checked_in: { status: "not_checked_in", label: "Not checked in" },
  on_leave: { status: "on_leave", label: "On leave" },
  not_scheduled: { status: "not_scheduled", label: "Not scheduled" },
};

export const leaveTypeLabel: Record<LeaveType, string> = { annual: "Annual leave", sick: "Sick leave", unpaid: "Unpaid leave", other: "Other" };
export const partOfDayLabel: Record<PartOfDay, string> = { full: "Full day", morning: "Morning", afternoon: "Afternoon" };
export const leaveBadge: Record<LeaveStatus, { status: StatusKey; label: string }> = {
  pending: { status: "pending", label: "Pending" },
  approved: { status: "approved", label: "Approved" },
  declined: { status: "declined", label: "Declined" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};

export const unitLabel: Record<GroceryUnit, string> = { each: "each", pack: "pack", kg: "kg", g: "g", l: "L", ml: "ml", dozen: "dozen", bunch: "bunch" };
export const UNITS = Object.keys(unitLabel) as GroceryUnit[];
export const categoryLabel: Record<GroceryCategory, string> = {
  produce: "Fruit and vegetables",
  dairy: "Dairy and eggs",
  meat_fish: "Meat and fish",
  bakery: "Bakery",
  pantry: "Pantry",
  frozen: "Frozen",
  household: "Household",
  personal_care: "Personal care",
  other: "Other",
};
export const CATEGORIES = Object.keys(categoryLabel) as GroceryCategory[];
export const priorityLabel: Record<GroceryPriority, string> = { low: "Low", normal: "Normal", urgent: "Urgent" };
export const groceryBadge: Record<GroceryItemStatus, { status: StatusKey; label: string }> = {
  requested: { status: "requested", label: "To review" },
  approved: { status: "approved", label: "Approved" },
  rejected: { status: "rejected", label: "Not approved" },
  on_list: { status: "on_list", label: "On a list" },
  purchased: { status: "purchased", label: "Bought" },
  not_available: { status: "not_available", label: "Not available" },
};
export const listBadge: Record<ListStatus, { status: StatusKey; label: string }> = {
  assigned: { status: "shopper_assigned", label: "Shopper assigned" },
  shopping: { status: "shopping", label: "Shopping" },
  purchased: { status: "purchased", label: "Bought, no receipt" },
  receipt_attached: { status: "needs_reconciling", label: "Needs reconciling" },
  reconciled: { status: "reconciled", label: "Reconciled" },
};
export const locationLabel: Record<InventoryLocation, string> = { pantry: "Pantry", fridge: "Fridge", freezer: "Freezer", other: "Other" };
export const paidByLabel: Record<PaidBy, string> = { household_card: "Household card", household_cash: "Household cash", shopper: "Shopper paid (to repay)" };

export const MEALS: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
export const mealLabel: Record<MealType, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };

export const recognitionLabel: Record<RecognitionKind, string> = { thank_you: "Thank you", above_and_beyond: "Above and beyond", milestone: "Milestone" };

export const areaLabel: Record<HouseRequestArea, string> = {
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  bedroom: "Bedroom",
  living: "Living areas",
  outdoor: "Outdoor and garden",
  laundry: "Laundry",
  other: "Other",
};
export const houseRequestBadge: Record<HouseRequestStatus, { status: StatusKey; label: string }> = {
  open: { status: "open", label: "Open" },
  in_progress: { status: "in_progress", label: "In progress" },
  done: { status: "completed", label: "Done" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};

// ---- Dates, times and money ----------------------------------------------------------------------------------

const utc = (d: string) => new Date(`${d}T12:00:00Z`);
/** A camp-local "YYYY-MM-DD" shown without time-zone drift. */
export function fmtDate(date: string, style: "short" | "long" | "weekday" | "dayMonth" = "short"): string {
  const opts: Intl.DateTimeFormatOptions =
    style === "long"
      ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : style === "weekday"
        ? { weekday: "short", day: "numeric", month: "short" }
        : style === "dayMonth"
          ? { day: "numeric", month: "short" }
          : { day: "numeric", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(utc(date));
}
export const fmtRange = (a: string, b: string) => (a === b ? fmtDate(a, "weekday") : `${fmtDate(a, "dayMonth")} to ${fmtDate(b, "dayMonth")}`);
export function addDays(date: string, days: number): string {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const weekdayOf = (date: string): Weekday => (["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const)[utc(date).getUTCDay()]!;
export const mondayOf = (date: string) => addDays(date, -((utc(date).getUTCDay() + 6) % 7));
export const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function fmtMoney(m: Money | undefined): string {
  if (!m) return "";
  const digits = ["JPY", "KRW"].includes(m.currency) ? 0 : ["BHD", "KWD", "OMR"].includes(m.currency) ? 3 : 2;
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: m.currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(m.amountMinor / 10 ** digits);
}

const joinAnd = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/** Plain-English summary of an API recurrence ("Every Mon, Wed and Fri at 09:00, 2 dates skipped"). */
export function recurrenceText(r: Recurrence): string {
  let base: string;
  switch (r.type) {
    case "one_time":
      base = `Once, ${fmtDate(r.startDate, "weekday")}`;
      break;
    case "daily":
      base = "Every day";
      break;
    case "weekly":
      base = `Every week on ${weekdayLong[weekdayOf(r.startDate)]}`;
      break;
    case "weekdays":
      base = `Every ${joinAnd((r.weekdays ?? []).map((d) => weekdayShort[d]))}`;
      break;
    case "biweekly":
      base = `Every 2 weeks on ${weekdayLong[weekdayOf(r.startDate)]}`;
      break;
    case "monthly":
      base = `Every month on day ${Number(r.startDate.slice(8))}`;
      break;
    case "custom": {
      const n = r.interval ?? 1;
      const unit = r.unit ?? "day";
      base = n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
      break;
    }
  }
  if (r.dueTime) base += ` at ${r.dueTime}`;
  if (r.type !== "one_time") {
    if (r.endDate) base += `, until ${fmtDate(r.endDate, "dayMonth")}`;
    else if (r.count) base += `, ${r.count} times`;
  }
  const skips = r.skipDates?.length ?? 0;
  if (skips) base += `, ${skips} ${skips === 1 ? "date" : "dates"} skipped`;
  return base;
}

export const recurrenceTypeLabel: Record<Recurrence["type"], string> = {
  one_time: "One time",
  daily: "Every day",
  weekly: "Every week",
  weekdays: "Selected weekdays",
  biweekly: "Every 2 weeks",
  monthly: "Every month",
  custom: "Custom interval",
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const problemMessages: Record<string, string> = {
  plan_locked: "HomeConnect is part of the Plus plan.",
  version_conflict: "This changed since you opened it. The page now shows the latest version.",
  precondition_failed: "This changed since you opened it. The page now shows the latest version.",
  staff_inactive: "That person no longer works for your household. Choose someone else.",
  outside_working_hours: "That time is outside the staff member’s working hours.",
  duplicate_receipt: "This receipt looks like one already attached.",
  on_leave: "You’re on approved leave today.",
  note_required: "Add a note to explain why.",
};
export const problemText = (p: { code?: string; detail?: string; title?: string; errors?: { message: string }[] }) =>
  p.errors?.[0]?.message ?? p.detail ?? (p.code ? problemMessages[p.code] : undefined) ?? p.title ?? "Something went wrong. Try again.";

/** "House 214" for a camp house; a standalone household (M3) has no number, so its name is shown as is. */
export const houseLabel = (house: string) => (/^\d/.test(house) ? `House ${house}` : house);
