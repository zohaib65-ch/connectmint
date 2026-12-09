// Labels for the bus module (client-safe). Server copy (ActionState.reason, problem.detail) is shown as given;
// these cover badges, enums and short UI words only.
import type { StatusKey } from "@/components/shared/display/status";
import type {
  ApprovalType,
  ChangeRequestType,
  DiscrepancyType,
  ExemptionType,
  LiveStatusType,
  ManifestStatus,
  ReleaseMode,
  RuleTierCondition,
  ShiftDetail,
  ShiftStatus,
  SwapState,
  Weekday,
} from "@/lib/api/domains/bus/types";

export const weekdayShort: Record<Weekday, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri" };
export const weekdayLong: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday" };
export const directionLabel = (d: string) => (d === "am" ? "AM" : d === "pm" ? "PM" : "Other");
export const directionLong = (d: string) => (d === "am" ? "Morning (AM)" : d === "pm" ? "Afternoon (PM)" : "Other");

export const liveTypeLabel: Record<LiveStatusType, string> = {
  heading_home: "Heading home",
  five_minutes: "5 minutes away",
  delay: "Delay",
  departed: "Departed",
  arrived: "Arrived",
  route_change: "Route change",
  cancelled: "Cancelled",
  emergency: "Emergency notice",
};
export const liveTypeStatus: Record<LiveStatusType, StatusKey> = {
  heading_home: "heading_home",
  five_minutes: "five_minutes_away",
  delay: "delay",
  departed: "departed",
  arrived: "arrived",
  route_change: "route_change",
  cancelled: "cancelled",
  emergency: "emergency",
};

export const manifestLabel: Record<ManifestStatus, string> = { expected: "Expected", not_riding: "Not riding", boarded: "Boarded", absent: "Absent", dropped_off: "Dropped off" };

