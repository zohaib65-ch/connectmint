// Resident groups contract (docs/screens.md GRP-01…07). Group roles grant nothing outside the group: there are no
// money, policy, notice or facility endpoints here (business rule 14). `ifMatch` is the record's version.
import type { Session } from "../../contract";
import type { NotificationLevel, ThreadMessage } from "../messaging/types";
import type {
  AiSuggestion,
  AiSuggestionKind,
  AiSummary,
  CreateGroupInput,
  CreateGroupResult,
  GroupCategory,
  GroupDetail,
  GroupEvent,
  GroupEventInput,
  GroupList,
  GroupListQuery,
  GroupMedia,
  GroupMember,
  GroupMessagePage,
  GroupPoll,
  GroupPreview,
  GroupReport,
  GroupRole,
  GroupSendInput,
  GroupTodo,
  InviteLink,
  InvitePreview,
  JoinRequest,
  PollInput,
  ReportAction,
  RsvpStatus,
  ScheduledMessage,
  SharedList,
  SignupInput,
  SignupSheet,
  StickerPack,
  TodoInput,
  UpdateGroupInput,
} from "./types";

export interface GroupsApi {
  // GET /camps/{campId}/groups?tab&q&category
  groups(session: Session, campId: string, query: GroupListQuery): Promise<GroupList>;
  // GET /camps/{campId}/groups/categories
  groupCategories(session: Session, campId: string): Promise<{ items: GroupCategory[] }>;
  // POST /camps/{campId}/groups + Idempotency-Key (403 not_verified; 429 rate_limited)
  createGroup(session: Session, campId: string, input: CreateGroupInput, idempotencyKey: string): Promise<CreateGroupResult>;
  // GET /camps/{campId}/groups/{groupId} (403 not_member for private content; 404 invite-only, other camp)
  group(session: Session, campId: string, groupId: string): Promise<GroupDetail>;
  // PATCH /camps/{campId}/groups/{groupId} + If-Match (403; 412)
  updateGroup(session: Session, campId: string, groupId: string, input: UpdateGroupInput, ifMatch: string): Promise<GroupDetail>;
  // GET /camps/{campId}/groups/{groupId}/preview (public groups only)
  groupPreview(session: Session, campId: string, groupId: string): Promise<GroupPreview>;
  // POST /camps/{campId}/groups/{groupId}/join { message? } (409 conflict archived) | DELETE …/join-requests/mine
  joinGroup(session: Session, campId: string, groupId: string, message?: string): Promise<{ state: "member" | "requested" }>;
  cancelJoinRequest(session: Session, campId: string, groupId: string): Promise<void>;
  // POST /camps/{campId}/groups/{groupId}/leave (409 last_admin)
  leaveGroup(session: Session, campId: string, groupId: string): Promise<void>;

  // Chat
  groupMessages(session: Session, campId: string, groupId: string, query: { before?: string; around?: string }): Promise<GroupMessagePage>;
  sendGroupMessage(session: Session, campId: string, groupId: string, input: GroupSendInput, idempotencyKey: string): Promise<ThreadMessage>;
  editGroupMessage(session: Session, campId: string, groupId: string, messageId: string, body: string, ifMatch: string): Promise<ThreadMessage>;
  // DELETE own message, or moderator removal ("Removed by a moderator")
  deleteGroupMessage(session: Session, campId: string, groupId: string, messageId: string): Promise<{ removedByModerator: boolean }>;
  toggleGroupReaction(session: Session, campId: string, groupId: string, messageId: string, emoji: string, on: boolean): Promise<ThreadMessage>;
  searchGroup(session: Session, campId: string, groupId: string, q: string): Promise<{ items: ThreadMessage[] }>;
  markGroupRead(session: Session, campId: string, groupId: string): Promise<void>;
  // POST | DELETE /camps/{campId}/groups/{groupId}/pins (409 capacity_reached at 10)
  setPin(session: Session, campId: string, groupId: string, messageId: string, pinned: boolean): Promise<{ pins: string[] }>;
  groupMembers(session: Session, campId: string, groupId: string, query: { q?: string; role?: GroupRole }): Promise<{ items: GroupMember[] }>;
  setGroupNotifications(session: Session, campId: string, groupId: string, level: NotificationLevel, mutedUntil?: string): Promise<void>;
  scheduledMessages(session: Session, campId: string, groupId: string): Promise<{ items: ScheduledMessage[] }>;
  scheduleMessage(session: Session, campId: string, groupId: string, input: { body: string; sendAt: string; announcement: boolean }): Promise<ScheduledMessage>;
  updateScheduledMessage(session: Session, campId: string, groupId: string, id: string, input: { body: string; sendAt: string }): Promise<ScheduledMessage>;
  cancelScheduledMessage(session: Session, campId: string, groupId: string, id: string): Promise<void>;
  stickers(session: Session, campId: string): Promise<{ items: StickerPack[] }>;

  // Polls (409 poll_closed, vote_change_not_allowed)
  createPoll(session: Session, campId: string, groupId: string, input: PollInput): Promise<GroupPoll>;
  votePoll(session: Session, campId: string, groupId: string, pollId: string, optionIds: string[]): Promise<GroupPoll>;
  retractVote(session: Session, campId: string, groupId: string, pollId: string): Promise<GroupPoll>;
  closePoll(session: Session, campId: string, groupId: string, pollId: string): Promise<GroupPoll>;

