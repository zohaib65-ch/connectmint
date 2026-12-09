import { svgPhoto } from "@/lib/api/mock/demo-utils";
import { BRAND } from "@/lib/brand-colors";
import "server-only";
import { publishedEvent } from "../events/mock";
import { mockUploadUrl } from "../../mock/uploads";
import { can, hasRole } from "@/lib/permissions/access";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { emit, store } from "../../mock/store";
import { addBlock, blockedBy, blocksOf, removeBlock, whoBlocked } from "../../mock/blocks";
import { extraHouseholds, extraPeople } from "@/demo-data/directory";
import { privacyOf } from "../privacy/mock";
import type { WallApi } from "./contract";
import { seedAnswers, seedComments, seedPosts, seedReports, timerPosts } from "@/demo-data/wall";
import {
  WALL_REACTIONS,
  type AuditEntry,
  type ModerationDetail,
  type ModerationItem,
  type ModerationStatus,
  type PersonRef,
  type ReactionCount,
  type ReportCategory,
  type ReportTargetType,
  type WallAttachment,
  type WallComment,
  type WallPoll,
  type WallPost,
  type WallPostKind,
  type WallReaction } from "./types";

type Session = Parameters<typeof accessIn>[0];
type Reactions = Map<WallReaction, Set<string>>;

type PostRec = {
  id: string;
  campId: string;
  authorId: string;
  kind: WallPostKind;
  body: string;
  mentions: string[];
  attachments: WallAttachment[];
  poll?: {
    question: string;
    options: { id: string; label: string }[];
    multiple: boolean;
    anonymous: boolean;
    closesAt?: number;
    closed: boolean;
    votes: Map<string, string[]>;
  };
  eventId?: string;
  pinned: boolean;
  pinnedAt: number;
  edited: boolean;
  answerCommentId?: string;
  reactions: Reactions;
  quietComments: number;
  createdAt: number;
  updatedAt: number;
  version: number;
  removed: boolean;
};

type CommentRec = {
  id: string;
  campId: string;
  postId: string;
  parentId?: string;
  authorId: string;
  body: string;
  mentions: string[];
  attachment?: WallAttachment;
  reactions: Reactions;
  edited: boolean;
  deleted: boolean;
  createdAt: number;
  version: number;
};

