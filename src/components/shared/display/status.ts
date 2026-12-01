// Every domain status maps to one of five tones (docs/design-system.md § Status colours).
// Feature code passes a status key; it never picks a colour.

export type StatusTone = "neutral" | "info" | "attention" | "success" | "danger";

export const statusCatalog = {
  // generic lifecycle
  draft: { label: "Draft", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
  closed: { label: "Closed", tone: "neutral" },
  submitted: { label: "Submitted", tone: "info" },
  scheduled: { label: "Scheduled", tone: "info" },
  pending: { label: "Pending approval", tone: "attention" },
  approved: { label: "Approved", tone: "success" },
  published: { label: "Published", tone: "success" },
  completed: { label: "Completed", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "danger" },
  overdue: { label: "Overdue", tone: "danger" },
  // events
  committee_review: { label: "Committee review", tone: "info" },
  finance_review: { label: "Finance review", tone: "info" },
  facility_review: { label: "Facility review", tone: "info" },
  revision: { label: "Needs revision", tone: "attention" },
  financial_closeout: { label: "Financial closeout", tone: "info" },
  waitlisted: { label: "Waitlisted", tone: "attention" },
  registered: { label: "Registered", tone: "success" },
  // finance
  paid: { label: "Paid", tone: "success" },
  partially_paid: { label: "Partly paid", tone: "attention" },
  refunded: { label: "Refunded", tone: "neutral" },
  changes_requested: { label: "Changes requested", tone: "attention" },
  // bus manifest and live status
  expected: { label: "Expected", tone: "neutral" },
  not_riding: { label: "Not riding", tone: "neutral" },
  boarded: { label: "Boarded", tone: "success" },
  absent: { label: "Absent", tone: "danger" },
  dropped_off: { label: "Dropped off", tone: "success" },
  heading_home: { label: "Heading home", tone: "info" },
  five_minutes_away: { label: "5 minutes away", tone: "info" },
  delay: { label: "Delay", tone: "attention" },
  departed: { label: "Departed", tone: "info" },
  arrived: { label: "Arrived", tone: "success" },
  route_change: { label: "Route change", tone: "attention" },
  emergency: { label: "Emergency notice", tone: "danger" },
  // maintenance
  assigned: { label: "Assigned", tone: "info" },
  in_progress: { label: "In progress", tone: "info" },
  awaiting_parts: { label: "Awaiting parts or access", tone: "attention" },
  reopened: { label: "Reopened", tone: "attention" },
  // membership and sync
  active: { label: "Active", tone: "success" },
  invited: { label: "Invited", tone: "info" },
  pending_verification: { label: "Pending verification", tone: "attention" },
  deactivated: { label: "Deactivated", tone: "neutral" },
  queued: { label: "Waiting to sync", tone: "attention" },
  syncing: { label: "Syncing", tone: "info" },
  sync_failed: { label: "Couldn't sync", tone: "danger" },
} as const satisfies Record<string, { label: string; tone: StatusTone }>;

export type StatusKey = keyof typeof statusCatalog;
