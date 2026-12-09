// Social wall shapes (docs/api-contract.md § Social wall). Reports, blocks and moderation are shared with groups,
// feedback and the directory (decision WALL-10).

export type PersonRef = { id: string; name: string; avatarUrl?: string; houseNumber?: string };

export const WALL_REACTIONS = ["thumbs_up", "heart", "laugh", "wow", "sad", "thanks"] as const;
export type WallReaction = (typeof WALL_REACTIONS)[number];
export type ReactionCount = { reaction: WallReaction; count: number; mine: boolean };

export type WallAttachment = {
  id: string;
  type: "image" | "video" | "file";
  url: string;
  name: string;
  size: number;
  width?: number;
  height?: number;
};

export type WallPoll = {
  question: string;
  /** `votes` only after the caller voted or the poll closed (WALL-11). */
  options: { id: string; label: string; votes?: number }[];
  multiple: boolean;
  anonymous: boolean;
  closesAt?: string;
  closed: boolean;
  myVote: string[];
  totalVotes?: number;
};

export type WallPostKind = "post" | "question" | "poll" | "announcement";

export type WallPost = {
  id: string;
  kind: WallPostKind;
  author: PersonRef;
  body: string;
  mentions: PersonRef[];
  attachments: WallAttachment[];
  poll?: WallPoll;
  eventId?: string;
  pinned: boolean;
  edited: boolean;
  answerCommentId?: string;
  reactions: ReactionCount[];
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
  viewer: { canEdit: boolean; canDelete: boolean; canModerate: boolean; canMessageAuthor: boolean };
};

export type WallFeedQuery = { q?: string; kind?: WallPostKind | "mine"; cursor?: string; limit?: number };
export type WallFeed = { pinned: WallPost[]; items: WallPost[]; nextCursor: string | null };

export type PollInput = { question: string; options: string[]; multiple: boolean; anonymous: boolean; closesAt?: string };

export type CreatePostInput = {
  kind: WallPostKind;
  body?: string;
  mentions?: string[];
  attachmentUploadIds?: string[];
  poll?: PollInput;
  eventId?: string;
};

export type UpdatePostInput = { body?: string; mentions?: string[]; attachmentUploadIds?: string[] };

export type WallComment = {
  id: string;
  parentId?: string;
  author: PersonRef;
  body: string;
  mentions: PersonRef[];
  attachment?: WallAttachment;
  reactions: ReactionCount[];
  edited: boolean;
  deleted: boolean;
  replyCount: number;
  /** Up to 3 inline replies on top-level comments. */
  replies?: WallComment[];
  createdAt: string;
  version: number;
  viewer: { canEdit: boolean; canDelete: boolean; canModerate: boolean; canMessageAuthor: boolean };
};

export type PageQuery = { cursor?: string; limit?: number };
export type CommentPage = { items: WallComment[]; nextCursor: string | null; total: number };
export type ReplyPage = { items: WallComment[]; nextCursor: string | null };

export type CreateCommentInput = { body?: string; parentId?: string; mentions?: string[]; attachmentUploadId?: string };

/** GET /camps/{campId}/events/{eventId}, the subset a shared event card needs. */
export type SharedEvent = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  capacity?: number;
  going: number;
  status: "published";
  official: boolean;
};

// ---- Reports, blocks and moderation (shared) ----

export type ReportTargetType = "wall_post" | "wall_comment" | "message" | "group_message" | "feedback_idea" | "feedback_comment" | "profile" | "marketplace_listing";
export type ReportCategory = "spam" | "harassment" | "inappropriate" | "misinformation" | "safety" | "other";
export type ReportInput = { targetType: ReportTargetType; targetId: string; category: ReportCategory; details?: string };

export type BlockedPerson = { person: PersonRef; blockedAt: string };

/** `directory_profile` is a mock addition requested from the backend (profile reports from DIR-04). */
export type ModerationSource = "wall" | "groups" | "feedback" | "directory_profile";
export type ModerationStatus = "open" | "kept" | "removed" | "escalated";

export type ModerationItem = {
  id: string;
  source: ModerationSource;
  targetType: ReportTargetType;
  targetId: string;
  excerpt: string;
  author: PersonRef;
  reportCount: number;
  categories: ReportCategory[];
  safety: boolean;
  firstReportedAt: string;
  status: ModerationStatus;
  /** What the content looks like now: still live or already removed. */
  contentState: "live" | "removed" | "deleted";
  /** WAL-02 post id for wall items (view in place). */
  postId?: string;
};

export type AuditEntry = {
  id: string;
  actor: PersonRef;
  action: "reported" | "kept" | "removed" | "escalated" | "reopened";
  reason?: string;
  at: string;
};

export type ModerationDetail = ModerationItem & {
  content: { body: string; attachments: WallAttachment[] };
  reports: { reporter: PersonRef; category: ReportCategory; details?: string; createdAt: string }[];
  history: AuditEntry[];
  version: number;
  viewer: { canEscalate: boolean; canReopen: boolean };
};

export type ModerationSort = "-reportCount" | "firstReportedAt" | "-firstReportedAt";

export type ModerationQuery = {
  status?: "open" | "resolved";
  source?: ModerationSource;
  category?: ReportCategory;
  safety?: boolean;
  sort?: ModerationSort;
  page?: number;
  limit?: number;
};

export type ModerationPage = {
  items: ModerationItem[];
  page: number;
  total: number;
  counts: { open: number; resolved: number };
};

export type ModerationDecisionInput = { action: "keep" | "remove" | "escalate"; reason: string; notifyAuthor?: boolean };
export type ModerationDecisionResult = { item: ModerationItem; history: AuditEntry[] };
