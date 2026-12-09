// Resident-groups copy and option lists (docs/screens.md § Resident groups).
import type { Audience, GroupReport, GroupRole, GroupVisibility, PostingSettings, Reminder, RsvpStatus } from "@/lib/api/domains/groups/types";

export const visibilityOptions: { value: GroupVisibility; title: string; description: string }[] = [
  { value: "public", title: "Public", description: "Anyone in the camp can find it, read recent messages and join." },
  { value: "private", title: "Private", description: "Anyone can find it. People ask to join and an admin approves them." },
  { value: "invite_only", title: "Invite only", description: "Hidden from Discover. People join with a link or an invite." },
];

export const visibilityLabels: Record<GroupVisibility, string> = { public: "Public", private: "Private", invite_only: "Invite only" };

export const roleLabels: Record<GroupRole, string> = { admin: "Admin", moderator: "Moderator", member: "Member" };

export const audienceLabels: Record<Audience, string> = { all: "All members", staff: "Admins and moderators" };

export const slowModeOptions: { value: string; label: string }[] = [
  { value: "0", label: "Off" },
  { value: "10", label: "10 seconds" },
  { value: "30", label: "30 seconds" },
  { value: "60", label: "1 minute" },
  { value: "300", label: "5 minutes" },
];

export const postingFields: { key: keyof Omit<PostingSettings, "slowMode">; label: string }[] = [
  { key: "messages", label: "Who can send messages" },
  { key: "polls", label: "Who can create polls" },
  { key: "events", label: "Who can create events and sign-up sheets" },
];

export const rsvpLabels: Record<RsvpStatus, string> = { going: "Going", maybe: "Maybe", not_going: "Can't go" };

export const reminderOptions: { value: Reminder; label: string }[] = [
  { value: "none", label: "No reminder" },
  { value: "due", label: "At the due time" },
  { value: "hour", label: "1 hour before" },
  { value: "day", label: "1 day before" },
];

export const reportCategoryLabels: Record<GroupReport["category"], string> = {
  spam: "Spam",
  harassment: "Harassment or bullying",
  inappropriate: "Inappropriate content",
  misinformation: "False information",
  other: "Something else",
};

export const GROUP_LIMITS_NOTE = "Groups are for socialising and coordinating. They can't hold money, make camp policy or post camp-wide notices.";

export const AI_CONSENT_COPY =
  "When you agree, the group's AI can read messages you send from now on to write summaries and suggestions for members who also agreed. It never reads messages sent before you agreed, and you can stop at any time.";
