// Messaging domain types (docs/screens.md § Messaging, docs/api-contract.md § Messaging).

export type PersonRef = { id: string; name: string; avatarUrl?: string };

export type ConversationKind = "direct" | "group" | "channel" | "resident_group";
export type NotificationLevel = "all" | "mentions" | "muted";
export type InboxTab = "all" | "direct" | "groups" | "channels";

export type InboxRow = {
  id: string;
  kind: ConversationKind;
  title: string;
  /** Up to three members other than the viewer, for the avatar stack. */
  members: PersonRef[];
  avatarUrl?: string;
  /** Resident groups open GRP-03 instead of MSG-02. */
  groupId?: string;
  preview: string;
  lastAt: string;
  unread: number;
  mentioned: boolean;
  level: NotificationLevel;
  mutedUntil?: string;
  pinned: boolean;
};

export type Inbox = { items: InboxRow[]; nextCursor?: string; unreadByTab: Record<InboxTab, number> };
export type InboxQuery = { tab?: InboxTab; q?: string; cursor?: string };

export type MessageAttachment = {
  id: string;
  name: string;
  url: string;
  kind: "image" | "video" | "audio" | "file";
  size: number;
  durationSeconds?: number;
  alt?: string;
};

export type Reaction = { emoji: string; count: number; mine: boolean };

export type ThreadMessage = {
  id: string;
  author: PersonRef;
  body: string;
  sentAt: string;
  editedAt?: string;
  deleted?: boolean;
  removedByModerator?: boolean;
  replyTo?: { id: string; authorName: string; excerpt: string };
  reactions: Reaction[];
  attachments: MessageAttachment[];
  mentions: string[];
  announcement?: "normal" | "urgent";
  /** Sender is someone the viewer blocked: the UI collapses it behind "Show". */
  fromBlocked?: boolean;
  /** Group chat only: a poll, a shared group event or a sticker. */
  pollId?: string;
  eventId?: string;
  sticker?: { id: string; url: string; label: string };
  version: number;
};

export type PostBlockReason = "blocked_by_me" | "blocked_me" | "restricted" | "read_only" | "removed" | "archived";

export type ConversationMember = PersonRef & { role: "owner" | "member"; houseNumber?: string };

export type Conversation = {
  id: string;
  kind: Exclude<ConversationKind, "resident_group">;
  title: string;
  /** Channels: audience caption. Direct: the other person's house when their privacy allows. */
  caption?: string;
  members: ConversationMember[];
  myRole: "owner" | "member";
  level: NotificationLevel;
  mutedUntil?: string;
  pinned: boolean;
  required: boolean;
  channelId?: string;
  canPost: boolean;
  postBlock?: PostBlockReason;
  /** The person the viewer blocked, for "Unblock". */
  blockedPerson?: PersonRef;
  postersLabel?: string;
  canAnnounce: boolean;
  canUrgent: boolean;
  pinnedAnnouncement?: ThreadMessage;
  lastReadId?: string;
  version: number;
};

export type SeenState = { messageId: string; count: number; names: string[] } | null;

export type MessagePage = { items: ThreadMessage[]; hasBefore: boolean; seen: SeenState };
export type MessageQuery = { before?: string; around?: string; limit?: number };

export type SendMessageInput = {
  body: string;
  replyToId?: string;
  attachments?: { uploadId: string; name: string; contentType: string; size: number; durationSeconds?: number }[];
  mentions?: string[];
  announcement?: "normal" | "urgent";
  /** Group chat: a sticker from the camp's packs. */
  stickerId?: string;
};

export type Recipient = {
  id: string;
  name: string;
  houseNumber?: string;
  label?: string;
  available: boolean;
  reason?: string;
  existingConversationId?: string;
};

export type RecipientResult = { items: Recipient[]; householdOnly: boolean };

export type CreateConversationInput = {
  recipientIds: string[];
  title?: string;
  firstMessage: SendMessageInput;
};

export type ChannelAudienceKind = "all" | "residents" | "committee" | "households" | "role";

export type Channel = {
  id: string;
  conversationId: string;
  name: string;
  description?: string;
  audience: { kind: ChannelAudienceKind; committeeId?: string; householdIds?: string[]; role?: string; label: string };
  posting: "managers" | "all";
  postingLabel: string;
  required: boolean;
  joined: boolean;
  unread: number;
  archived: boolean;
  version: number;
};

export type ChannelList = { mine: Channel[]; more: Channel[]; canManage: boolean; scopeLabel?: string };

export type ChannelInput = {
  name: string;
  description?: string;
  audience: { kind: ChannelAudienceKind; committeeId?: string; householdIds?: string[]; role?: string };
  posting: "managers" | "all";
  required: boolean;
};

export type Announcement = {
  messageId: string;
  conversationId: string;
  channelName: string;
  body: string;
  sentAt: string;
  urgent: boolean;
  author: PersonRef;
};

export type ConversationFile = { messageId: string; attachment: MessageAttachment; sentAt: string; author: PersonRef };
