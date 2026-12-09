"use server";

// Thin callers of the service layer for the social wall, reports, blocks and moderation. Each parses its input,
// calls `api` and returns the result or the problem; the client shows the message.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { WALL_REACTIONS, type ReportCategory, type ReportTargetType } from "@/lib/api/domains/wall/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { loadEvents } from "./api";
import { createPostInput, decisionSchema, reopenSchema } from "./schemas";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const id = z.string().min(1).max(80);
const camp = z.object({ campId: id });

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

async function call<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

function parse<S extends z.ZodType>(
  schema: S,
  input: unknown,
): { ok: true; data: z.infer<S> } | { ok: false; result: ActionResult<never> } {
  const parsed = schema.safeParse(input);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, result: invalid(parsed.error.issues) };
}

// ---- Posts ----

export async function createPostAction(input: unknown) {
  const p = parse(createPostInput, input);
  if (!p.ok) return p.result;
  const { campId, idempotencyKey, ...body } = p.data;
  const session = await getSession();
  return call(async () => {
    const post = await api.createWallPost(session, campId, body, idempotencyKey);
    return { post, events: await loadEvents(campId, [post]) };
  });
}

/** One post by id (realtime inserts and refreshes). */
export async function loadPostAction(input: unknown) {
  const p = parse(camp.extend({ postId: id }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(async () => {
    const post = await api.wallPost(session, p.data.campId, p.data.postId);
    return { post, events: await loadEvents(p.data.campId, [post]) };
  });
}

export async function updatePostAction(input: unknown) {
  const p = parse(
    camp.extend({
      postId: id,
      version: z.number().int(),
      body: z.string().max(5000),
      mentions: z.array(z.string().max(64)).max(50).optional(),
    }),
    input,
  );
  if (!p.ok) return p.result;
  const { campId, postId, version, ...body } = p.data;
  const session = await getSession();
  return call(() => api.updateWallPost(session, campId, postId, body, String(version)));
}

export async function deletePostAction(input: unknown) {
  const p = parse(camp.extend({ postId: id, version: z.number().int(), reason: z.string().max(500).optional() }), input);
  if (!p.ok) return p.result;
  const { campId, postId, version, reason } = p.data;
  const session = await getSession();
  return call(() => api.deleteWallPost(session, campId, postId, { reason: reason?.trim() || undefined }, String(version)));
}

export async function pinPostAction(input: unknown) {
  const p = parse(camp.extend({ postId: id, pin: z.boolean() }), input);
  if (!p.ok) return p.result;
  const { campId, postId, pin } = p.data;
  const session = await getSession();
  return call(() => (pin ? api.pinWallPost(session, campId, postId) : api.unpinWallPost(session, campId, postId)));
}

const reactionInput = camp.extend({
  target: z.enum(["post", "comment"]),
  targetId: id,
  reaction: z.enum(WALL_REACTIONS),
  on: z.boolean(),
});

export async function reactAction(input: unknown) {
  const p = parse(reactionInput, input);
  if (!p.ok) return p.result;
  const { campId, target, targetId, reaction, on } = p.data;
  const s = await getSession();
  return call(() =>
    target === "post"
      ? on
        ? api.reactToWallPost(s, campId, targetId, reaction)
        : api.unreactWallPost(s, campId, targetId, reaction)
      : on
        ? api.reactToWallComment(s, campId, targetId, reaction)
        : api.unreactWallComment(s, campId, targetId, reaction),
  );
}

export async function votePollAction(input: unknown) {
  const p = parse(camp.extend({ postId: id, optionIds: z.array(id).min(1).max(10) }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(() => api.voteWallPoll(session, p.data.campId, p.data.postId, p.data.optionIds));
}

export async function closePollAction(input: unknown) {
  const p = parse(camp.extend({ postId: id }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(() => api.closeWallPoll(session, p.data.campId, p.data.postId));
}

export async function answerAction(input: unknown) {
  const p = parse(camp.extend({ postId: id, commentId: id.optional() }), input);
  if (!p.ok) return p.result;
  const { campId, postId, commentId } = p.data;
  const session = await getSession();
  return call(() => (commentId ? api.markWallAnswer(session, campId, postId, commentId) : api.unmarkWallAnswer(session, campId, postId)));
}

export async function mentionSearchAction(input: unknown) {
  const p = parse(camp.extend({ q: z.string().max(80) }), input);
  if (!p.ok) return { ok: true as const, data: [] };
  const session = await getSession();
  const r = await call(() => api.wallMentionCandidates(session, p.data.campId, p.data.q));
  return r.ok ? { ok: true as const, data: r.data.items } : { ok: true as const, data: [] };
}

// ---- Comments ----

export async function createCommentAction(input: unknown) {
  const p = parse(
    camp.extend({
      postId: id,
      idempotencyKey: z.string().min(8).max(64),
      body: z.string().max(2000).optional(),
      parentId: id.optional(),
      mentions: z.array(z.string().max(64)).max(50).optional(),
      attachmentUploadId: id.optional(),
    }),
    input,
  );
  if (!p.ok) return p.result;
  const { campId, postId, idempotencyKey, ...body } = p.data;
  const session = await getSession();
  return call(() => api.createWallComment(session, campId, postId, body, idempotencyKey));
}

export async function loadRepliesAction(input: unknown) {
  const p = parse(camp.extend({ commentId: id }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(() => api.wallCommentReplies(session, p.data.campId, p.data.commentId, { limit: 50 }));
}

export async function updateCommentAction(input: unknown) {
  const p = parse(
    camp.extend({
      commentId: id,
      version: z.number().int(),
      body: z.string().max(2000),
      mentions: z.array(z.string().max(64)).max(50).optional(),
    }),
    input,
  );
  if (!p.ok) return p.result;
  const { campId, commentId, version, ...body } = p.data;
  const session = await getSession();
  return call(() => api.updateWallComment(session, campId, commentId, body, String(version)));
}

export async function deleteCommentAction(input: unknown) {
  const p = parse(camp.extend({ commentId: id, version: z.number().int(), reason: z.string().max(500).optional() }), input);
  if (!p.ok) return p.result;
  const { campId, commentId, version, reason } = p.data;
  const session = await getSession();
  return call(() => api.deleteWallComment(session, campId, commentId, { reason: reason?.trim() || undefined }, String(version)));
}

// ---- Reports and blocks (shared by every module) ----

const targetTypes = [
  "wall_post",
  "wall_comment",
  "group_message",
  "feedback_idea",
  "feedback_comment",
  "profile",
  "marketplace_listing",
] as const satisfies readonly ReportTargetType[];
const categories = [
  "spam",
  "harassment",
  "inappropriate",
  "misinformation",
  "safety",
  "other",
] as const satisfies readonly ReportCategory[];

/** POST /camps/{campId}/reports. Usable for any target type (wall, groups, feedback, directory profiles). */
export async function reportContentAction(input: unknown) {
  const p = parse(
    camp.extend({
      targetType: z.enum(targetTypes),
      targetId: id,
      category: z.enum(categories, { error: "Choose a reason" }),
      details: z.string().trim().max(1000, "Keep it under 1000 characters").optional(),
    }),
    input,
  );
  if (!p.ok) return p.result;
  const { campId, ...report } = p.data;
  const session = await getSession();
  return call(() => api.reportContent(session, campId, { ...report, details: report.details || undefined }));
}

export async function blockPersonAction(input: unknown) {
  const p = parse(camp.extend({ personId: id }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(() => api.blockPerson(session, p.data.campId, p.data.personId));
}

export async function unblockPersonAction(input: unknown) {
  const p = parse(camp.extend({ personId: id }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(() => api.unblockPerson(session, p.data.campId, p.data.personId));
}

export async function listBlocksAction(input: unknown) {
  const p = parse(camp, input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(async () => (await api.myBlocks(session, p.data.campId)).items);
}

// ---- Moderation (WAL-03) ----

export async function moderationItemAction(input: unknown) {
  const p = parse(camp.extend({ itemId: id }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(() => api.moderationItem(session, p.data.campId, p.data.itemId));
}

export async function decideModerationAction(input: unknown) {
  const p = parse(decisionSchema.extend({ campId: id, itemId: id, version: z.number().int(), slug: z.string().max(64) }), input);
  if (!p.ok) return p.result;
  const { campId, itemId, version, slug, ...decision } = p.data;
  const session = await getSession();
  const r = await call(() => api.decideModerationItem(session, campId, itemId, decision, String(version)));
  if (r.ok) revalidatePath(`/c/${slug}/admin/moderation`);
  return r;
}

export async function reopenModerationAction(input: unknown) {
  const p = parse(reopenSchema.extend({ campId: id, itemId: id, slug: z.string().max(64) }), input);
  if (!p.ok) return p.result;
  const { campId, itemId, slug, reason } = p.data;
  const session = await getSession();
  const r = await call(() => api.reopenModerationItem(session, campId, itemId, reason));
  if (r.ok) revalidatePath(`/c/${slug}/admin/moderation`);
  return r;
}

export async function loadCommentsAction(input: unknown) {
  const p = parse(camp.extend({ postId: id, cursor: z.string().max(10) }), input);
  if (!p.ok) return p.result;
  const session = await getSession();
  return call(() => api.wallComments(session, p.data.campId, p.data.postId, { cursor: p.data.cursor, limit: 20 }));
}
