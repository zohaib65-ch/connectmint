// Resident groups domain types (docs/screens.md § Resident groups, docs/api-contract.md § Resident groups).
import type { MessageAttachment, NotificationLevel, PersonRef, SeenState, SendMessageInput, ThreadMessage } from "../messaging/types";

export type { PersonRef, ThreadMessage };

export type GroupVisibility = "public" | "private" | "invite_only";
export type GroupRole = "admin" | "moderator" | "member";
export type JoinState = "member" | "none" | "requested" | "banned";
export type Audience = "all" | "staff";

export type GroupCategory = { id: string; label: string };

export type GroupSummary = {
  id: string;
  name: string;
  description: string;
  avatarUrl?: string;
  category: GroupCategory;
  visibility: GroupVisibility;
  memberCount: number;
  myRole?: GroupRole;
  joinState: JoinState;
  unread: number;
  muted: boolean;
  archived: boolean;
  /** Members only: the latest message, for the list preview. */
  lastMessage?: { preview: string; at: string };
};

export type GroupListQuery = { tab: "mine" | "discover"; q?: string; category?: string };
/** A direct invitation to the viewer (shown on the groups home until accepted or declined). */
export type GroupInvitation = { code: string; group: GroupSummary; invitedBy: PersonRef; invitedAt: string };

export type GroupList = {
  items: GroupSummary[];
  total: number;
  invitations: GroupInvitation[];
  canCreate: boolean;
  createBlockedReason?: string;
};

export type PostingSettings = { messages: Audience; polls: Audience; events: Audience; slowMode: 0 | 10 | 30 | 60 | 300 };

export type GroupAiState = {
  /** The camp's plan includes the Premium `ai` feature. */
  available: boolean;
  enabled: boolean;
  myConsent: boolean;
  consentCount: number;
  memberCount: number;
};

export type GroupDetail = GroupSummary & {
  posting: PostingSettings;
  level: NotificationLevel;
  mutedUntil?: string;
  canPost: boolean;
  postBlock?: "staff_only" | "slow_mode" | "archived";
  slowWaitSeconds?: number;
  canCreatePoll: boolean;
  canCreateEvent: boolean;
  canModerate: boolean;
  isAdmin: boolean;
  canSeeInvite: boolean;
  inviteUrl?: string;
  qrImageUrl?: string;
  ai: GroupAiState;
  version: number;
};

export type GroupPoll = {
  id: string;
  question: string;
  options: { id: string; label: string; votes: number; voters?: PersonRef[] }[];
  multiple: boolean;
  anonymous: boolean;
  allowChange: boolean;
  closesAt?: string;
  closed: boolean;
  myVotes: string[];
  totalVoters: number;
  createdBy: string;
  canClose: boolean;
};

export type RsvpStatus = "going" | "maybe" | "not_going";

export type GroupEvent = {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime?: string;
  location?: string;
  description?: string;
  capacity?: number;
  allowGuests: boolean;
  rsvpBy?: string;
  rsvpClosed: boolean;
  going: number;
  maybe: number;
  myRsvp?: { status: RsvpStatus; guests: number };
  cancelled: boolean;
  past: boolean;
  canEdit: boolean;
  version: number;
};

export type GroupMessagePage = {
  items: ThreadMessage[];
  hasBefore: boolean;
  seen: SeenState;
  pins: string[];
  polls: Record<string, GroupPoll>;
  events: Record<string, GroupEvent>;
};

export type GroupPreview = { group: GroupSummary; messages: ThreadMessage[] };

export type GroupMember = { person: PersonRef; role: GroupRole; joinedAt: string };

export type PollInput = {
  question: string;
  options: string[];
  multiple: boolean;
  anonymous: boolean;
  allowChange: boolean;
  closesAt?: string;
};

export type GroupEventInput = {
  title: string;
  date: string;
  startTime: string;
  endTime?: string;
  location?: string;
  description?: string;
  capacity?: number;
  allowGuests: boolean;
  rsvpBy?: string;
};

export type SignupSheet = {
  id: string;
  title: string;
  description?: string;
  slots: { id: string; label: string; date?: string; time?: string; capacity: number; taken: number; names: string[]; mine: boolean }[];
};

export type SignupInput = {
  title: string;
  description?: string;
  slots: { label: string; date?: string; time?: string; capacity: number }[];
};

export type Reminder = "none" | "due" | "hour" | "day";

export type GroupTodo = {
  id: string;
  title: string;
  assignee?: PersonRef;
  dueDate?: string;
  dueTime?: string;
  reminder: Reminder;
  done: boolean;
  overdue: boolean;
  canEdit: boolean;
  version: number;
};

export type TodoInput = { title: string; assigneeId?: string; dueDate?: string; dueTime?: string; reminder: Reminder };

export type SharedList = {
  id: string;
  name: string;
  kind: "checklist" | "shopping";
  items: { id: string; text: string; quantity?: string; checked: boolean; checkedBy?: string; canRemove: boolean }[];
  canDelete: boolean;
};

export type GroupMedia = {
  id: string;
  messageId: string;
  kind: "image" | "video" | "file" | "link";
  name: string;
  url: string;
  size?: number;
  durationSeconds?: number;
  sentAt: string;
  author: PersonRef;
  downloadable: boolean;
  title?: string;
  domain?: string;
  canRemove: boolean;
};

export type JoinRequest = { id: string; person: PersonRef; message?: string; requestedAt: string };

export type InviteLink = {
  code: string;
  url: string;
  qrImageUrl: string;
  enabled: boolean;
  expiresAt?: string;
  uses: number;
  invites: { id: string; person: PersonRef; invitedAt: string }[];
};

export type GroupReport = {
  id: string;
  category: "spam" | "harassment" | "inappropriate" | "misinformation" | "other";
  message: { id: string; body: string; author: PersonRef };
  context: { author: PersonRef; body: string }[];
  reportedAt: string;
  status: "open" | "closed";
  outcome?: string;
};

export type ReportAction = "remove_message" | "warn" | "remove_member" | "dismiss" | "escalate";

export type ScheduledMessage = { id: string; body: string; sendAt: string; announcement: boolean };

export type Sticker = { id: string; label: string; url: string };
export type StickerPack = { id: string; name: string; stickers: Sticker[] };

export type InvitePreview = {
  group: GroupSummary;
  invitedBy?: PersonRef;
  alreadyMember: boolean;
  canJoin: boolean;
  blockedReason?: string;
};

export type CreateGroupInput = {
  name: string;
  description?: string;
  avatarUploadId?: string;
  categoryId: string;
  visibility: GroupVisibility;
  inviteLink: boolean;
  inviteeIds: string[];
};

export type CreateGroupResult = {
  group: GroupSummary;
  inviteUrl?: string;
  qrImageUrl?: string;
  invited: PersonRef[];
  notInvited: PersonRef[];
};

export type UpdateGroupInput = Partial<Pick<CreateGroupInput, "name" | "description" | "avatarUploadId" | "categoryId" | "visibility">> & {
  posting?: PostingSettings;
};

export type GroupSendInput = SendMessageInput;

export type AiSuggestionKind = "poll" | "event" | "todos";
export type AiSuggestion =
  | { kind: "poll"; poll: PollInput; note: string }
  | { kind: "event"; event: GroupEventInput; note: string }
  | { kind: "todos"; todos: TodoInput[]; note: string };

export type AiSummary = { text: string[]; used: number; leftOut: number };

export type { MessageAttachment };
