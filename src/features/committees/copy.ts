// Labels and the curated committee icon set. Plain data so client and server code share it.
import {
  BabyIcon,
  BookOpenIcon,
  HandHeartIcon,
  HeartIcon,
  LeafIcon,
  MusicIcon,
  PaletteIcon,
  PartyPopperIcon,
  SparklesIcon,
  SproutIcon,
  TrophyIcon,
  UsersIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import type { CommitteeType, MeetingSchedule, MemberRole, Priority, ProjectStatus, Recurrence } from "@/lib/api/domains/committees/types";

export const typeLabels: Record<CommitteeType, string> = {
  social: "Social",
  childrens: "Children's",
  youth: "Youth",
  welcome: "Welcome Wagon",
  sports: "Sports",
  cultural: "Cultural",
  facilities: "Facilities",
  other: "Other",
};

export const roleLabels: Record<MemberRole, string> = {
  chair: "Chair",
  co_chair: "Co-chair",
  secretary: "Secretary",
  treasurer: "Treasurer",
  member: "Member",
  invited: "Invited",
};

export const committeeIcons: { key: string; label: string; icon: LucideIcon }[] = [
  { key: "users", label: "People", icon: UsersIcon },
  { key: "party-popper", label: "Party", icon: PartyPopperIcon },
  { key: "baby", label: "Children", icon: BabyIcon },
  { key: "sparkles", label: "Sparkles", icon: SparklesIcon },
  { key: "hand-heart", label: "Welcome", icon: HandHeartIcon },
  { key: "trophy", label: "Sports", icon: TrophyIcon },
  { key: "palette", label: "Culture", icon: PaletteIcon },
  { key: "music", label: "Music", icon: MusicIcon },
  { key: "wrench", label: "Facilities", icon: WrenchIcon },
  { key: "leaf", label: "Environment", icon: LeafIcon },
  { key: "sprout", label: "Garden", icon: SproutIcon },
  { key: "book-open", label: "Learning", icon: BookOpenIcon },
  { key: "heart", label: "Care", icon: HeartIcon },
];

export const iconFor = (key: string): LucideIcon => committeeIcons.find((i) => i.key === key)?.icon ?? UsersIcon;

export const recurrenceLabels: Record<Recurrence | "none", string> = {
  none: "No regular meeting",
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly_weekday: "Monthly, by weekday",
  monthly_date: "Monthly, by date",
};

export const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** "Every 2nd Tuesday, 19:30, Community hall" style wording. */
export function scheduleInWords(s: MeetingSchedule): string {
  const day = weekdays[s.weekday ?? 0];
  const when =
    s.recurrence === "weekly"
      ? `Every ${day}`
      : s.recurrence === "biweekly"
        ? `Every 2nd ${day}`
        : s.recurrence === "monthly_weekday"
          ? `First ${day} of the month`
          : `The ${ordinal(s.dayOfMonth ?? 1)} of each month`;
  return [when, s.startTime, s.place].filter(Boolean).join(", ");
}

export const priorityLabels: Record<Priority, string> = { low: "Low", medium: "Medium", high: "High" };

export const projectStatusLabels: Record<ProjectStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  blocked: "Blocked",
  completed: "Completed",
  archived: "Archived",
};

export const auditActionLabels: Record<string, string> = {
  joined: "added a member",
  left: "left the committee",
  requested: "asked to join",
  approved: "approved a membership request",
  declined: "declined a membership request",
  invited: "sent an invitation",
  invitation_cancelled: "cancelled an invitation",
  invitation_declined: "declined an invitation",
  role_changed: "changed a role",
  removed: "removed a member",
  status_changed: "changed the committee status",
  created: "created the project",
  edited: "edited the project",
  moved: "moved the project",
  reopened: "reopened the project",
  completed: "completed the project",
  archived: "archived the project",
  restored: "restored the project",
  task_added: "added a task",
  task_completed: "completed a task",
  task_deleted: "deleted a task",
};

/** Messages shared by many actions. */
export const OFFLINE_CHANGE = "Connect to make changes.";
