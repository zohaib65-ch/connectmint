"use server";

// Thin callers of the groups service layer. Each validates its input, calls `api` and returns the data or the
// problem. Group roles only reach group endpoints: nothing here touches money, policy, notices or facilities.

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { sendSchema } from "../messaging/schemas";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const id = z.string().min(1).max(120);
const grp = z.object({ campId: id, groupId: id });
const audience = z.enum(["all", "staff"]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);

async function run<S extends z.ZodType, T>(schema: S, input: unknown, fn: (d: z.infer<S>, s: Awaited<ReturnType<typeof getSession>>) => Promise<T>): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      problem: {
        status: 422,
        code: "validation_failed",
        title: "Check the highlighted fields",
        errors: parsed.error.issues.map((i) => ({ field: i.path.map(String).join("."), code: i.code, message: i.message })),
      },
    };
  const session = await getSession();
  try {
    return { ok: true, data: await fn(parsed.data, session) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

// ---- Home, create, join ----
export const loadGroupsAction = async (input: unknown) =>
  run(z.object({ campId: id, tab: z.enum(["mine", "discover"]), q: z.string().max(100).optional(), category: z.string().max(40).optional() }), input, (d, s) =>
    api.groups(s, d.campId, { tab: d.tab, q: d.q || undefined, category: d.category || undefined }),
  );

export const createGroupAction = async (input: unknown) =>
  run(
    z.object({
      campId: id,
      idempotencyKey: id,
      values: z.object({
        name: z.string().trim().min(3).max(60),
        description: z.string().max(500).optional(),
        avatarUploadId: z.string().optional(),
        categoryId: id,
        visibility: z.enum(["public", "private", "invite_only"]),
        inviteLink: z.boolean(),
        inviteeIds: z.array(id).max(50),
      }),
    }),
    input,
    (d, s) => api.createGroup(s, d.campId, d.values, d.idempotencyKey),
  );

export const joinGroupAction = async (input: unknown) =>
  run(grp.extend({ message: z.string().max(300, "Keep your message under 300 characters.").optional() }), input, (d, s) => api.joinGroup(s, d.campId, d.groupId, d.message || undefined));
export const cancelJoinRequestAction = async (input: unknown) => run(grp, input, (d, s) => api.cancelJoinRequest(s, d.campId, d.groupId));
export const leaveGroupAction = async (input: unknown) => run(grp, input, (d, s) => api.leaveGroup(s, d.campId, d.groupId));
export const invitePreviewAction = async (input: unknown) => run(z.object({ campId: id, code: z.string().trim().min(4).max(40) }), input, (d, s) => api.invitePreview(s, d.campId, d.code));
export const acceptInviteAction = async (input: unknown) =>
  run(z.object({ campId: id, code: z.string().min(4).max(40), idempotencyKey: id }), input, (d, s) => api.acceptInvite(s, d.campId, d.code, d.idempotencyKey));
export const declineInviteAction = async (input: unknown) => run(z.object({ campId: id, code: z.string().min(4).max(40) }), input, (d, s) => api.declineInvite(s, d.campId, d.code));

// ---- Chat ----
export const loadGroupThreadAction = async (input: unknown) =>
  run(grp.extend({ before: id.optional(), around: id.optional() }), input, async (d, s) => {
    const [group, page] = await Promise.all([api.group(s, d.campId, d.groupId), api.groupMessages(s, d.campId, d.groupId, { before: d.before, around: d.around })]);
    return { group, page };
  });
export const sendGroupMessageAction = async (input: unknown) =>
  run(grp.extend({ idempotencyKey: id, message: sendSchema }), input, (d, s) => api.sendGroupMessage(s, d.campId, d.groupId, d.message, d.idempotencyKey));
export const editGroupMessageAction = async (input: unknown) =>
  run(grp.extend({ messageId: id, body: z.string().min(1).max(4000), version: z.number() }), input, (d, s) => api.editGroupMessage(s, d.campId, d.groupId, d.messageId, d.body, String(d.version)));
export const deleteGroupMessageAction = async (input: unknown) => run(grp.extend({ messageId: id }), input, (d, s) => api.deleteGroupMessage(s, d.campId, d.groupId, d.messageId));
export const groupReactAction = async (input: unknown) =>
  run(grp.extend({ messageId: id, emoji: z.string().min(1).max(16), on: z.boolean() }), input, (d, s) => api.toggleGroupReaction(s, d.campId, d.groupId, d.messageId, d.emoji, d.on));
export const searchGroupAction = async (input: unknown) => run(grp.extend({ q: z.string().max(100) }), input, (d, s) => api.searchGroup(s, d.campId, d.groupId, d.q));
export const markGroupReadAction = async (input: unknown) => run(grp, input, (d, s) => api.markGroupRead(s, d.campId, d.groupId));
export const setPinAction = async (input: unknown) => run(grp.extend({ messageId: id, pinned: z.boolean() }), input, (d, s) => api.setPin(s, d.campId, d.groupId, d.messageId, d.pinned));
export const setGroupNotificationsAction = async (input: unknown) =>
  run(grp.extend({ level: z.enum(["all", "mentions", "muted"]), mutedUntil: z.string().optional() }), input, (d, s) => api.setGroupNotifications(s, d.campId, d.groupId, d.level, d.mutedUntil));
export const scheduledAction = async (input: unknown) => run(grp, input, (d, s) => api.scheduledMessages(s, d.campId, d.groupId));
export const scheduleMessageAction = async (input: unknown) =>
  run(grp.extend({ body: z.string().trim().min(1).max(4000), sendAt: z.string().min(1), announcement: z.boolean() }), input, (d, s) =>
    api.scheduleMessage(s, d.campId, d.groupId, { body: d.body, sendAt: d.sendAt, announcement: d.announcement }),
  );
export const updateScheduledAction = async (input: unknown) =>
  run(grp.extend({ id, body: z.string().trim().min(1).max(4000), sendAt: z.string().min(1) }), input, (d, s) => api.updateScheduledMessage(s, d.campId, d.groupId, d.id, { body: d.body, sendAt: d.sendAt }));
export const cancelScheduledAction = async (input: unknown) => run(grp.extend({ id }), input, (d, s) => api.cancelScheduledMessage(s, d.campId, d.groupId, d.id));
export const groupMembersAction = async (input: unknown) => run(grp.extend({ q: z.string().max(100).optional() }), input, (d, s) => api.groupMembers(s, d.campId, d.groupId, { q: d.q }));

// ---- Polls ----
export const createPollAction = async (input: unknown) =>
  run(
    grp.extend({
      poll: z.object({
        question: z.string().trim().min(1).max(200),
        options: z.array(z.string().trim().min(1).max(80)).min(2).max(10),
        multiple: z.boolean(),
        anonymous: z.boolean(),
        allowChange: z.boolean(),
        closesAt: z.string().optional(),
      }),
    }),
    input,
    (d, s) => api.createPoll(s, d.campId, d.groupId, d.poll),
  );
export const votePollAction = async (input: unknown) => run(grp.extend({ pollId: id, optionIds: z.array(id).min(1).max(10) }), input, (d, s) => api.votePoll(s, d.campId, d.groupId, d.pollId, d.optionIds));
export const retractVoteAction = async (input: unknown) => run(grp.extend({ pollId: id }), input, (d, s) => api.retractVote(s, d.campId, d.groupId, d.pollId));
export const closePollAction = async (input: unknown) => run(grp.extend({ pollId: id }), input, (d, s) => api.closePoll(s, d.campId, d.groupId, d.pollId));

// ---- Coordination ----
const eventInput = z.object({
  title: z.string().trim().min(1).max(80),
  date,
  startTime: time,
  endTime: time.optional(),
  location: z.string().max(120).optional(),
  description: z.string().max(1000).optional(),
  capacity: z.number().int().min(1).max(9999).optional(),
  allowGuests: z.boolean(),
  rsvpBy: date.optional(),
});
export const createEventAction = async (input: unknown) => run(grp.extend({ event: eventInput }), input, (d, s) => api.createGroupEvent(s, d.campId, d.groupId, d.event));
export const updateEventAction = async (input: unknown) =>
  run(grp.extend({ eventId: id, version: z.number(), event: eventInput }), input, (d, s) => api.updateGroupEvent(s, d.campId, d.groupId, d.eventId, d.event, String(d.version)));
export const cancelEventAction = async (input: unknown) => run(grp.extend({ eventId: id }), input, (d, s) => api.cancelGroupEvent(s, d.campId, d.groupId, d.eventId));
export const rsvpAction = async (input: unknown) =>
  run(grp.extend({ eventId: id, status: z.enum(["going", "maybe", "not_going"]), guests: z.number().int().min(0).max(5) }), input, (d, s) =>
    api.rsvp(s, d.campId, d.groupId, d.eventId, { status: d.status, guests: d.guests }),
  );
export const createSignupAction = async (input: unknown) =>
  run(
    grp.extend({
      sheet: z.object({
        title: z.string().trim().min(1).max(80),
        description: z.string().max(500).optional(),
        slots: z.array(z.object({ label: z.string().trim().min(1).max(80), capacity: z.number().int().min(1).max(999) })).min(1).max(30),
      }),
    }),
    input,
    (d, s) => api.createSignup(s, d.campId, d.groupId, d.sheet),
  );
export const claimSlotAction = async (input: unknown) =>
  run(grp.extend({ signupId: id, slotId: id, claim: z.boolean() }), input, (d, s) => api.claimSlot(s, d.campId, d.groupId, d.signupId, d.slotId, d.claim));
const todoInput = z.object({ title: z.string().trim().min(1).max(120), assigneeId: id.optional(), dueDate: date.optional(), dueTime: time.optional(), reminder: z.enum(["none", "due", "hour", "day"]) });
export const createTodoAction = async (input: unknown) => run(grp.extend({ todo: todoInput }), input, (d, s) => api.createTodo(s, d.campId, d.groupId, d.todo));
export const updateTodoAction = async (input: unknown) =>
  run(grp.extend({ todoId: id, todo: todoInput.partial().extend({ done: z.boolean().optional() }), idempotencyKey: id.optional() }), input, (d, s) =>
    api.updateTodo(s, d.campId, d.groupId, d.todoId, d.todo, d.idempotencyKey),
  );
export const deleteTodoAction = async (input: unknown) => run(grp.extend({ todoId: id }), input, (d, s) => api.deleteTodo(s, d.campId, d.groupId, d.todoId));
export const createListAction = async (input: unknown) =>
  run(grp.extend({ name: z.string().trim().min(1, "Name the list.").max(60), kind: z.enum(["checklist", "shopping"]) }), input, (d, s) => api.createList(s, d.campId, d.groupId, { name: d.name, kind: d.kind }));
export const deleteListAction = async (input: unknown) => run(grp.extend({ listId: id }), input, (d, s) => api.deleteList(s, d.campId, d.groupId, d.listId));
export const addListItemAction = async (input: unknown) =>
  run(grp.extend({ listId: id, text: z.string().trim().min(1, "Type an item.").max(120), quantity: z.string().max(20).optional() }), input, (d, s) =>
    api.addListItem(s, d.campId, d.groupId, d.listId, { text: d.text, quantity: d.quantity || undefined }),
  );
export const tickListItemAction = async (input: unknown) =>
  run(grp.extend({ listId: id, itemId: id, checked: z.boolean(), idempotencyKey: id.optional() }), input, (d, s) => api.tickListItem(s, d.campId, d.groupId, d.listId, d.itemId, d.checked, d.idempotencyKey));
export const removeListItemAction = async (input: unknown) => run(grp.extend({ listId: id, itemId: id }), input, (d, s) => api.removeListItem(s, d.campId, d.groupId, d.listId, d.itemId));

// ---- Media ----
export const loadMediaAction = async (input: unknown) => run(grp.extend({ kind: z.enum(["media", "files", "links"]) }), input, (d, s) => api.groupMedia(s, d.campId, d.groupId, d.kind));
export const removeMediaAction = async (input: unknown) => run(grp.extend({ mediaId: id }), input, (d, s) => api.removeGroupMedia(s, d.campId, d.groupId, d.mediaId));

// ---- Settings and moderation ----
export const updateGroupAction = async (input: unknown) =>
  run(
    grp.extend({
      version: z.number(),
      values: z.object({
        name: z.string().trim().min(3).max(60).optional(),
        description: z.string().max(500).optional(),
        avatarUploadId: z.string().optional(),
        categoryId: id.optional(),
        visibility: z.enum(["public", "private", "invite_only"]).optional(),
        posting: z.object({ messages: audience, polls: audience, events: audience, slowMode: z.union([z.literal(0), z.literal(10), z.literal(30), z.literal(60), z.literal(300)]) }).optional(),
      }),
    }),
    input,
    (d, s) => api.updateGroup(s, d.campId, d.groupId, d.values, String(d.version)),
  );
export const setMemberRoleAction = async (input: unknown) =>
  run(grp.extend({ userId: id, role: z.enum(["admin", "moderator", "member"]) }), input, (d, s) => api.setMemberRole(s, d.campId, d.groupId, d.userId, d.role));
export const removeMemberAction = async (input: unknown) => run(grp.extend({ userId: id, ban: z.boolean() }), input, (d, s) => api.removeGroupMember(s, d.campId, d.groupId, d.userId, d.ban));
export const decideRequestAction = async (input: unknown) =>
  run(grp.extend({ requestId: id, decision: z.enum(["approve", "decline"]) }), input, (d, s) => api.decideJoinRequest(s, d.campId, d.groupId, d.requestId, d.decision));
export const updateInviteLinkAction = async (input: unknown) =>
  run(grp.extend({ enabled: z.boolean().optional(), expiresAt: z.string().nullable().optional() }), input, (d, s) => api.updateInviteLink(s, d.campId, d.groupId, { enabled: d.enabled, expiresAt: d.expiresAt }));
export const resetInviteLinkAction = async (input: unknown) => run(grp, input, (d, s) => api.resetInviteLink(s, d.campId, d.groupId));
export const inviteToGroupAction = async (input: unknown) =>
  run(grp.extend({ userIds: z.array(id).min(1, "Choose at least one person.").max(50) }), input, (d, s) => api.inviteToGroup(s, d.campId, d.groupId, d.userIds));
export const cancelInviteAction = async (input: unknown) => run(grp.extend({ inviteId: id }), input, (d, s) => api.cancelInvite(s, d.campId, d.groupId, d.inviteId));
export const actOnReportAction = async (input: unknown) =>
  run(grp.extend({ reportId: id, action: z.enum(["remove_message", "warn", "remove_member", "dismiss", "escalate"]), note: z.string().max(1000).optional() }), input, (d, s) =>
    api.actOnReport(s, d.campId, d.groupId, d.reportId, d.action, d.note || undefined),
  );
export const reportGroupContentAction = async (input: unknown) =>
  run(
    grp.extend({
      messageId: id.optional(),
      category: z.enum(["spam", "harassment", "inappropriate", "misinformation", "safety", "other"]),
      details: z.string().max(2000).optional(),
      includeContext: z.boolean(),
    }),
    input,
    (d, s) => api.reportGroupContent(s, d.campId, d.groupId, { messageId: d.messageId, category: d.category, details: d.details || undefined, includeContext: d.includeContext }),
  );
export const setGroupAiAction = async (input: unknown) => run(grp.extend({ enabled: z.boolean() }), input, (d, s) => api.setGroupAi(s, d.campId, d.groupId, d.enabled));
export const setAiConsentAction = async (input: unknown) => run(grp.extend({ consent: z.boolean() }), input, (d, s) => api.setAiConsent(s, d.campId, d.groupId, d.consent));
export const aiSummaryAction = async (input: unknown) => run(grp, input, (d, s) => api.aiSummary(s, d.campId, d.groupId));
export const aiSuggestionAction = async (input: unknown) => run(grp.extend({ kind: z.enum(["poll", "event", "todos"]) }), input, (d, s) => api.aiSuggestion(s, d.campId, d.groupId, d.kind));
export const archiveGroupAction = async (input: unknown) => run(grp.extend({ archived: z.boolean() }), input, (d, s) => api.archiveGroup(s, d.campId, d.groupId, d.archived));
export const deleteGroupAction = async (input: unknown) => run(grp, input, (d, s) => api.deleteGroup(s, d.campId, d.groupId));
