// Display labels for event statuses, stages and parties. Feature code passes status keys; StatusBadge picks colours.
import type { StatusKey } from "@/components/shared/display/status";
import type { EventStatus, RegistrationStatus, StageKey, StageState } from "@/lib/api/domains/events/types";

export const eventStatusBadge: Record<EventStatus, { status: StatusKey; label: string }> = {
  draft: { status: "draft", label: "Draft" },
  committee_review: { status: "committee_review", label: "Committee review" },
  parallel_review: { status: "finance_review", label: "Finance and facility review" },
  in_revision: { status: "revision", label: "In revision" },
  approved: { status: "approved", label: "Approved" },
  published: { status: "published", label: "Published" },
  completed: { status: "completed", label: "Completed" },
  financial_closeout: { status: "financial_closeout", label: "Financial closeout" },
  archived: { status: "archived", label: "Archived" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};

export const statusWords: Record<EventStatus, string> = {
  draft: "a draft",
  committee_review: "in committee review",
  parallel_review: "in finance and facility review",
  in_revision: "in revision",
  approved: "approved",
  published: "published",
  completed: "completed",
  financial_closeout: "in financial closeout",
  archived: "archived",
  cancelled: "cancelled",
};

export const registrationBadge: Record<RegistrationStatus, { status: StatusKey; label: string }> = {
  confirmed: { status: "registered", label: "Registered" },
  waitlisted: { status: "waitlisted", label: "Waitlisted" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};

export const stageName: Record<StageKey, string> = { committee: "Committee", finance: "Finance", facility: "Facility" };

export const stageStateLabel: Record<StageState, { status: StatusKey; label: string }> = {
  not_started: { status: "draft", label: "Not started" },
  in_review: { status: "pending", label: "In review" },
  approved: { status: "approved", label: "Approved" },
  returned: { status: "revision", label: "Returned" },
  skipped: { status: "closed", label: "Not needed" },
};

export const audienceLabel = { camp: "Everyone in the camp", residents: "Residents only", committee: "Hosting committee members" } as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function partyText(p: { adults: number; children: number }) {
  const parts = [plural(p.adults, "adult", "adults")];
  if (p.children) parts.push(plural(p.children, "child", "children"));
  return parts.join(", ");
}

export const peopleText = (n: number) => plural(n, "person", "people");

export function placesText(capacity?: number, left?: number) {
  if (capacity === undefined || left === undefined) return null;
  return left === 0 ? `Full (${capacity} places)` : `${left} of ${capacity} places left`;
}