type ModRec = {
  id: string;
  campId: string;
  source: ModerationItem["source"];
  targetType: ReportTargetType;
  targetId: string;
  authorId: string;
  excerpt: string;
  reports: { reporterId: string; category: ReportCategory; details?: string; createdAt: number }[];
  status: ModerationStatus;
  history: AuditEntry[];
  version: number;
  race: boolean;
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const PIN_LIMIT = 3;
const RATE_WINDOW = MIN;
const RATE_MAX = 5;
const TIMER_MS = 30_000;

const toReactions = (seed: Partial<Record<WallReaction, string[]>> = {}): Reactions =>
  new Map(Object.entries(seed).map(([k, v]) => [k as WallReaction, new Set(v)]));

const db = defineDomainStore("wall", () => {
  const now = Date.now();
  const posts = new Map<string, PostRec>();
  for (const p of seedPosts) {
    const createdAt = now - p.minutesAgo * MIN;
    posts.set(p.id, {
      id: p.id,
      campId: p.campId,
      authorId: p.authorId,
      kind: p.kind,
      body: p.body,
      mentions: p.mentions ?? [],
      attachments: (p.attachments ?? []).map(({ illustration, ...a }) =>
        illustration ? { ...a, url: svgPhoto(illustration.label, BRAND[illustration.sky], BRAND[illustration.ground]) } : a,
      ),
      poll: p.poll && {
        question: p.poll.question,
        options: p.poll.options.map((label, i) => ({ id: `${p.id}_o${i + 1}`, label })),
        multiple: p.poll.multiple,
        anonymous: p.poll.anonymous,
        closesAt: p.poll.closesInHours ? now + p.poll.closesInHours * HOUR : undefined,
        closed: Boolean(p.poll.closed),
        votes: new Map(Object.entries(p.poll.votes).map(([who, idx]) => [who, idx.map((i) => `${p.id}_o${i + 1}`)])) },
      eventId: p.eventId,
      pinned: Boolean(p.pinned),
      pinnedAt: createdAt,
      edited: Boolean(p.edited),
      answerCommentId: seedAnswers[p.id],
      reactions: toReactions(p.reactions),
      quietComments: p.quietComments ?? 0,
      createdAt,
      updatedAt: createdAt,
      version: 1,
      removed: false });
  }
  const comments = new Map<string, CommentRec>();
  for (const c of seedComments) {
    comments.set(c.id, {
      id: c.id,
      campId: posts.get(c.postId)!.campId,
      postId: c.postId,
      parentId: c.parentId,
      authorId: c.authorId,
      body: c.body,
      mentions: c.mentions ?? [],
      reactions: toReactions(c.reactions),
      edited: Boolean(c.edited),
      deleted: Boolean(c.deleted),
      createdAt: now - c.minutesAgo * MIN,
      version: 1 });
  }

  const moderation = new Map<string, ModRec>();
  for (const r of seedReports) {
    const history: AuditEntry[] = [];
    if (r.status && r.decidedBy) {
      history.push({
        id: `${r.id}_h1`,
        actor: { id: r.decidedBy, name: nameOf(r.decidedBy) },
        action: r.status,
        reason: r.reason,
        at: new Date(now - (r.decidedHoursAgo ?? 1) * HOUR).toISOString() });
    }
    moderation.set(r.id, {
      id: r.id,
      campId: r.campId,
      source: r.source,
      targetType: r.targetType,
      targetId: r.targetId,
      authorId: r.authorId,
      excerpt: r.excerpt,
      reports: r.reports.map((x) => ({
        reporterId: x.reporterId,
        category: x.category,
        details: x.details,
        createdAt: now - x.hoursAgo * HOUR })),
      status: r.status ?? "open",
      history,
      version: 1,
      race: Boolean(r.race) });
  }
  return {
    posts,
    comments,
    moderation,
    idempotency: new Map<string, unknown>(),
    postTimes: new Map<string, number[]>(),
    lastRead: new Map<string, number>(),
    timerIndex: new Map<string, number>(),
    seq: 0 };
});

// ---- People ----

function nameOf(id: string): string {
  return store().people.find((p) => p.id === id)?.name ?? extraPeople.find((p) => p.id === id)?.name ?? "Former resident";
}

type Member = { id: string; name: string; houseNumber?: string; minor: boolean; acceptsMessages: boolean; wallAccess: boolean };

function memberOf(campId: string, id: string): Member | null {
  const core = store().people.find((p) => p.id === id);
  if (core) {
    const m = core.memberships.find((x) => x.campId === campId);
    if (!m) return null;
    const privacy = privacyOf(campId, id);
    const house = store().households.find((h) => h.id === m.householdId)?.houseNumber;
    return {
      id,
      name: core.name,
      houseNumber: privacy.fields.houseNumber ? house : undefined,
      minor: false,
      acceptsMessages: privacy.messageAudience === "everyone",
      wallAccess: m.roles.some((r) => r === "resident" || r === "camp_admin" || r === "coordinator") };
  }
  const extra = extraPeople.find((p) => p.id === id);
  if (!extra || campId !== "camp_alder") return null;
  return {
    id,
    name: extra.name,
    houseNumber: extra.fields.includes("houseNumber") ? extraHouseholds.find((h) => h.id === extra.householdId)?.houseNumber : undefined,
    minor: Boolean(extra.minor),
    acceptsMessages: extra.messageAudience === "everyone",
    wallAccess: !extra.minor };
}

function ref(campId: string, id: string): PersonRef {
  const m = memberOf(campId, id);
  return m ? { id, name: m.name, houseNumber: m.houseNumber } : { id, name: nameOf(id) };
}

function wallMembers(campId: string): Member[] {
  const ids = [
    ...store()
      .people.filter((p) => p.memberships.some((m) => m.campId === campId))
      .map((p) => p.id),
    ...(campId === "camp_alder" ? extraPeople.map((p) => p.id) : []),
  ];
  return ids.map((id) => memberOf(campId, id)).filter((m): m is Member => Boolean(m && m.wallAccess && !m.minor));
}

// ---- Access ----

function wallAccess(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  const allowed =
    !access.flags.isMinor && access.roles.some((r) => r.role === "resident" || r.role === "camp_admin" || r.role === "coordinator");
  if (!allowed) throw forbidden("The social wall is for camp residents.");
  const household = store().households.find((h) => h.id === person.memberships.find((m) => m.campId === campId)?.householdId);
  const staffRole = hasRole(access, "camp_admin") || hasRole(access, "coordinator");
  const verified = staffRole || (access.flags.isVerifiedAdult && household?.status !== "pending_verification");
  const moderator = can(access, "moderation.manage");
  db().lastRead.set(campId, Date.now());
  ensureTimer();
  return { person, camp, access, verified, moderator };
}

function requireVerified(verified: boolean) {
  if (!verified) throw problem(403, "not_verified", "Verify your household", "Verify your household to post on the wall.");
}

function rateLimit(personId: string) {
  const now = Date.now();
  const times = (db().postTimes.get(personId) ?? []).filter((t) => now - t < RATE_WINDOW);
  if (times.length >= RATE_MAX) {
    const retryAfter = Math.ceil((RATE_WINDOW - (now - (times[0] ?? now))) / 1000);
    throw problem(429, "rate_limited", "Slow down", `You're posting a lot right now. Try again in ${retryAfter} seconds.`, {
      current: { retryAfter } });
  }
  times.push(now);
  db().postTimes.set(personId, times);
}

const idem = <T>(key: string | undefined, run: () => T): T => {
  if (!key) return run();
  const cache = db().idempotency;
  if (cache.has(key)) return cache.get(key) as T;
  const value = run();
  cache.set(key, value);
  return value;
};

const stale = () =>
  problem(412, "version_mismatch", "Changed elsewhere", "This changed while you were editing. Review the latest version and try again.");
const checkVersion = (ifMatch: string, version: number) => {
  if (ifMatch.replace(/^W\/"|"$/g, "") !== String(version)) throw stale();
};

// ---- Serialisers ----

function reactionsOut(r: Reactions, me: string): ReactionCount[] {
  return WALL_REACTIONS.filter((k) => (r.get(k)?.size ?? 0) > 0).map((k) => ({
    reaction: k,
    count: r.get(k)!.size,
    mine: r.get(k)!.has(me) }));
}

function pollOut(p: PostRec, me: string): WallPoll | undefined {
  const poll = p.poll;
  if (!poll) return undefined;
  if (!poll.closed && poll.closesAt && poll.closesAt <= Date.now()) poll.closed = true;
  const myVote = poll.votes.get(me) ?? [];
  const reveal = poll.closed || myVote.length > 0;
  return {
    question: poll.question,
    options: poll.options.map((o) => ({
      id: o.id,
      label: o.label,
      ...(reveal ? { votes: [...poll.votes.values()].filter((v) => v.includes(o.id)).length } : {}) })),
    multiple: poll.multiple,
    anonymous: poll.anonymous,
    closesAt: poll.closesAt ? new Date(poll.closesAt).toISOString() : undefined,
    closed: poll.closed,
    myVote,
    ...(reveal ? { totalVotes: poll.votes.size } : {}) };
}

function visibleComments(postId: string, viewer: string, campId: string): CommentRec[] {
  const hidden = blockedBy(campId, viewer);
  return [...db().comments.values()].filter((c) => c.postId === postId && !hidden.has(c.authorId));
}

function commentCount(p: PostRec, viewer: string): number {
  return visibleComments(p.id, viewer, p.campId).filter((c) => !c.deleted).length + p.quietComments;
}

function postOut(p: PostRec, viewer: string, moderator: boolean): WallPost {
  const mine = p.authorId === viewer;
  const author = memberOf(p.campId, p.authorId);
  return {
    id: p.id,
    kind: p.kind,
    author: ref(p.campId, p.authorId),
    body: p.body,
    mentions: p.mentions.map((id) => ref(p.campId, id)),
    attachments: p.attachments,
    poll: pollOut(p, viewer),
    eventId: p.eventId,
    pinned: p.pinned,
    edited: p.edited,
    answerCommentId: p.answerCommentId,
    reactions: reactionsOut(p.reactions, viewer),
    commentCount: commentCount(p, viewer),
    createdAt: new Date(p.createdAt).toISOString(),
    updatedAt: new Date(p.updatedAt).toISOString(),
    version: p.version,
    viewer: {
      canEdit: mine,
      canDelete: mine || moderator,
      canModerate: moderator,
      canMessageAuthor: !mine && Boolean(author?.acceptsMessages) } };
}

function commentOut(c: CommentRec, viewer: string, moderator: boolean, withReplies: boolean): WallComment {
  const mine = c.authorId === viewer;
  const replies = withReplies && !c.parentId ? repliesOf(c, viewer) : [];
  const author = memberOf(c.campId, c.authorId);
  return {
    id: c.id,
    parentId: c.parentId,
    author: ref(c.campId, c.authorId),
    body: c.deleted ? "" : c.body,
    mentions: c.deleted ? [] : c.mentions.map((id) => ref(c.campId, id)),
    attachment: c.deleted ? undefined : c.attachment,
    reactions: c.deleted ? [] : reactionsOut(c.reactions, viewer),
    edited: c.edited,
    deleted: c.deleted,
    replyCount: replies.length,
    replies: withReplies && !c.parentId ? replies.slice(0, 3).map((r) => commentOut(r, viewer, moderator, false)) : undefined,
    createdAt: new Date(c.createdAt).toISOString(),
    version: c.version,
    viewer: {
      canEdit: mine && !c.deleted,
      canDelete: !c.deleted && (mine || moderator),
      canModerate: moderator,
      canMessageAuthor: !mine && Boolean(author?.acceptsMessages) } };
}

function repliesOf(c: CommentRec, viewer: string): CommentRec[] {
  return visibleComments(c.postId, viewer, c.campId)
    .filter((r) => r.parentId === c.id && !r.deleted)
    .sort((a, b) => a.createdAt - b.createdAt);
}

// ---- Lookups ----

function postIn(campId: string, postId: string, viewer: string): PostRec {
  const p = db().posts.get(postId);
  if (!p || p.campId !== campId || p.removed || blockedBy(campId, viewer).has(p.authorId)) throw notFound();
  return p;
}

function commentIn(campId: string, commentId: string, viewer: string): CommentRec {
  const c = db().comments.get(commentId);
  if (!c || c.campId !== campId || blockedBy(campId, viewer).has(c.authorId)) throw notFound();
  const post = db().posts.get(c.postId);
  if (!post || post.removed) throw notFound();
  return c;
}

function parseReaction(reaction: string): WallReaction {
  if (!(WALL_REACTIONS as readonly string[]).includes(reaction))
    throw problem(422, "unknown_reaction", "Unknown reaction", "Choose one of the wall reactions.");
  return reaction as WallReaction;
}

function attachmentsFrom(campId: string, uploadIds: string[] = []): WallAttachment[] {
  if (uploadIds.length > 10) throw validation([{ field: "attachments", code: "too_many", message: "Add up to 10 attachments." }]);
  return uploadIds.map((id) => {
    const upload = store().uploads.get(id);
    if (!upload || upload.campId !== campId || upload.status !== "ready")
      throw validation([
        { field: "attachments", code: "upload_missing", message: "An attachment didn't finish uploading. Remove it and try again." },
      ]);
    const type = upload.contentType.startsWith("image/") ? "image" : upload.contentType.startsWith("video/") ? "video" : "file";
    // Uploads come back as their data URL (D-053); an illustrated stand-in covers uploads with no kept bytes.
    const kept = mockUploadUrl(id);
    const url =
      type === "image"
        ? kept.startsWith("data:image/")
          ? kept
          : svgPhoto(upload.fileName.slice(0, 28), BRAND.lavender, BRAND.lavenderMid)
        : kept.startsWith("data:")
          ? kept
          : "#";
    return {
      id: `att_${id}`,
      type,
      url,
      name: upload.fileName,
      size: upload.size,
      width: type === "image" ? 800 : undefined,
      height: type === "image" ? 600 : undefined };
  });
}

function mentionIds(campId: string, ids: string[] = [], author: string): string[] {
  // Mentions only reach adults with wall access who haven't blocked the author (WALL-9).
  const blockers = whoBlocked(campId, author);
  const blocked = blockedBy(campId, author);
  return [...new Set(ids)].filter((id) => {
    const m = memberOf(campId, id);
    return m && m.wallAccess && !m.minor && !blockers.has(id) && !blocked.has(id);
  });
}

/** Published events come from the events domain. */
function sharedEvent(campId: string, eventId: string) {
  return publishedEvent(campId, eventId);
}

const fire = (campId: string, type: string, data: unknown, actor?: string) =>
  emit(campId, { topic: "wall", type, occurredAt: new Date().toISOString(), actor, data });

// ---- Timer: a new post every 30 seconds while someone has read the wall in the last 5 minutes ----

const timerFlag = globalThis as unknown as { __collabmintWallTimer?: ReturnType<typeof setInterval> };

function ensureTimer() {
  if (process.env.NODE_ENV === "test" || timerFlag.__collabmintWallTimer) return;
  const handle = setInterval(() => {
    try {
      const state = db();
      const now = Date.now();
      for (const campId of ["camp_alder", "camp_birch"]) {
        if (now - (state.lastRead.get(campId) ?? 0) > 5 * MIN) continue;
        const list = timerPosts.filter((t) => t.campId === campId);
        const i = state.timerIndex.get(campId) ?? 0;
        state.timerIndex.set(campId, i + 1);
        const seed = list[i % list.length];
        if (!seed) continue;
        state.seq += 1;
        const id = `wp_live_${campId}_${state.seq}`;
        state.posts.set(id, {
          id,
          campId,
          authorId: seed.authorId,
          kind: seed.body.endsWith("?") ? "question" : "post",
          body: seed.body,
          mentions: [],
          attachments: [],
          pinned: false,
          pinnedAt: 0,
          edited: false,
          reactions: new Map(),
          quietComments: 0,
          createdAt: now,
          updatedAt: now,
          version: 1,
          removed: false });
        fire(campId, "post.created", { postId: id, authorId: seed.authorId, version: 1 }, nameOf(seed.authorId));
      }
    } catch {
      // Never let the simulation crash the server.
    }
  }, TIMER_MS);
  (handle as { unref?: () => void }).unref?.();
  timerFlag.__collabmintWallTimer = handle;
}

// ---- Moderation helpers ----

const sourceOf = (t: ReportTargetType): ModerationItem["source"] =>
  t === "group_message"
    ? "groups"
    : t === "feedback_idea" || t === "feedback_comment"
      ? "feedback"
      : t === "profile"
        ? "directory_profile"
        : "wall";

function contentOf(m: ModRec): { body: string; attachments: WallAttachment[]; state: ModerationItem["contentState"]; postId?: string } {
  if (m.targetType === "wall_post") {
    const p = db().posts.get(m.targetId);
    if (!p) return { body: m.excerpt, attachments: [], state: "removed" };
    return { body: p.body, attachments: p.attachments, state: p.removed ? "removed" : "live", postId: p.id };
  }
  if (m.targetType === "wall_comment") {
    const c = db().comments.get(m.targetId);
    if (!c) return { body: m.excerpt, attachments: [], state: "removed" };
    return { body: c.body, attachments: c.attachment ? [c.attachment] : [], state: c.deleted ? "deleted" : "live", postId: c.postId };
  }
  return { body: m.excerpt, attachments: [], state: m.status === "removed" ? "removed" : "live" };
}

function itemOut(m: ModRec): ModerationItem {
  const content = contentOf(m);
  const categories = [...new Set(m.reports.map((r) => r.category))];
  return {
    id: m.id,
    source: m.source,
    targetType: m.targetType,
    targetId: m.targetId,
    excerpt: m.excerpt,
    author: ref(m.campId, m.authorId),
    reportCount: m.reports.length,
    categories,
    safety: categories.includes("safety"),
    firstReportedAt: new Date(Math.min(...m.reports.map((r) => r.createdAt))).toISOString(),
    status: m.status,
    contentState: content.state,
    postId: content.postId };
}

/**
 * Demo scenario (moderationCoord): the camp admin revokes this coordinator's moderation delegation right after their
 * first decision. Later calls get 403 and the open page hears `user.access` on `user:{id}`.
 */
const REVOKED_AFTER_FIRST_DECISION = new Set(["u_nadia"]);
function revokeAfterFirstDecision(campId: string, personId: string) {
  if (!REVOKED_AFTER_FIRST_DECISION.has(personId)) return;
  const m = store()
    .people.find((p) => p.id === personId)
    ?.memberships.find((x) => x.campId === campId);
  if (m?.coordinatorArea !== "moderation") return;
  delete m.coordinatorArea;
  emit(campId, {
    topic: `user:${personId}`,
    type: "user.access",
    occurredAt: new Date().toISOString(),
    data: { reason: "delegation_revoked" } });
}

const isOpen = (s: ModerationStatus) => s === "open" || s === "escalated";

function moderatorAccess(session: Session, campId: string) {
  const { person, access } = accessIn(session, campId);
  if (!can(access, "moderation.manage")) throw forbidden("Moderation is for camp admins and coordinators with moderation rights.");
  return { person, access, admin: hasRole(access, "camp_admin") };
}

function modIn(campId: string, itemId: string): ModRec {
  const m = db().moderation.get(itemId);
  if (!m || m.campId !== campId) throw notFound();
  return m;
}

function removeTarget(m: ModRec) {
  if (m.targetType === "wall_post") {
    const p = db().posts.get(m.targetId);
    if (p && !p.removed) {
      p.removed = true;
      fire(m.campId, "post.deleted", { postId: p.id });
    }
  } else if (m.targetType === "wall_comment") {
    const c = db().comments.get(m.targetId);
    if (c && !c.deleted) {
      c.deleted = true;
      c.version += 1;
      fire(m.campId, "comment.deleted", { postId: c.postId, commentId: c.id });
    }
  }
}

const reasonCheck = (reason: string) => {
  const r = reason.trim();
  if (r.length < 5 || r.length > 500)
    throw validation([{ field: "reason", code: "length", message: "Give a reason of at least 5 characters." }]);
  return r;
};

// ---- Adapter ----

export const wallMock: WallApi = {
  async wallPosts(session, campId, query) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const hidden = blockedBy(campId, person.id);
    const q = query.q?.trim().toLowerCase();
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const offset = Number(query.cursor ?? 0) || 0;
    const live = [...db().posts.values()].filter((p) => p.campId === campId && !p.removed && !hidden.has(p.authorId));
    const showPinned = !q && !query.kind;
    let list = live.filter((p) => !(showPinned && p.pinned));
    if (query.kind === "mine") list = list.filter((p) => p.authorId === person.id);
    else if (query.kind) list = list.filter((p) => p.kind === query.kind);
    if (q) {
      list = list.filter(
        (p) =>
          p.body.toLowerCase().includes(q) ||
          p.poll?.question.toLowerCase().includes(q) ||
          visibleComments(p.id, person.id, campId).some((c) => !c.deleted && c.body.toLowerCase().includes(q)),
      );
    }
    list.sort((a, b) => b.createdAt - a.createdAt);
    const page = list.slice(offset, offset + limit);
    const pinned = showPinned && offset === 0 ? live.filter((p) => p.pinned).sort((a, b) => b.pinnedAt - a.pinnedAt) : [];
    return {
      pinned: pinned.map((p) => postOut(p, person.id, moderator)),
      items: page.map((p) => postOut(p, person.id, moderator)),
      nextCursor: offset + limit < list.length ? String(offset + limit) : null };
  },

  async createWallPost(session, campId, input, idempotencyKey) {
    await delay();
    const { person, access, verified, moderator } = wallAccess(session, campId);
    requireVerified(verified);
    return idem(idempotencyKey && `${person.id}:${idempotencyKey}`, () => {
      if (input.kind === "announcement" && !can(access, "notices.send"))
        throw forbidden("Only camp admins and coordinators who send notices can post announcements.");
      const body = (input.body ?? "").trim();
      const attachments = attachmentsFrom(campId, input.attachmentUploadIds);
      const errors: { field: string; code: string; message: string }[] = [];
      if (body.length > 5000) errors.push({ field: "body", code: "too_long", message: "Keep posts under 5,000 characters." });
      let poll: PostRec["poll"];
      if (input.kind === "poll") {
        const p = input.poll;
        const options = (p?.options ?? []).map((o) => o.trim()).filter(Boolean);
        if (!p || !p.question.trim() || p.question.length > 300)
          errors.push({ field: "poll.question", code: "required", message: "Ask a question for your poll." });
        if (options.length < 2 || options.length > 10)
          errors.push({ field: "poll.options", code: "count", message: "Add at least two options." });
        else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
          errors.push({ field: "poll.options", code: "duplicate", message: "Each option must be different." });
        const closesAt = p?.closesAt ? Date.parse(p.closesAt) : undefined;
        if (closesAt !== undefined && (!Number.isFinite(closesAt) || closesAt <= Date.now() || closesAt > Date.now() + 90 * DAY))
          errors.push({ field: "poll.closesAt", code: "range", message: "Pick a closing time in the future." });
        if (p && errors.length === 0) {
          poll = {
            question: p.question.trim(),
            options: options.map((label, i) => ({ id: `opt_${db().seq + 1}_${i + 1}`, label })),
            multiple: p.multiple,
            anonymous: p.anonymous,
            closesAt,
            closed: false,
            votes: new Map() };
        }
      } else if (!body && attachments.length === 0) {
        errors.push({ field: "body", code: "required", message: "Write something or add a photo before posting." });
      }
      if (errors.length) throw validation(errors);
      if (input.eventId && !sharedEvent(campId, input.eventId))
        throw conflict("event_not_shareable", "That event can't be shared. It may not be published yet.");
      rateLimit(person.id);
      const state = db();
      state.seq += 1;
      const now = Date.now();
      const rec: PostRec = {
        id: `wp_new_${state.seq}`,
        campId,
        authorId: person.id,
        kind: input.kind,
        body,
        mentions: mentionIds(campId, input.mentions, person.id),
        attachments,
        poll,
        eventId: input.eventId,
        pinned: false,
        pinnedAt: 0,
        edited: false,
        reactions: new Map(),
        quietComments: 0,
        createdAt: now,
        updatedAt: now,
        version: 1,
        removed: false };
      state.posts.set(rec.id, rec);
      fire(campId, "post.created", { postId: rec.id, authorId: person.id, version: 1 }, person.name);
      return postOut(rec, person.id, moderator);
    });
  },

  async wallPost(session, campId, postId) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    return postOut(postIn(campId, postId, person.id), person.id, moderator);
  },

  async updateWallPost(session, campId, postId, input, ifMatch) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const p = postIn(campId, postId, person.id);
    if (p.authorId !== person.id) throw forbidden("Only the author can edit this post.");
    checkVersion(ifMatch, p.version);
    if (input.body !== undefined) {
      const body = input.body.trim();
      if (body.length > 5000) throw validation([{ field: "body", code: "too_long", message: "Keep posts under 5,000 characters." }]);
      if (!body && p.attachments.length === 0 && !p.poll)
        throw validation([{ field: "body", code: "required", message: "Write something or add a photo before posting." }]);
      p.body = body;
    }
    if (input.mentions) p.mentions = mentionIds(campId, input.mentions, person.id);
    if (input.attachmentUploadIds) p.attachments = [...p.attachments, ...attachmentsFrom(campId, input.attachmentUploadIds)].slice(0, 10);
    p.edited = true;
    p.version += 1;
    p.updatedAt = Date.now();
    fire(campId, "post.updated", { postId, version: p.version });
    return postOut(p, person.id, moderator);
  },

  async deleteWallPost(session, campId, postId, input, ifMatch) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const p = postIn(campId, postId, person.id);
    const mine = p.authorId === person.id;
    if (!mine && !moderator) throw forbidden("Only the author or a moderator can remove this post.");
    if (!mine && (input.reason ?? "").trim().length < 5)
      throw validation([{ field: "reason", code: "required", message: "Give a reason of at least 5 characters." }]);
    checkVersion(ifMatch, p.version);
    p.removed = true;
    p.pinned = false;
    fire(campId, "post.deleted", { postId });
  },

  async pinWallPost(session, campId, postId) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    if (!moderator) throw forbidden("Only moderators can pin posts.");
    const p = postIn(campId, postId, person.id);
    if (!p.pinned) {
      const pinned = [...db().posts.values()].filter((x) => x.campId === campId && x.pinned && !x.removed).length;
      if (pinned >= PIN_LIMIT) throw conflict("pin_limit", "Three posts are already pinned. Unpin one first.");
      p.pinned = true;
      p.pinnedAt = Date.now();
      p.version += 1;
      fire(campId, "post.pinned", { postId, version: p.version });
    }
    return postOut(p, person.id, moderator);
  },

  async unpinWallPost(session, campId, postId) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    if (!moderator) throw forbidden("Only moderators can unpin posts.");
    const p = postIn(campId, postId, person.id);
    if (p.pinned) {
      p.pinned = false;
      p.version += 1;
      fire(campId, "post.unpinned", { postId, version: p.version });
    }
    return postOut(p, person.id, moderator);
  },

  async reactToWallPost(session, campId, postId, reaction) {
    await delay();
    const { person, verified } = wallAccess(session, campId);
    requireVerified(verified);
    const key = parseReaction(reaction);
    const p = postIn(campId, postId, person.id);
    const set = p.reactions.get(key) ?? new Set<string>();
    set.add(person.id);
    p.reactions.set(key, set);
    fire(campId, "reaction.changed", { postId, reaction: key, count: set.size });
    return { reactions: reactionsOut(p.reactions, person.id) };
  },

  async unreactWallPost(session, campId, postId, reaction) {
    await delay();
    const { person } = wallAccess(session, campId);
    const key = parseReaction(reaction);
    const p = postIn(campId, postId, person.id);
    p.reactions.get(key)?.delete(person.id);
    fire(campId, "reaction.changed", { postId, reaction: key, count: p.reactions.get(key)?.size ?? 0 });
    return { reactions: reactionsOut(p.reactions, person.id) };
  },

  async voteWallPoll(session, campId, postId, optionIds) {
    await delay();
    const { person, verified } = wallAccess(session, campId);
    requireVerified(verified);
    const p = postIn(campId, postId, person.id);
    if (!p.poll) throw conflict("not_a_poll", "This post has no poll.");
    pollOut(p, person.id);
    if (p.poll.closed) throw conflict("poll_closed", "This poll closed before your vote was counted.");
    const ids = [...new Set(optionIds)];
    if (ids.length === 0 || ids.some((id) => !p.poll!.options.some((o) => o.id === id)))
      throw validation([{ field: "optionIds", code: "invalid", message: "Choose an option." }]);
    if (!p.poll.multiple && ids.length > 1) throw problem(422, "too_many_options", "Too many options", "This poll allows one choice.");
    p.poll.votes.set(person.id, ids);
    fire(campId, "poll.updated", { postId, totalVotes: p.poll.votes.size });
    return pollOut(p, person.id)!;
  },

  async closeWallPoll(session, campId, postId) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const p = postIn(campId, postId, person.id);
    if (!p.poll) throw conflict("not_a_poll", "This post has no poll.");
    if (p.authorId !== person.id && !moderator) throw forbidden("Only the author or a moderator can close this poll.");
    pollOut(p, person.id);
    if (p.poll.closed) throw conflict("already_closed", "This poll is already closed.");
    p.poll.closed = true;
    p.version += 1;
    fire(campId, "poll.updated", { postId, closed: true });
    return pollOut(p, person.id)!;
  },

  async markWallAnswer(session, campId, postId, commentId) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const p = postIn(campId, postId, person.id);
    if (p.authorId !== person.id) throw forbidden("Only the person who asked can mark an answer.");
    if (p.kind !== "question") throw conflict("not_a_question", "Only questions have answers.");
    const c = commentIn(campId, commentId, person.id);
    if (c.postId !== postId || c.parentId || c.deleted)
      throw validation([{ field: "commentId", code: "invalid", message: "Choose a comment on this question." }]);
    p.answerCommentId = commentId;
    p.version += 1;
    fire(campId, "post.updated", { postId, version: p.version });
    return postOut(p, person.id, moderator);
  },

  async unmarkWallAnswer(session, campId, postId) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const p = postIn(campId, postId, person.id);
    if (p.authorId !== person.id) throw forbidden("Only the person who asked can change the answer.");
    p.answerCommentId = undefined;
    p.version += 1;
    fire(campId, "post.updated", { postId, version: p.version });
    return postOut(p, person.id, moderator);
  },

  async wallComments(session, campId, postId, query) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    postIn(campId, postId, person.id);
    const top = visibleComments(postId, person.id, campId)
      .filter((c) => !c.parentId && (!c.deleted || repliesOf(c, person.id).length > 0))
      .sort((a, b) => a.createdAt - b.createdAt);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const offset = Number(query.cursor ?? 0) || 0;
    return {
      items: top.slice(offset, offset + limit).map((c) => commentOut(c, person.id, moderator, true)),
      nextCursor: offset + limit < top.length ? String(offset + limit) : null,
      total: top.length };
  },

  async wallCommentReplies(session, campId, commentId, query) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const c = commentIn(campId, commentId, person.id);
    const all = repliesOf(c, person.id);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const offset = Number(query.cursor ?? 0) || 0;
    return {
      items: all.slice(offset, offset + limit).map((r) => commentOut(r, person.id, moderator, false)),
      nextCursor: offset + limit < all.length ? String(offset + limit) : null };
  },

  async createWallComment(session, campId, postId, input, idempotencyKey) {
    await delay();
    const { person, verified, moderator } = wallAccess(session, campId);
    requireVerified(verified);
    return idem(idempotencyKey && `${person.id}:${idempotencyKey}`, () => {
      const p = db().posts.get(postId);
      if (!p || p.campId !== campId) throw notFound();
      if (p.removed) throw conflict("post_removed", "This post was removed, so you can't comment.");
      const body = (input.body ?? "").trim();
      const attachment = input.attachmentUploadId ? attachmentsFrom(campId, [input.attachmentUploadId])[0] : undefined;
      if (!body && !attachment) throw validation([{ field: "body", code: "required", message: "Write a comment first." }]);
      if (body.length > 2000) throw validation([{ field: "body", code: "too_long", message: "Keep comments under 2,000 characters." }]);
      let parentId: string | undefined;
      if (input.parentId) {
        const parent = commentIn(campId, input.parentId, person.id);
        if (parent.postId !== postId)
          throw validation([{ field: "parentId", code: "invalid", message: "Reply to a comment on this post." }]);
        parentId = parent.parentId ?? parent.id; // One level of replies (WALL-4).
      }
      rateLimit(person.id);
      const state = db();
      state.seq += 1;
      const rec: CommentRec = {
        id: `wc_new_${state.seq}`,
        campId,
        postId,
        parentId,
        authorId: person.id,
        body,
        mentions: mentionIds(campId, input.mentions, person.id),
        attachment,
        reactions: new Map(),
        edited: false,
        deleted: false,
        createdAt: Date.now(),
        version: 1 };
      state.comments.set(rec.id, rec);
      fire(campId, "comment.created", { postId, commentId: rec.id, parentId }, person.name);
      fire(campId, "comment.count", { postId, count: commentCount(p, person.id) });
      return commentOut(rec, person.id, moderator, true);
    });
  },

  async updateWallComment(session, campId, commentId, input, ifMatch) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const c = commentIn(campId, commentId, person.id);
    if (c.authorId !== person.id || c.deleted) throw forbidden("Only the author can edit this comment.");
    checkVersion(ifMatch, c.version);
    const body = input.body.trim();
    if (!body) throw validation([{ field: "body", code: "required", message: "Write a comment first." }]);
    if (body.length > 2000) throw validation([{ field: "body", code: "too_long", message: "Keep comments under 2,000 characters." }]);
    c.body = body;
    if (input.mentions) c.mentions = mentionIds(campId, input.mentions, person.id);
    c.edited = true;
    c.version += 1;
    fire(campId, "comment.updated", { postId: c.postId, commentId });
    return commentOut(c, person.id, moderator, true);
  },

  async deleteWallComment(session, campId, commentId, input, ifMatch) {
    await delay();
    const { person, moderator } = wallAccess(session, campId);
    const c = commentIn(campId, commentId, person.id);
    const mine = c.authorId === person.id;
    if (!mine && !moderator) throw forbidden("Only the author or a moderator can remove this comment.");
    if (!mine && (input.reason ?? "").trim().length < 5)
      throw validation([{ field: "reason", code: "required", message: "Give a reason of at least 5 characters." }]);
    checkVersion(ifMatch, c.version);
    c.deleted = true;
    c.version += 1;
    if (db().posts.get(c.postId)?.answerCommentId === c.id) db().posts.get(c.postId)!.answerCommentId = undefined;
    fire(campId, "comment.deleted", { postId: c.postId, commentId });
    fire(campId, "comment.count", { postId: c.postId });
  },

  async reactToWallComment(session, campId, commentId, reaction) {
    await delay();
    const { person, verified } = wallAccess(session, campId);
    requireVerified(verified);
    const key = parseReaction(reaction);
    const c = commentIn(campId, commentId, person.id);
    const set = c.reactions.get(key) ?? new Set<string>();
    set.add(person.id);
    c.reactions.set(key, set);
    fire(campId, "reaction.changed", { postId: c.postId, commentId, reaction: key, count: set.size });
    return { reactions: reactionsOut(c.reactions, person.id) };
  },

  async unreactWallComment(session, campId, commentId, reaction) {
    await delay();
    const { person } = wallAccess(session, campId);
    const key = parseReaction(reaction);
    const c = commentIn(campId, commentId, person.id);
    c.reactions.get(key)?.delete(person.id);
    fire(campId, "reaction.changed", { postId: c.postId, commentId, reaction: key, count: c.reactions.get(key)?.size ?? 0 });
    return { reactions: reactionsOut(c.reactions, person.id) };
  },

  async wallMentionCandidates(session, campId, q) {
    await delay();
    const { person } = wallAccess(session, campId);
    const needle = q.trim().toLowerCase();
    if (!needle) return { items: [] };
    const blockers = whoBlocked(campId, person.id);
    const hidden = blockedBy(campId, person.id);
    const items = wallMembers(campId)
      .filter((m) => m.id !== person.id && !blockers.has(m.id) && !hidden.has(m.id) && m.name.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 8)
      .map((m) => ({ id: m.id, name: m.name, houseNumber: m.houseNumber }));
    return { items };
  },

  async wallSharedEvent(session, campId, eventId) {
    await delay();
    wallAccess(session, campId);
    const e = sharedEvent(campId, eventId);
    if (!e) throw notFound();
    return {
      id: e.id,
      title: e.title,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      venue: e.venue,
      capacity: e.capacity || undefined,
      going: e.going,
      status: "published",
      official: e.official };
  },

  async reportContent(session, campId, input) {
    await delay();
    const { person } = accessIn(session, campId);
    const categories: ReportCategory[] = ["spam", "harassment", "inappropriate", "misinformation", "safety", "other"];
    const targets: ReportTargetType[] = ["wall_post", "wall_comment", "message", "group_message", "feedback_idea", "feedback_comment", "profile", "marketplace_listing"];
    if (!targets.includes(input.targetType) || !input.targetId)
      throw validation([{ field: "targetType", code: "invalid", message: "Choose what you're reporting." }]);
    if (!categories.includes(input.category)) throw validation([{ field: "category", code: "required", message: "Choose a reason" }]);
    const details = input.details?.trim() || undefined;
    if (details && details.length > 1000)
      throw validation([{ field: "details", code: "too_long", message: "Keep it under 1000 characters" }]);

    let authorId: string;
    let excerpt: string;
    if (input.targetType === "wall_post") {
      const p = postIn(campId, input.targetId, person.id);
      authorId = p.authorId;
      excerpt = p.body || p.poll?.question || "Post with attachments";
    } else if (input.targetType === "wall_comment") {
      const c = commentIn(campId, input.targetId, person.id);
      authorId = c.authorId;
      excerpt = c.body;
    } else if (input.targetType === "profile") {
      const m = memberOf(campId, input.targetId);
      if (!m || m.minor) throw notFound();
      authorId = m.id;
      excerpt = `Profile of ${m.name}`;
    } else {
      authorId = person.id === input.targetId ? person.id : "unknown";
      excerpt = `Reported ${input.targetType.replace("_", " ")}`;
    }
    if (authorId === person.id)
      throw validation([{ field: "targetId", code: "own_content", message: "You can't report your own content." }]);

    const state = db();
    let item = [...state.moderation.values()].find(
      (m) => m.campId === campId && m.targetType === input.targetType && m.targetId === input.targetId,
    );
    if (item?.reports.some((r) => r.reporterId === person.id)) {
      const noun = input.targetType === "wall_comment" ? "comment" : input.targetType === "profile" ? "profile" : "post";
      throw conflict("duplicate", `You've already reported this ${noun}.`);
    }
    if (!item) {
      state.seq += 1;
      item = {
        id: `mod_new_${state.seq}`,
        campId,
        source: sourceOf(input.targetType),
        targetType: input.targetType,
        targetId: input.targetId,
        authorId,
        excerpt: excerpt.slice(0, 280),
        reports: [],
        status: "open",
        history: [],
        version: 1,
        race: false };
      state.moderation.set(item.id, item);
    } else if (!isOpen(item.status)) {
      item.status = "open";
      item.version += 1;
    }
    item.reports.push({ reporterId: person.id, category: input.category, details, createdAt: Date.now() });
    state.seq += 1;
    return { id: `rep_${state.seq}` };
  },

  async myBlocks(session, campId) {
    await delay();
    const { person } = accessIn(session, campId);
    const entries = [...blocksOf(campId, person.id).entries()];
    return {
      items: entries.sort((a, b) => b[1] - a[1]).map(([id, at]) => ({ person: ref(campId, id), blockedAt: new Date(at).toISOString() })) };
  },

  async blockPerson(session, campId, personId) {
    await delay();
    const { person } = accessIn(session, campId);
    if (personId === person.id) throw problem(422, "cannot_block_self", "Can't block yourself", "You can't block yourself.");
    const target = memberOf(campId, personId);
    if (!target) throw notFound();
    if (blocksOf(campId, person.id).has(personId)) throw conflict("duplicate", `You've already blocked ${target.name}.`);
    addBlock(campId, person.id, personId);
  },

  async unblockPerson(session, campId, personId) {
    await delay();
    const { person } = accessIn(session, campId);
    removeBlock(campId, person.id, personId);
  },

  async moderationItems(session, campId, query) {
    await delay();
    moderatorAccess(session, campId);
    const all = [...db().moderation.values()].filter((m) => m.campId === campId);
    const counts = { open: all.filter((m) => isOpen(m.status)).length, resolved: all.filter((m) => !isOpen(m.status)).length };
    const wantOpen = (query.status ?? "open") === "open";
    let list = all.filter((m) => isOpen(m.status) === wantOpen).map(itemOut);
    if (query.source) list = list.filter((m) => m.source === query.source);
    if (query.category) list = list.filter((m) => m.categories.includes(query.category!));
    if (query.safety) list = list.filter((m) => m.safety);
    const sort = query.sort ?? "-reportCount";
    list.sort((a, b) =>
      sort === "-reportCount"
        ? b.reportCount - a.reportCount || a.firstReportedAt.localeCompare(b.firstReportedAt)
        : sort === "firstReportedAt"
          ? a.firstReportedAt.localeCompare(b.firstReportedAt)
          : b.firstReportedAt.localeCompare(a.firstReportedAt),
    );
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const page = Math.max(query.page ?? 1, 1);
    return { items: list.slice((page - 1) * limit, page * limit), page, total: list.length, counts };
  },

  async moderationItem(session, campId, itemId) {
    await delay();
    const { access, admin } = moderatorAccess(session, campId);
    const m = modIn(campId, itemId);
    const content = contentOf(m);
    const detail: ModerationDetail = {
      ...itemOut(m),
      content: { body: content.body, attachments: content.attachments },
      reports: m.reports
        .slice()
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((r) => ({
          reporter: ref(campId, r.reporterId),
          category: r.category,
          details: r.details,
          createdAt: new Date(r.createdAt).toISOString() })),
      history: m.history,
      version: m.version,
      viewer: { canEscalate: !admin && hasRole(access, "coordinator"), canReopen: admin } };
    return detail;
  },

  async decideModerationItem(session, campId, itemId, input, ifMatch) {
    await delay();
    const { person, access, admin } = moderatorAccess(session, campId);
    const m = modIn(campId, itemId);
    const reason = reasonCheck(input.reason ?? "");
    if (!["keep", "remove", "escalate"].includes(input.action))
      throw validation([{ field: "action", code: "required", message: "Choose what to do with this content." }]);
    if (input.action === "escalate" && (admin || !hasRole(access, "coordinator")))
      throw forbidden("Only coordinators escalate to the camp admin.");
    if (m.race && m.status === "open") {
      // Another moderator got there first.
      m.race = false;
      m.status = "kept";
      m.version += 1;
      m.history.push({
        id: `${m.id}_h${m.history.length + 1}`,
        actor: ref(campId, "u_samir"),
        action: "kept",
        reason: "Free items are fine on the wall.",
        at: new Date(Date.now() - 2 * MIN).toISOString() });
    }
    if (!isOpen(m.status) || (m.status === "escalated" && !admin)) {
      const last = m.history.at(-1);
      throw conflict("already_decided", `${last?.actor.name ?? "Another moderator"} already decided this report.`, {
        by: last?.actor.name,
        at: last?.at });
    }
    checkVersion(ifMatch, m.version);
    const action = input.action === "keep" ? "kept" : input.action === "remove" ? "removed" : "escalated";
    if (action === "removed") removeTarget(m);
    m.status = action;
    m.version += 1;
    m.history.push({ id: `${m.id}_h${m.history.length + 1}`, actor: ref(campId, person.id), action, reason, at: new Date().toISOString() });
    revokeAfterFirstDecision(campId, person.id);
    return { item: itemOut(m), history: m.history };
  },

  async reopenModerationItem(session, campId, itemId, reasonText) {
    await delay();
    const { person, admin } = moderatorAccess(session, campId);
    if (!admin) throw forbidden("Only camp admins can reopen a report.");
    const m = modIn(campId, itemId);
    if (isOpen(m.status)) throw conflict("already_open", "This report is already open.");
    const reason = reasonCheck(reasonText ?? "");
    m.status = "open";
    m.version += 1;
    m.history.push({
      id: `${m.id}_h${m.history.length + 1}`,
      actor: ref(campId, person.id),
      action: "reopened",
      reason,
      at: new Date().toISOString() });
    return { item: itemOut(m), history: m.history };
  } };
