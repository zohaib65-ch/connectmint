// Messaging domain contract (docs/screens.md MSG-01…04). Reports and blocks use the shared wall endpoints
// (reportContent, myBlocks, blockPerson, unblockPerson). `ifMatch` is the record's version as a string.
import type { Session } from "../../contract";
import type {
  Announcement,
  Channel,
  ChannelInput,
  ChannelList,
  Conversation,
  ConversationFile,
  CreateConversationInput,
  Inbox,
  InboxQuery,
  MessagePage,
  MessageQuery,
  NotificationLevel,
  RecipientResult,
  SendMessageInput,
  ThreadMessage,
} from "./types";

export interface MessagingApi {
  // GET /camps/{campId}/inbox?tab&q&cursor
  inbox(session: Session, campId: string, query: InboxQuery): Promise<Inbox>;
  // POST /camps/{campId}/conversations/{conversationId}/read { lastReadMessageId } | { unread: true }
  markConversationRead(session: Session, campId: string, conversationId: string, input: { lastReadMessageId?: string; unread?: boolean }): Promise<void>;
  // PUT /camps/{campId}/conversations/{conversationId}/preferences { pinned?, level?, mutedUntil? }
  setConversationPreferences(
    session: Session,
    campId: string,
    conversationId: string,
    input: { pinned?: boolean; level?: NotificationLevel; mutedUntil?: string | null },
  ): Promise<void>;
  // GET /camps/{campId}/conversations/{conversationId} (404 not a member, another camp)
  conversation(session: Session, campId: string, conversationId: string): Promise<Conversation>;
  // PATCH /camps/{campId}/conversations/{conversationId} { title } + If-Match (403 owner only; 412)
  renameConversation(session: Session, campId: string, conversationId: string, title: string, ifMatch: string): Promise<Conversation>;
  // GET /camps/{campId}/conversations/{conversationId}/messages?before&around&limit
  conversationMessages(session: Session, campId: string, conversationId: string, query: MessageQuery): Promise<MessagePage>;
  // POST /camps/{campId}/conversations/{conversationId}/messages + Idempotency-Key (403 cannot_post, not_member; 429 rate_limited)
  sendMessage(session: Session, campId: string, conversationId: string, input: SendMessageInput, idempotencyKey: string): Promise<ThreadMessage>;
  // PATCH /camps/{campId}/conversations/{conversationId}/messages/{messageId} { body } + If-Match (403; 412)
  editMessage(session: Session, campId: string, conversationId: string, messageId: string, body: string, ifMatch: string): Promise<ThreadMessage>;
  // DELETE /camps/{campId}/conversations/{conversationId}/messages/{messageId} (403)
  deleteMessage(session: Session, campId: string, conversationId: string, messageId: string): Promise<void>;
  // POST …/messages/{messageId}/reactions { emoji } | DELETE …/reactions/{emoji}
  toggleReaction(session: Session, campId: string, conversationId: string, messageId: string, emoji: string, on: boolean): Promise<ThreadMessage>;
  // GET /camps/{campId}/conversations/{conversationId}/search?q
  searchConversation(session: Session, campId: string, conversationId: string, q: string): Promise<{ items: ThreadMessage[] }>;
  // GET /camps/{campId}/conversations/{conversationId}/attachments
  conversationFiles(session: Session, campId: string, conversationId: string): Promise<{ items: ConversationFile[] }>;
  // POST /camps/{campId}/conversations/{conversationId}/members { userIds } (403 per person; 409 capacity_reached)
  addConversationMembers(
    session: Session,
    campId: string,
    conversationId: string,
    userIds: string[],
  ): Promise<{ added: string[]; rejected: { id: string; name: string; code: "recipient_unavailable" | "minor_restricted" }[] }>;
  // DELETE /camps/{campId}/conversations/{conversationId}/members/{userId} (403 owner only)
  removeConversationMember(session: Session, campId: string, conversationId: string, userId: string): Promise<void>;
  // POST /camps/{campId}/conversations/{conversationId}/leave (409 required_channel)
  leaveConversation(session: Session, campId: string, conversationId: string): Promise<void>;
  // GET /camps/{campId}/messaging/recipients?q
  recipients(session: Session, campId: string, q: string): Promise<RecipientResult>;
  // POST /camps/{campId}/conversations + Idempotency-Key (403 recipient_unavailable, minor_restricted; 409 capacity_reached)
  createConversation(session: Session, campId: string, input: CreateConversationInput, idempotencyKey: string): Promise<{ conversationId: string }>;
  // GET /camps/{campId}/channels
  channels(session: Session, campId: string): Promise<ChannelList>;
  // GET /camps/{campId}/announcements?limit
  announcements(session: Session, campId: string, limit: number): Promise<{ items: Announcement[] }>;
  // POST /camps/{campId}/channels (403 forbidden, out_of_scope; 409 duplicate)
  createChannel(session: Session, campId: string, input: ChannelInput): Promise<Channel>;
  // PATCH /camps/{campId}/channels/{channelId} + If-Match ({ archived: true } archives)
  updateChannel(session: Session, campId: string, channelId: string, input: Partial<ChannelInput> & { archived?: boolean }, ifMatch: string): Promise<Channel>;
  // POST | DELETE /camps/{campId}/channels/{channelId}/membership (409 required_channel)
  setChannelMembership(session: Session, campId: string, channelId: string, joined: boolean): Promise<void>;
}
