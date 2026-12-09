import type { StatusKey } from "@/components/shared/display/status";
import type { ContactStatus, TimeOfDay, VerificationCheck } from "@/lib/api/domains/marketplace/types";

export const weekdayOptions = [
  { value: "1", label: "Mon", ariaLabel: "Monday" },
  { value: "2", label: "Tue", ariaLabel: "Tuesday" },
  { value: "3", label: "Wed", ariaLabel: "Wednesday" },
  { value: "4", label: "Thu", ariaLabel: "Thursday" },
  { value: "5", label: "Fri", ariaLabel: "Friday" },
  { value: "6", label: "Sat", ariaLabel: "Saturday" },
  { value: "7", label: "Sun", ariaLabel: "Sunday" },
];

export const timeOfDayOptions: { value: TimeOfDay; label: string }[] = [
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
];

export const checkLabel: Record<VerificationCheck, string> = { id_check: "ID checked", reference_check: "References checked", right_to_work: "Right to work checked" };

export const contactStatus: Record<ContactStatus, { status: StatusKey; label: string }> = {
  sent: { status: "sent", label: "Sent" },
  accepted: { status: "accepted", label: "Accepted" },
  declined: { status: "declined", label: "Declined" },
  withdrawn: { status: "withdrawn", label: "Withdrawn" },
  expired: { status: "expired", label: "Expired" },
};

const dayName = Object.fromEntries(weekdayOptions.map((d) => [Number(d.value), d.label]));
export const weekdaysText = (days: number[]) => (days.length === 7 ? "Every day" : days.length === 5 && days.every((d) => d <= 5) ? "Mon to Fri" : days.map((d) => dayName[d]).join(", "));
export const timesText = (t: TimeOfDay[]) => t.map((x) => timeOfDayOptions.find((o) => o.value === x)!.label).join(", ");
export const availabilityText = (a: { weekdays: number[]; timesOfDay: TimeOfDay[] }) => `${weekdaysText(a.weekdays)} · ${timesText(a.timesOfDay)}`;
/** Comma-separated multi values in the URL ("service=Cooking,Driving"). */
export const listParam = (v: string | undefined) => (v ? v.split(",").filter(Boolean) : []);