export const shiftStatusBadge: Record<ShiftStatus, { status: StatusKey; label: string }> = {
  open: { status: "open", label: "Open" },
  full: { status: "full", label: "Full" },
  cancelled: { status: "cancelled", label: "Cancelled" },
  blocked: { status: "cancelled", label: "No buses" },
};
export const runStateBadge: Record<ShiftDetail["runState"], { status: StatusKey; label: string }> = {
  assigned: { status: "enrolled", label: "Assigned" },
  checked_in: { status: "checked_in", label: "Checked in" },
  completed: { status: "verified", label: "Completed" },
  missed: { status: "missed", label: "Missed" },
  released: { status: "released", label: "Released" },
  swap_pending: { status: "swap_pending", label: "Swap pending" },
  open: { status: "open", label: "Open" },
};
export const creditBadge: Record<ShiftDetail["credit"]["status"], { status: StatusKey; label: string } | null> = {
  none: null,
  pending: { status: "awaiting_verification", label: "Waiting for verification" },
  verified: { status: "verified", label: "Credit verified" },
  declined: { status: "not_credited", label: "Not credited" },
};
export const swapBadge: Record<SwapState, { status: StatusKey; label: string }> = {
  awaiting_replacement: { status: "swap_pending", label: "Waiting for reply" },
  awaiting_coordinator: { status: "pending", label: "Waiting for coordinator" },
  approved: { status: "approved", label: "Approved" },
  declined: { status: "denied", label: "Declined" },
  denied: { status: "denied", label: "Denied" },
  cancelled: { status: "withdrawn", label: "Cancelled" },
};
export const approvalTypeLabel: Record<ApprovalType, string> = {
  join: "Join",
  leave: "Leave",
  late_enrollment: "Late enrollment",
  change: "Enrollment change",
  swap: "Swap",
  release: "Release",
  exception: "Exception",
  roster_adjustment: "Roster adjustment",
};
export const approvalStateBadge: Record<string, { status: StatusKey; label: string }> = {
  pending: { status: "pending", label: "Pending" },
  awaiting_replacement: { status: "swap_pending", label: "Waiting for replacement" },
  approved: { status: "approved", label: "Approved" },
  denied: { status: "denied", label: "Denied" },
};
export const changeTypeLabel: Record<ChangeRequestType, string> = {
  rides: "Change ride days",
  stop: "Change stop",
  add_child: "Add a child",
  remove_child: "Remove a child",
  bus: "Change bus",
  leave: "Leave the programme",
};
export const changeStatusBadge: Record<string, { status: StatusKey; label: string }> = {
  pending: { status: "pending", label: "Pending" },
  approved: { status: "approved", label: "Approved" },
  denied: { status: "denied", label: "Denied" },
  withdrawn: { status: "withdrawn", label: "Withdrawn" },
};
export const discrepancyLabel: Record<DiscrepancyType, string> = {
  not_riding_boarded: "Boarded while marked Not riding",
  unlisted_rider: "Rider not on the list",
  departed_expected: "Departed with riders Expected",
  closed_boarded: "Closed with riders Boarded",
  headcount_mismatch: "Headcount mismatch",
};
export const exemptionTypeLabel: Record<ExemptionType, string> = {
  full: "Full exemption",
  reduced: "Reduced shifts",
  additional: "Additional shifts",
  hardship: "Hardship exception",
  early_window: "Early claim window",
};
export const exemptionStatusBadge: Record<string, { status: StatusKey; label: string }> = {
  active: { status: "approved", label: "Active" },
  expired: { status: "expired", label: "Expired" },
  revoked: { status: "revoked", label: "Revoked" },
};
export const releaseModeLabel: Record<ReleaseMode, { title: string; description: string }> = {
  fcfs: { title: "First come, first served", description: "Every shift opens at once and stays open until filled." },
  all_at_once: { title: "All at once", description: "One window for everyone, with a claim limit." },
  staggered: { title: "Staggered windows", description: "Groups claim in turn: Tier 1 first, then Tier 2, then anyone below quota." },
  assigned: { title: "Assigned slots", description: "Each household picks only from slots set aside for it." },
  coordinator: { title: "Coordinator assigns", description: "No self-claiming. The coordinator fills every shift." },
};
export const windowGroupLabel: Record<string, string> = { all: "Everyone", tier_1: "Tier 1", tier_2: "Tier 2", early: "Early window", below_quota: "Below quota" };
export const tierConditionLabel: Record<RuleTierCondition, string> = {
  children_1: "1 child enrolled",
  children_2: "2 children enrolled",
  children_3plus: "3 or more children",
  rides_5: "5+ rides a week",
  rides_10: "10 rides a week",
};
export const enrollmentStatusBadge: Record<string, { status: StatusKey; label: string }> = {
  enrolled: { status: "enrolled", label: "Enrolled" },
  pending_assignment: { status: "pending_assignment", label: "Waiting for a seat" },
  late_pending: { status: "late_pending", label: "Late enrollment pending" },
  declined: { status: "denied", label: "Declined" },
  none: { status: "draft", label: "Not enrolled" },
  draft: { status: "draft", label: "Draft" },
};
export const dutyStatusLabel: Record<string, string> = {
  opted_in: "Opted in for duty",
  exemption_approved: "Exempt from duty",
  exemption_pending: "Exemption requested",
  reduced_quota: "Reduced quota",
  none: "No duty choice",
};

/** Friendly copy for problem codes the screens surface in toasts (server detail wins when present). */
export const problemMessages: Record<string, string> = {
  bus_not_participant: "Bus duty isn't part of your household's plan this term.",
  roster_changed: "The roster changed. Review the update, then mark again.",
  cutoff_passed: "Changes for this ride closed at the cutoff.",
  duplicate_status: "Someone just posted this status.",
  stale: "This changed while you were working. The latest version is shown.",
  precondition_failed: "Someone else saved this a moment ago. Reload to see their changes.",
  proposal_stale: "Enrollments changed since the proposal. Generate it again.",
  preview_stale: "The roster changed since the preview. Preview again.",
};

export const problemText = (p: { code?: string; detail?: string; title?: string; errors?: { message: string }[] }) =>
  p.errors?.[0]?.message ?? p.detail ?? (p.code ? problemMessages[p.code] : undefined) ?? p.title ?? "Something went wrong. Try again.";
