import type { CalendarItemKind } from "@/components/shared/data/CalendarGrid";
import type { SchoolCalendarKind } from "@/lib/api/domains/school/types";

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const weekdayOptions = WEEKDAY_SHORT.map((label, i) => ({ value: String(i + 1), label }));
export const gradeOptions = ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"].map((g) => ({ value: g, label: g }));

/** School calendar kinds onto the shared calendar stripes, with the text label residents see. */
export const calendarKind: Record<SchoolCalendarKind, { kind: CalendarItemKind; label: string }> = {
  term: { kind: "school", label: "Term dates" },
  holiday: { kind: "holiday", label: "Holiday" },
  school_event: { kind: "event", label: "School event" },
};

/** "Mon and Wed", "Tue, Thu and Fri". */
export function weekdaysText(days: number[]) {
  const names = [...days].sort().map((d) => WEEKDAY_SHORT[d - 1]!);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
}

/** "Grades 3 to 6" when contiguous, else a list. */
export function gradesText(grades: string[]) {
  const nums = grades.map((g) => Number(g.replace(/\D/g, ""))).sort((a, b) => a - b);
  if (nums.length === 1) return grades[0]!;
  const contiguous = nums.every((n, i) => i === 0 || n === nums[i - 1]! + 1);
  return contiguous ? `Grades ${nums[0]} to ${nums.at(-1)}` : `Grades ${nums.join(", ")}`;
}

export const fileKind = (contentType: string) => (contentType === "application/pdf" ? "PDF" : contentType.startsWith("image/") ? "Image" : "File");
