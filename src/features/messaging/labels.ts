// Messaging copy and status maps (docs/screens.md § Messaging). One place for every label the screens repeat.
import type { ChannelAudienceKind, InboxTab, NotificationLevel, PostBlockReason } from "@/lib/api/domains/messaging/types";

export const inboxTabs: { value: InboxTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "direct", label: "Direct" },
  { value: "groups", label: "Groups" },
  { value: "channels", label: "Channels" },
];

export const levelLabels: Record<NotificationLevel, string> = { all: "All messages", mentions: "Mentions only", muted: "Muted" };

export const muteDurations: { value: string; label: string; minutes?: number }[] = [
  { value: "8h", label: "For 8 hours", minutes: 8 * 60 },
  { value: "1w", label: "For 1 week", minutes: 7 * 24 * 60 },
  { value: "forever", label: "Until I turn it back on" },
];

export function blockNotice(reason: PostBlockReason, ctx: { name?: string; posters?: string }): string {
  switch (reason) {
    case "blocked_by_me":
      return `You blocked ${ctx.name ?? "this person"}. Unblock to send messages.`;
    case "blocked_me":
    case "restricted":
      return "You can't send messages in this conversation.";
    case "read_only":
      return `Only ${ctx.posters ?? "channel managers"} can post in this channel.`;
    case "archived":
      return "This channel is archived. You can read it, but no one can post.";
    case "removed":
      return "You're no longer a member of this conversation.";
  }
}

export const audienceOptions: { value: ChannelAudienceKind; label: string; description: string }[] = [
  { value: "all", label: "All members", description: "Everyone in the camp, including staff." },
  { value: "residents", label: "Residents", description: "Verified residents only." },
  { value: "committee", label: "A committee's members", description: "Members of one committee." },
  { value: "households", label: "Selected households", description: "Pick the households." },
  { value: "role", label: "A role", description: "Everyone with one role, such as bus volunteers." },
];

export const postingOptions = [
  { value: "managers", label: "Channel managers only", description: "Announcement style: members read and react." },
  { value: "all", label: "All members", description: "Anyone in the audience can post." },
] as const;

export const roleOptions = [
  { value: "bus_volunteer", label: "Bus volunteers" },
  { value: "guardian", label: "Guardians" },
  { value: "household_staff", label: "Household staff" },
  { value: "committee_chair", label: "Committee chairs" },
];

export const MESSAGE_MAX = 4000;
export const ATTACH_ACCEPT = "image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt";

export const formatBytes = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);
