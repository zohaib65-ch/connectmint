"use server";

// Thin callers of the service layer for messaging. Each validates its input, calls `api` and returns the data or
// the problem; the client shows the message. Reports and blocks use the shared endpoints.

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { channelSchema, newMessageSchema, sendSchema } from "./schemas";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const id = z.string().min(1).max(120);

async function call<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

function invalid(issues: z.core.$ZodIssue[]): ActionResult<never> {
  return {
    ok: false,
    problem: {
      status: 422,
      code: "validation_failed",
      title: "Check the highlighted fields",
      errors: issues.map((i) => ({ field: i.path.map(String).join("."), code: i.code, message: i.message })),
    },
  };
}

async function run<S extends z.ZodType, T>(schema: S, input: unknown, fn: (data: z.infer<S>, session: Awaited<ReturnType<typeof getSession>>) => Promise<T>) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const session = await getSession();
  return call(() => fn(parsed.data, session));
}

const conv = z.object({ campId: id, conversationId: id });

export const loadInboxAction = async (input: unknown) =>
  run(
    z.object({ campId: id, tab: z.enum(["all", "direct", "groups", "channels"]).optional(), q: z.string().max(100).optional(), cursor: z.string().max(20).optional() }),
    input,
    (d, s) => api.inbox(s, d.campId, { tab: d.tab, q: d.q, cursor: d.cursor }),
  );

export const markReadAction = async (input: unknown) =>
  run(conv.extend({ lastReadMessageId: id.optional(), unread: z.boolean().optional() }), input, (d, s) =>
    api.markConversationRead(s, d.campId, d.conversationId, { lastReadMessageId: d.lastReadMessageId, unread: d.unread }),
  );

export const setPreferencesAction = async (input: unknown) =>
  run(
    conv.extend({ pinned: z.boolean().optional(), level: z.enum(["all", "mentions", "muted"]).optional(), mutedUntil: z.string().nullable().optional() }),
    input,
    (d, s) => api.setConversationPreferences(s, d.campId, d.conversationId, { pinned: d.pinned, level: d.level, mutedUntil: d.mutedUntil }),
  );

export const loadThreadAction = async (input: unknown) =>
  run(conv.extend({ before: id.optional(), around: id.optional() }), input, async (d, s) => {
    const [conversation, page] = await Promise.all([
      api.conversation(s, d.campId, d.conversationId),
      api.conversationMessages(s, d.campId, d.conversationId, { before: d.before, around: d.around, limit: 50 }),
    ]);
    return { conversation, page };
  });

export const sendMessageAction = async (input: unknown) =>
  run(conv.extend({ idempotencyKey: id, message: sendSchema }), input, (d, s) => api.sendMessage(s, d.campId, d.conversationId, d.message, d.idempotencyKey));

export const editMessageAction = async (input: unknown) =>
  run(conv.extend({ messageId: id, body: z.string().min(1).max(4000), version: z.number() }), input, (d, s) =>
    api.editMessage(s, d.campId, d.conversationId, d.messageId, d.body, String(d.version)),
  );

export const deleteMessageAction = async (input: unknown) =>
  run(conv.extend({ messageId: id }), input, (d, s) => api.deleteMessage(s, d.campId, d.conversationId, d.messageId));

export const reactAction = async (input: unknown) =>
  run(conv.extend({ messageId: id, emoji: z.string().min(1).max(16), on: z.boolean() }), input, (d, s) =>
    api.toggleReaction(s, d.campId, d.conversationId, d.messageId, d.emoji, d.on),
  );

export const searchAction = async (input: unknown) =>
  run(conv.extend({ q: z.string().max(100) }), input, (d, s) => api.searchConversation(s, d.campId, d.conversationId, d.q));

export const filesAction = async (input: unknown) => run(conv, input, (d, s) => api.conversationFiles(s, d.campId, d.conversationId));

export const addMembersAction = async (input: unknown) =>
  run(conv.extend({ userIds: z.array(id).min(1, "Choose at least one person.").max(49) }), input, (d, s) =>
    api.addConversationMembers(s, d.campId, d.conversationId, d.userIds),
  );

export const removeMemberAction = async (input: unknown) =>
  run(conv.extend({ userId: id }), input, (d, s) => api.removeConversationMember(s, d.campId, d.conversationId, d.userId));

export const renameAction = async (input: unknown) =>
  run(conv.extend({ title: z.string().max(80, "Keep the title under 80 characters."), version: z.number() }), input, (d, s) =>
    api.renameConversation(s, d.campId, d.conversationId, d.title, String(d.version)),
  );

export const leaveAction = async (input: unknown) => run(conv, input, (d, s) => api.leaveConversation(s, d.campId, d.conversationId));

export const recipientsAction = async (input: unknown) =>
  run(z.object({ campId: id, q: z.string().max(100) }), input, (d, s) => api.recipients(s, d.campId, d.q));

export const createConversationAction = async (input: unknown) =>
  run(z.object({ campId: id, idempotencyKey: id, values: newMessageSchema }), input, (d, s) =>
    api.createConversation(
      s,
      d.campId,
      { recipientIds: d.values.to, title: d.values.title || undefined, firstMessage: { body: d.values.body, attachments: d.values.attachments } },
      d.idempotencyKey,
    ),
  );

export const reportAction = async (input: unknown) =>
  run(
    z.object({
      campId: id,
      targetId: id,
      category: z.enum(["spam", "harassment", "inappropriate", "misinformation", "safety", "other"]),
      details: z.string().max(2000).optional(),
    }),
    input,
    (d, s) => api.reportContent(s, d.campId, { targetType: "message", targetId: d.targetId, category: d.category, details: d.details }),
  );

export const blockAction = async (input: unknown) =>
  run(z.object({ campId: id, personId: id, block: z.boolean() }), input, (d, s) =>
    d.block ? api.blockPerson(s, d.campId, d.personId) : api.unblockPerson(s, d.campId, d.personId),
  );

export const channelMembershipAction = async (input: unknown) =>
  run(z.object({ campId: id, channelId: id, joined: z.boolean() }), input, (d, s) => api.setChannelMembership(s, d.campId, d.channelId, d.joined));

export const createChannelAction = async (input: unknown) =>
  run(z.object({ campId: id, values: channelSchema }), input, (d, s) =>
    api.createChannel(s, d.campId, {
      name: d.values.name,
      description: d.values.description || undefined,
      audience: { kind: d.values.audience, committeeId: d.values.committeeId || undefined, householdIds: d.values.householdIds, role: d.values.role || undefined },
      posting: d.values.posting,
      required: d.values.required,
    }),
  );

export const updateChannelAction = async (input: unknown) =>
  run(
    z.object({ campId: id, channelId: id, version: z.number(), values: channelSchema.partial().optional(), archived: z.boolean().optional() }),
    input,
    (d, s) =>
      api.updateChannel(
        s,
        d.campId,
        d.channelId,
        {
          name: d.values?.name,
          description: d.values?.description,
          posting: d.values?.posting,
          required: d.values?.required,
          archived: d.archived,
        },
        String(d.version),
      ),
  );

/** Outbox replay for queued text messages, in a conversation or a resident group. */
export const replayMessageAction = async (input: unknown) =>
  run(
    z.object({ campId: id, target: z.enum(["conversation", "group"]), targetId: id, idempotencyKey: id, message: sendSchema }),
    input,
    (d, s) =>
      d.target === "group"
        ? api.sendGroupMessage(s, d.campId, d.targetId, d.message, d.idempotencyKey)
        : api.sendMessage(s, d.campId, d.targetId, d.message, d.idempotencyKey),
  );
