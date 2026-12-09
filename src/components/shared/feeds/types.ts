import type { StatusKey } from "../display/status";

export type FeedPerson = { id: string; name: string; avatarUrl?: string };

export type FeedReaction = { emoji: string; count: number; mine: boolean };

export type PendingState = "queued" | "syncing" | "failed";

export type FeedAttachment = {
  id: string;
  name: string;
  url: string;
  kind: "image" | "video" | "audio" | "file";
  sizeLabel?: string;
  durationSeconds?: number;
  alt?: string;
};

export type ChatMessage = {
  id: string;
  author: FeedPerson;
  body: string;
  /** ISO 8601 instant. */
  sentAt: string;
  editedAt?: string;
  deleted?: boolean;
  replyTo?: { id: string; authorName: string; excerpt: string };
  reactions: FeedReaction[];
  attachments: FeedAttachment[];
  pending?: PendingState;
  /** Removed by a group moderator: shown as "Removed by a moderator". */
  removedByModerator?: boolean;
  /** Official announcement (channels, group announcements). */
  announcement?: "normal" | "urgent";
  /** From someone the viewer blocked: collapsed behind "Show". */
  fromBlocked?: boolean;
  sticker?: { url: string; label: string };
  /** Failure reason for a pending message that couldn't send. */
  error?: string;
};

/** Extra entries for a message's action menu (pin, report, copy, block…). */
export type ChatMenuAction = { label: string; onSelect: () => void; destructive?: boolean; disabled?: boolean };

export type MediaItem = {
  id: string;
  kind: "image" | "video";
  src: string;
  /** Required for images; describes the picture for screen readers. */
  alt: string;
  downloadUrl?: string;
};

export type PollOption = { id: string; label: string; votes: number };

export type Poll = {
  id: string;
  question: string;
  options: PollOption[];
  multiple: boolean;
  anonymous: boolean;
  allowChange: boolean;
  closesAt?: string;
  closed: boolean;
  myVotes: string[];
  totalVoters: number;
  /** Multiple choice only: the most options a voter may pick. */
  maxChoices?: number;
};

export type FeedEvent = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  capacity?: number;
  going: number;
  status: StatusKey;
  official?: boolean;
  rsvp?: "going" | "waitlisted" | null;
};

export type PostVariant = "default" | "official" | "urgent";

export type FeedPost = {
  id: string;
  author: FeedPerson;
  houseNumber?: string | number;
  createdAt: string;
  body: string;
  media?: MediaItem[];
  variant: PostVariant;
  reactions: FeedReaction[];
  commentCount: number;
  /** True when the current user wrote the post (shows Edit and Delete). */
  mine?: boolean;
  poll?: Poll;
};

/** Matches POST /camps/{campId}/reports `category` (docs/api-contract.md § Social wall). */
export type ReportCategory = "spam" | "harassment" | "inappropriate" | "misinformation" | "safety" | "other";

export type ReportValues = { category: ReportCategory; details: string };