  // Coordination
  groupEvents(session: Session, campId: string, groupId: string): Promise<{ items: GroupEvent[] }>;
  createGroupEvent(session: Session, campId: string, groupId: string, input: GroupEventInput): Promise<GroupEvent>;
  updateGroupEvent(session: Session, campId: string, groupId: string, eventId: string, input: GroupEventInput, ifMatch: string): Promise<GroupEvent>;
  cancelGroupEvent(session: Session, campId: string, groupId: string, eventId: string): Promise<void>;
  rsvp(session: Session, campId: string, groupId: string, eventId: string, input: { status: RsvpStatus; guests: number }): Promise<GroupEvent>;
  signups(session: Session, campId: string, groupId: string): Promise<{ items: SignupSheet[] }>;
  createSignup(session: Session, campId: string, groupId: string, input: SignupInput): Promise<SignupSheet>;
  claimSlot(session: Session, campId: string, groupId: string, signupId: string, slotId: string, claim: boolean): Promise<SignupSheet>;
  todos(session: Session, campId: string, groupId: string): Promise<{ items: GroupTodo[] }>;
  createTodo(session: Session, campId: string, groupId: string, input: TodoInput): Promise<GroupTodo>;
  updateTodo(session: Session, campId: string, groupId: string, todoId: string, input: Partial<TodoInput> & { done?: boolean }, idempotencyKey?: string): Promise<GroupTodo>;
  deleteTodo(session: Session, campId: string, groupId: string, todoId: string): Promise<void>;
  lists(session: Session, campId: string, groupId: string): Promise<{ items: SharedList[] }>;
  createList(session: Session, campId: string, groupId: string, input: { name: string; kind: SharedList["kind"] }): Promise<SharedList>;
  deleteList(session: Session, campId: string, groupId: string, listId: string): Promise<void>;
  addListItem(session: Session, campId: string, groupId: string, listId: string, input: { text: string; quantity?: string }): Promise<SharedList>;
  tickListItem(session: Session, campId: string, groupId: string, listId: string, itemId: string, checked: boolean, idempotencyKey?: string): Promise<SharedList>;
  removeListItem(session: Session, campId: string, groupId: string, listId: string, itemId: string): Promise<SharedList>;

  // Media
  groupMedia(session: Session, campId: string, groupId: string, kind: "media" | "files" | "links"): Promise<{ items: GroupMedia[] }>;
  removeGroupMedia(session: Session, campId: string, groupId: string, mediaId: string): Promise<void>;

  // Admin
  setMemberRole(session: Session, campId: string, groupId: string, userId: string, role: GroupRole): Promise<void>;
  removeGroupMember(session: Session, campId: string, groupId: string, userId: string, ban: boolean): Promise<void>;
  joinRequests(session: Session, campId: string, groupId: string): Promise<{ items: JoinRequest[] }>;
  decideJoinRequest(session: Session, campId: string, groupId: string, requestId: string, decision: "approve" | "decline"): Promise<void>;
  inviteLink(session: Session, campId: string, groupId: string): Promise<InviteLink>;
  updateInviteLink(session: Session, campId: string, groupId: string, input: { enabled?: boolean; expiresAt?: string | null }): Promise<InviteLink>;
  resetInviteLink(session: Session, campId: string, groupId: string): Promise<InviteLink>;
  inviteToGroup(session: Session, campId: string, groupId: string, userIds: string[]): Promise<InviteLink>;
  cancelInvite(session: Session, campId: string, groupId: string, inviteId: string): Promise<InviteLink>;
  groupReports(session: Session, campId: string, groupId: string): Promise<{ items: GroupReport[] }>;
  actOnReport(session: Session, campId: string, groupId: string, reportId: string, action: ReportAction, note?: string): Promise<void>;
  // POST /camps/{campId}/reports { targetType: "group_message" | "group", … } (child safety goes to camp safeguarding)
  reportGroupContent(
    session: Session,
    campId: string,
    groupId: string,
    input: { messageId?: string; category: GroupReport["category"] | "safety"; details?: string; includeContext: boolean },
  ): Promise<void>;
  setGroupAi(session: Session, campId: string, groupId: string, enabled: boolean): Promise<void>;
  setAiConsent(session: Session, campId: string, groupId: string, consent: boolean): Promise<void>;
  aiSummary(session: Session, campId: string, groupId: string): Promise<AiSummary>;
  aiSuggestion(session: Session, campId: string, groupId: string, kind: AiSuggestionKind): Promise<AiSuggestion>;
  archiveGroup(session: Session, campId: string, groupId: string, archived: boolean): Promise<void>;
  deleteGroup(session: Session, campId: string, groupId: string): Promise<void>;

  // Invites (GRP-07): 404 invalid, reset or other camp; 410 expired; 403 banned; 409 archived
  invitePreview(session: Session, campId: string, code: string): Promise<InvitePreview>;
  acceptInvite(session: Session, campId: string, code: string, idempotencyKey: string): Promise<{ groupId: string }>;
  // DELETE /camps/{campId}/groups/invites/{code} (declines a direct invitation; the inviter isn't told)
  declineInvite(session: Session, campId: string, code: string): Promise<void>;
}
