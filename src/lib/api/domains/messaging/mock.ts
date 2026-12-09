import "server-only";
import { extraPeople } from "@/demo-data/directory";
import { graceScript, incomingLines, messagingMinors, seedBlocks, seedChannels, seedConversations, seedMessages } from "@/demo-data/messaging";
import { hasRole, can } from "@/lib/permissions/access";
import { conflict, forbidden, notFound, problem } from "../../errors";
import {
  DAY,
  MIN,
  attachmentsFrom,
  checkBody,
  householdOf,
  houseNumber,
  idem,
  isMinor,
  nextId,
  personName,
  previewOf,
  ref,
  seedAttachment,
  throttle,
  toReactions,
  toThread,
  toggle,
  versionOf,
  type MsgRec,
} from "../../mock/chat";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { addBlock, blockedBy, hasBlocked } from "../../mock/blocks";
import { emit, store } from "../../mock/store";
import { groupInboxRows } from "../groups/mock";
import { privacyOf } from "../privacy/mock";
import type { MessagingApi } from "./contract";
import type { Announcement, Channel, Conversation, InboxRow, InboxTab, NotificationLevel, Recipient } from "./types";

type Session = Parameters<typeof accessIn>[0];
type Pref = { level: NotificationLevel; mutedUntil?: number; pinned: boolean; lastReadId?: string; unread?: boolean };
type ConvRec = {
  id: string;
  campId: string;
  kind: "direct" | "group" | "channel";
  title?: string;
  memberIds: string[];
  ownerId?: string;
  prefs: Map<string, Pref>;
  joinedAt: Map<string, number>;
  version: number;
};
type ChanRec = Omit<Channel, "joined" | "unread" | "archived" | "postingLabel"> & {
  campId: string;
  postersLabel: string;
  joinedIds: Set<string>;
  archivedAt?: number;
  pinnedMessageId?: string;
};

const GROUP_CAP = 50;
const TICK_MS = 20_000;

const db = defineDomainStore("messaging", () => {
  const now = Date.now();
  const convs = new Map<string, ConvRec>();
  const messages = new Map<string, MsgRec[]>();
  for (const c of seedConversations) {
    convs.set(c.id, {
      id: c.id,
      campId: c.campId,
      kind: c.kind,
      title: c.title,
      memberIds: [...c.memberIds],
      ownerId: c.ownerId,
      prefs: new Map(),
      joinedAt: new Map(c.memberIds.map((m) => [m, 0])),
      version: 1,
    });
    messages.set(c.id, []);
  }
  // The long direct conversation: the script cycled into 120 messages over three days.
  const grace = messages.get("cv_grace")!;
  for (let i = 0; i < 120; i++) {
    const line = graceScript[i % graceScript.length]!;
    grace.push({
      id: `cv_grace_m${i}`,
      threadId: "cv_grace",
      authorId: line.from,
      body: line.body,
      sentAt: now - 3 * DAY + i * 35 * MIN,
      deleted: i === 30,
      editedAt: i === 12 ? now - 3 * DAY + i * 35 * MIN + 2 * MIN : undefined,
      replyToId: i % 17 === 5 ? `cv_grace_m${i - 1}` : undefined,
      reactions: toReactions(i % 9 === 0 ? { "👍": [line.from === "u_noor" ? "u_grace" : "u_noor"] } : {}),
      attachments:
        i === 50
          ? [seedAttachment(`att_g${i}`, { name: "playground.jpg", kind: "image", size: 520_000, label: "The new playground" }, 2)]
          : i === 80
            ? [seedAttachment(`att_g${i}`, { name: "swim-timetable.pdf", kind: "file", size: 96_000 })]
            : [],
      mentions: [],
      version: 1,
    });
  }
  const counters = new Map<string, number>();
  for (const m of seedMessages) {
    const list = messages.get(m.conversationId);
    if (!list) continue;
    const n = counters.get(m.conversationId) ?? 0;
    counters.set(m.conversationId, n + 1);
    const id = `${m.conversationId}_m${n}`;
    list.push({
      id,
      threadId: m.conversationId,
      authorId: m.authorId,
      body: m.body,
      sentAt: now - m.minutesAgo * MIN,
      editedAt: m.edited ? now - m.minutesAgo * MIN + MIN : undefined,
      deleted: Boolean(m.deleted),
      replyToId: m.replyToIndex !== undefined ? `${m.conversationId}_m${m.replyToIndex}` : undefined,
      reactions: toReactions(m.reactions),
      attachments: (m.attachments ?? []).map((a, i) => seedAttachment(`${id}_a${i}`, a, i + n)),
      mentions: m.mentions ?? [],
      announcement: m.announcement,
      version: 1,
    });
  }
  for (const c of seedConversations) {
    const conv = convs.get(c.id)!;
    for (const [pid, p] of Object.entries(c.prefs ?? {})) {
      conv.prefs.set(pid, {
        level: p.level ?? "all",
        mutedUntil: p.mutedForMinutes ? now + p.mutedForMinutes * MIN : undefined,
        pinned: Boolean(p.pinned),
        lastReadId: p.lastReadIndex !== undefined ? messages.get(c.id)?.[p.lastReadIndex]?.id : undefined,
      });
    }
  }
  const channels = new Map<string, ChanRec>();
  for (const ch of seedChannels) {
    const list = messages.get(ch.conversationId) ?? [];
    channels.set(ch.id, {
      id: ch.id,
      campId: ch.campId,
      conversationId: ch.conversationId,
      name: ch.name,
      description: ch.description,
      audience: ch.audience,
      posting: ch.posting,
      postersLabel: ch.postersLabel,
      required: ch.required,
      joinedIds: new Set(ch.joinedIds),
      archivedAt: ch.archivedMinutesAgo ? now - ch.archivedMinutesAgo * MIN : undefined,
      pinnedMessageId: ch.pinnedAnnouncementIndex !== undefined ? list[ch.pinnedAnnouncementIndex]?.id : undefined,
      version: 1,
    });
  }
  for (const b of seedBlocks) addBlock(b.campId, b.by, b.target);
  return { convs, messages, channels, lastTick: now, ticks: 0, convSeq: 0 };
});

// ---- Rules ----

function viewer(session: Session, campId: string) {
  const { person, access } = accessIn(session, campId);
  return { me: person.id, access };
}

const managerOf = (access: ReturnType<typeof viewer>["access"]) => hasRole(access, "camp_admin") || (hasRole(access, "coordinator") && can(access, "notices.send"));

function channelOf(conv: ConvRec) {
  return [...db().channels.values()].find((c) => c.conversationId === conv.id);
}

function inAudience(ch: ChanRec, campId: string, me: string, access: ReturnType<typeof viewer>["access"]) {
  const a = ch.audience;
  if (a.kind === "all") return true;
  if (a.kind === "residents") return hasRole(access, "resident");
  if (a.kind === "committee") return Boolean(store().committees.find((c) => c.id === a.committeeId)?.memberIds.includes(me));
  if (a.kind === "households") return (a.householdIds ?? []).includes(householdOf(campId, me) ?? "");
  return hasRole(access, a.role ?? "");
}

const channelJoined = (ch: ChanRec, me: string) => ch.required || ch.joinedIds.has(me);

/** The conversation if the caller may read it, else 404 (existence never confirmed). */
function readable(session: Session, campId: string, id: string) {
  const v = viewer(session, campId);
  const conv = db().convs.get(id);
  if (!conv || conv.campId !== campId) throw notFound();
  if (conv.kind === "channel") {
    const ch = channelOf(conv);
    if (!ch || !inAudience(ch, campId, v.me, v.access)) throw notFound();
    return { ...v, conv, ch };
  }
  if (!conv.memberIds.includes(v.me)) throw notFound();
  return { ...v, conv, ch: undefined };
}

function prefOf(conv: ConvRec, me: string): Pref {
  const p = conv.prefs.get(me) ?? { level: "all" as NotificationLevel, pinned: false };
  if (p.mutedUntil && p.mutedUntil < Date.now()) return { ...p, level: "all", mutedUntil: undefined };
  return p;
}

function visibleMessages(conv: ConvRec, me: string) {
  const from = conv.joinedAt.get(me) ?? 0;
  return (db().messages.get(conv.id) ?? []).filter((m) => m.sentAt >= from);
}

function unreadCount(conv: ConvRec, me: string) {
  const list = visibleMessages(conv, me);
  const pref = prefOf(conv, me);
  if (pref.unread) return Math.max(1, list.length ? 1 : 0);
  const idx = pref.lastReadId ? list.findIndex((m) => m.id === pref.lastReadId) : -1;
  return list.slice(idx + 1).filter((m) => m.authorId !== me && !m.deleted).length;
}

function titleOf(conv: ConvRec, me: string) {
  if (conv.title) return conv.title;
  const others = conv.memberIds.filter((id) => id !== me).map(personName);
  return others.join(", ") || "Just you";
}

function postBlock(conv: ConvRec, ch: ChanRec | undefined, me: string, access: ReturnType<typeof viewer>["access"]) {
  if (ch) {
    if (ch.archivedAt) return { reason: "archived" as const };
    if (ch.posting === "managers" && !managerOf(access)) return { reason: "read_only" as const };
    return null;
  }
  if (!conv.memberIds.includes(me)) return { reason: "removed" as const };
  if (conv.kind === "direct") {
    const other = conv.memberIds.find((id) => id !== me)!;
    if (hasBlocked(conv.campId, me, other)) return { reason: "blocked_by_me" as const, person: ref(other) };
    if (hasBlocked(conv.campId, other, me)) return { reason: "blocked_me" as const };
    if (isMinor(other) && householdOf(conv.campId, other) !== householdOf(conv.campId, me)) return { reason: "restricted" as const };
  }
  return null;
}

/** Recipient rules: privacy setting, blocks, staff links and age rules (MSG business rules 4–6). */
function recipientFor(campId: string, me: string, access: ReturnType<typeof viewer>["access"], id: string): Recipient | null {
  if (id === me) return null;
  if (hasBlocked(campId, me, id) || hasBlocked(campId, id, me)) return null;
  const myHh = householdOf(campId, me);
  const theirHh = householdOf(campId, id);
  const sameHousehold = Boolean(myHh) && myHh === theirHh;
  if (isMinor(id) && !sameHousehold) return null;
  const core = store().people.find((p) => p.id === id);
  const membership = core?.memberships.find((m) => m.campId === campId);
  const extra = extraPeople.find((p) => p.id === id);
  if (!membership && !(extra && campId === "camp_alder") && !messagingMinors.some((m) => m.id === id && m.campId === campId)) return null;
  if (membership?.roles.includes("maintenance_crew")) return null;
  const staffFor = membership?.employerHouseholdIds;
  if (membership?.roles.includes("household_staff") && !(myHh && staffFor?.includes(myHh))) return null;
  if (hasRole(access, "household_staff")) {
    const employers = access.permissions.filter((g) => g.key === "household.staff").map((g) => (g.scope as { id?: string }).id);
    if (!employers.includes(theirHh)) return null;
  }
  const existing = [...db().convs.values()].find((c) => c.campId === campId && c.kind === "direct" && c.memberIds.includes(me) && c.memberIds.includes(id));
  const audience = extra?.messageAudience ?? privacyOf(campId, id).messageAudience;
  const shares =
    sameHousehold ||
    Boolean(existing) ||
    store().committees.some((c) => c.campId === campId && c.memberIds.includes(me) && c.memberIds.includes(id)) ||
    store().groups.some((g) => g.campId === campId && g.memberIds.includes(me) && g.memberIds.includes(id)) ||
    Boolean(staffFor && myHh && staffFor.includes(myHh));
  const staffCaller = hasRole(access, "camp_admin") || hasRole(access, "coordinator");
  const available = audience === "everyone" || (audience === "groups" && shares) || staffCaller || sameHousehold;
  const label = membership?.roles.includes("household_staff")
    ? "Household staff"
    : membership?.roles.includes("committee_chair")
      ? "Committee chair"
      : membership?.roles.includes("camp_admin")
        ? "Camp admin"
        : undefined;
  return {
    id,
    name: personName(id),
    houseNumber: houseNumber(campId, id),
    label,
    available,
    reason: available ? undefined : "Not accepting new messages",
    existingConversationId: existing?.id,
  };
}

function allCandidates(campId: string) {
  const core = store().people.filter((p) => p.memberships.some((m) => m.campId === campId)).map((p) => p.id);
  const extra = campId === "camp_alder" ? extraPeople.map((p) => p.id) : [];
  const minors = messagingMinors.filter((m) => m.campId === campId).map((m) => m.id);
  return [...new Set([...core, ...extra, ...minors])];
}

/** Simulated incoming message in the long conversation, at most every 20 seconds while someone reads. */
function tick(campId: string) {
  const d = db();
  const now = Date.now();
  if (campId !== "camp_alder" || now - d.lastTick < TICK_MS || d.ticks >= 30) return;
  d.lastTick = now;
  const list = d.messages.get("cv_grace")!;
  const msg: MsgRec = {
    id: nextId("msg"),
    threadId: "cv_grace",
    authorId: "u_grace",
    body: incomingLines[d.ticks % incomingLines.length]!,
    sentAt: now,
    deleted: false,
    reactions: new Map(),
    attachments: [],
    mentions: [],
    version: 1,
  };
  d.ticks++;
  list.push(msg);
  emit(campId, { topic: "conversation:cv_grace", type: "message.created", occurredAt: new Date(now).toISOString(), actor: "u_grace", data: { conversationId: "cv_grace", messageId: msg.id } });
}

function toChannel(ch: ChanRec, me: string): Channel {
  const conv = db().convs.get(ch.conversationId)!;
  return {
    id: ch.id,
    conversationId: ch.conversationId,
    name: ch.name,
    description: ch.description,
    audience: ch.audience,
    posting: ch.posting,
    postingLabel: ch.posting === "managers" ? `Only ${ch.postersLabel} post` : "Everyone can post",
    required: ch.required,
    joined: channelJoined(ch, me),
    unread: channelJoined(ch, me) ? unreadCount(conv, me) : 0,
    archived: Boolean(ch.archivedAt),
    version: ch.version,
  };
}

function find(conv: ConvRec, id: string) {
  const m = db().messages.get(conv.id)?.find((x) => x.id === id);
  if (!m) throw notFound();
  return m;
}

function notify(conv: ConvRec, type: string, actor: string, data: Record<string, unknown>) {
  emit(conv.campId, { topic: `conversation:${conv.id}`, type, occurredAt: new Date().toISOString(), actor, data: { conversationId: conv.id, ...data } });
}

// ---- Adapter ----

export const messagingMock: MessagingApi = {
  async inbox(session, campId, query) {
    await delay();
    const { me, access } = viewer(session, campId);
    tick(campId);
    const blocked = blockedBy(campId, me);
    const rows: InboxRow[] = [];
    for (const conv of db().convs.values()) {
      if (conv.campId !== campId) continue;
      let ch: ChanRec | undefined;
      if (conv.kind === "channel") {
        ch = channelOf(conv);
        if (!ch || !inAudience(ch, campId, me, access) || !channelJoined(ch, me)) continue;
      } else if (!conv.memberIds.includes(me)) continue;
      const list = visibleMessages(conv, me);
      const last = list.at(-1);
      if (conv.kind !== "channel" && !last) continue;
      const pref = prefOf(conv, me);
      const unread = unreadCount(conv, me);
      const idx = pref.lastReadId ? list.findIndex((m) => m.id === pref.lastReadId) : -1;
      rows.push({
        id: conv.id,
        kind: conv.kind,
        title: ch?.name ?? titleOf(conv, me),
        members: conv.memberIds.filter((id) => id !== me).slice(0, 3).map(ref),
        preview: last && blocked.has(last.authorId) ? "Message from someone you blocked" : previewOf(last, me),
        lastAt: new Date(last?.sentAt ?? 0).toISOString(),
        unread,
        mentioned: list.slice(idx + 1).some((m) => m.mentions.includes(me)),
        level: pref.level,
        mutedUntil: pref.mutedUntil ? new Date(pref.mutedUntil).toISOString() : undefined,
        pinned: pref.pinned,
      });
    }
    rows.push(...groupInboxRows(campId, me));
    const q = query.q?.trim().toLowerCase();
    const matches = (r: InboxRow) => !q || r.title.toLowerCase().includes(q) || r.members.some((m) => m.name.toLowerCase().includes(q));
    const tabOf = (r: InboxRow): InboxTab => (r.kind === "direct" ? "direct" : r.kind === "channel" ? "channels" : "groups");
    const unreadByTab: Record<InboxTab, number> = { all: 0, direct: 0, groups: 0, channels: 0 };
    for (const r of rows) {
      if (r.level === "muted") continue;
      unreadByTab.all += r.unread;
      unreadByTab[tabOf(r)] += r.unread;
    }
    const filtered = rows
      .filter((r) => matches(r) && (!query.tab || query.tab === "all" || tabOf(r) === query.tab))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastAt.localeCompare(a.lastAt));
    const start = Number(query.cursor ?? 0);
    const page = filtered.slice(start, start + 30);
    return { items: page, nextCursor: start + 30 < filtered.length ? String(start + 30) : undefined, unreadByTab };
  },

  async markConversationRead(session, campId, id, input) {
    const { me, conv } = readable(session, campId, id);
    const pref = prefOf(conv, me);
    const last = visibleMessages(conv, me).at(-1);
    conv.prefs.set(me, input.unread ? { ...pref, unread: true } : { ...pref, unread: false, lastReadId: input.lastReadMessageId ?? last?.id });
    notify(conv, "read.updated", me, { userId: me });
  },

  async setConversationPreferences(session, campId, id, input) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    const pref = prefOf(conv, me);
    conv.prefs.set(me, {
      ...pref,
      pinned: input.pinned ?? pref.pinned,
      level: input.level ?? pref.level,
      mutedUntil: input.mutedUntil === null ? undefined : input.mutedUntil ? Date.parse(input.mutedUntil) : input.level && input.level !== "muted" ? undefined : pref.mutedUntil,
    });
  },

  async conversation(session, campId, id) {
    await delay();
    const { me, access, conv, ch } = readable(session, campId, id);
    tick(campId);
    const pref = prefOf(conv, me);
    const block = postBlock(conv, ch, me, access);
    const pinned = ch?.pinnedMessageId ? db().messages.get(conv.id)?.find((m) => m.id === ch.pinnedMessageId && !m.deleted) : undefined;
    const other = conv.kind === "direct" ? conv.memberIds.find((x) => x !== me) : undefined;
    const blocked = blockedBy(campId, me);
    const result: Conversation = {
      id: conv.id,
      kind: conv.kind,
      title: ch?.name ?? titleOf(conv, me),
      caption: ch ? ch.audience.label : other ? (houseNumber(campId, other) ? `House ${houseNumber(campId, other)}` : undefined) : `${conv.memberIds.length} people`,
      members: ch ? [] : conv.memberIds.map((m) => ({ ...ref(m), role: m === conv.ownerId ? "owner" : "member", houseNumber: houseNumber(campId, m) })),
      myRole: conv.ownerId === me ? "owner" : "member",
      level: pref.level,
      mutedUntil: pref.mutedUntil ? new Date(pref.mutedUntil).toISOString() : undefined,
      pinned: pref.pinned,
      required: Boolean(ch?.required),
      channelId: ch?.id,
      canPost: !block,
      postBlock: block?.reason,
      blockedPerson: block && "person" in block ? block.person : undefined,
      postersLabel: ch?.postersLabel,
      canAnnounce: Boolean(ch) && managerOf(access) && !ch?.archivedAt,
      canUrgent: Boolean(ch) && hasRole(access, "camp_admin"),
      pinnedAnnouncement: pinned ? toThread(pinned, me, (x) => find(conv, x), blocked) : undefined,
      lastReadId: pref.lastReadId,
      version: conv.version,
    };
    return result;
  },

  async renameConversation(session, campId, id, title, ifMatch) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    if (conv.kind !== "group" || conv.ownerId !== me) throw forbidden("Only the person who started this conversation can rename it.");
    if (versionOf(ifMatch) !== String(conv.version)) throw problem(412, "version_mismatch", "Changed elsewhere", "This conversation changed. Try again.");
    if (title.length > 80) throw problem(422, "validation_failed", "Check the title", "Keep the title under 80 characters.");
    conv.title = title.trim() || undefined;
    conv.version++;
    notify(conv, "conversation.updated", me, {});
    return messagingMock.conversation(session, campId, id);
  },

  async conversationMessages(session, campId, id, query) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    const list = visibleMessages(conv, me);
    const limit = Math.min(query.limit ?? 50, 100);
    let end = list.length;
    if (query.before) end = Math.max(0, list.findIndex((m) => m.id === query.before));
    if (query.around) {
      const at = list.findIndex((m) => m.id === query.around);
      if (at >= 0) end = Math.min(list.length, at + Math.floor(limit / 2));
    }
    const slice = list.slice(Math.max(0, end - limit), end);
    const blocked = blockedBy(campId, me);
    const lastOwn = [...list].reverse().find((m) => m.authorId === me && !m.deleted);
    let seen: { messageId: string; count: number; names: string[] } | null = null;
    if (lastOwn && conv.kind !== "channel") {
      const ownIdx = list.indexOf(lastOwn);
      const readers = conv.memberIds.filter((m) => {
        if (m === me) return false;
        const p = conv.prefs.get(m);
        const idx = p?.lastReadId ? list.findIndex((x) => x.id === p.lastReadId) : list.findIndex((x, i) => i > ownIdx && x.authorId === m);
        return idx >= ownIdx || (!p && list.slice(ownIdx).some((x) => x.authorId === m));
      });
      if (readers.length) seen = { messageId: lastOwn.id, count: readers.length, names: readers.map(personName) };
    }
    return { items: slice.map((m) => toThread(m, me, (x) => list.find((y) => y.id === x), blocked)), hasBefore: end - limit > 0, seen };
  },

  async sendMessage(session, campId, id, input, key) {
    await delay();
    const { me, access, conv, ch } = readable(session, campId, id);
    return idem(`${me}:${key}`, () => {
      const block = postBlock(conv, ch, me, access);
      if (input.announcement) {
        if (!ch || !managerOf(access)) throw forbidden("Only channel managers can post announcements.");
        if (input.announcement === "urgent" && !hasRole(access, "camp_admin")) throw forbidden("Only camp admins can mark announcements as urgent.");
      } else if (block) {
        throw problem(403, block.reason === "removed" ? "not_member" : "cannot_post", "Can't send", "You can't send messages in this conversation.");
      }
      checkBody(input, false);
      throttle(me);
      const msg: MsgRec = {
        id: nextId("msg"),
        threadId: conv.id,
        authorId: me,
        body: input.body,
        sentAt: Date.now(),
        deleted: false,
        replyToId: input.replyToId,
        reactions: new Map(),
        attachments: attachmentsFrom(input.attachments),
        mentions: input.mentions ?? [],
        announcement: input.announcement ?? (ch ? "normal" : undefined),
        version: 1,
      };
      db().messages.get(conv.id)!.push(msg);
      conv.prefs.set(me, { ...prefOf(conv, me), lastReadId: msg.id, unread: false });
      notify(conv, "message.created", me, { messageId: msg.id });
      if (ch) emit(campId, { topic: "user:notifications", type: "announcement.created", occurredAt: new Date().toISOString(), actor: me, data: { conversationId: conv.id, messageId: msg.id } });
      return toThread(msg, me, (x) => find(conv, x), new Set());
    });
  },

  async editMessage(session, campId, id, messageId, body, ifMatch) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    const m = find(conv, messageId);
    if (m.authorId !== me || m.deleted) throw forbidden("You can only edit your own messages.");
    if (versionOf(ifMatch) !== String(m.version)) throw problem(412, "version_mismatch", "Changed elsewhere", "This message changed. Try editing again.");
    checkBody({ body }, false);
    m.body = body;
    m.editedAt = Date.now();
    m.version++;
    notify(conv, "message.updated", me, { messageId });
    return toThread(m, me, (x) => find(conv, x), new Set());
  },

  async deleteMessage(session, campId, id, messageId) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    const m = find(conv, messageId);
    if (m.authorId !== me) throw forbidden("You can only delete your own messages.");
    m.deleted = true;
    m.version++;
    notify(conv, "message.deleted", me, { messageId });
  },

  async toggleReaction(session, campId, id, messageId, emoji, on) {
    const { me, conv } = readable(session, campId, id);
    const m = find(conv, messageId);
    if (m.deleted) throw conflict("message_deleted", "This message was deleted.");
    toggle(m, me, emoji, on);
    notify(conv, "reaction.changed", me, { messageId });
    return toThread(m, me, (x) => find(conv, x), blockedBy(campId, me));
  },

  async searchConversation(session, campId, id, q) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    const needle = q.trim().toLowerCase();
    const list = visibleMessages(conv, me);
    const hits = needle ? list.filter((m) => !m.deleted && m.body.toLowerCase().includes(needle)).slice(-30).reverse() : [];
    return { items: hits.map((m) => toThread(m, me, (x) => list.find((y) => y.id === x), blockedBy(campId, me))) };
  },

  async conversationFiles(session, campId, id) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    const items = visibleMessages(conv, me)
      .filter((m) => !m.deleted)
      .flatMap((m) => m.attachments.map((attachment) => ({ messageId: m.id, attachment, sentAt: new Date(m.sentAt).toISOString(), author: ref(m.authorId) })))
      .reverse();
    return { items };
  },

  async addConversationMembers(session, campId, id, userIds) {
    await delay();
    const { me, access, conv } = readable(session, campId, id);
    if (conv.kind !== "group" || conv.ownerId !== me) throw forbidden("Only the person who started this conversation can add people.");
    const fresh = userIds.filter((u) => !conv.memberIds.includes(u));
    if (conv.memberIds.length + fresh.length > GROUP_CAP) throw conflict("capacity_reached", "Group conversations can have up to 50 people.");
    const added: string[] = [];
    const rejected: { id: string; name: string; code: "recipient_unavailable" | "minor_restricted" }[] = [];
    for (const u of fresh) {
      if (isMinor(u) && householdOf(campId, u) !== householdOf(campId, me)) {
        rejected.push({ id: u, name: personName(u), code: "minor_restricted" });
        continue;
      }
      const r = recipientFor(campId, me, access, u);
      if (!r?.available) {
        rejected.push({ id: u, name: personName(u), code: "recipient_unavailable" });
        continue;
      }
      conv.memberIds.push(u);
      conv.joinedAt.set(u, Date.now());
      added.push(u);
      notify(conv, "member.added", me, { userId: u });
    }
    return { added, rejected };
  },

  async removeConversationMember(session, campId, id, userId) {
    await delay();
    const { me, conv } = readable(session, campId, id);
    if (conv.kind !== "group" || conv.ownerId !== me || userId === me) throw forbidden("Only the person who started this conversation can remove people.");
    conv.memberIds = conv.memberIds.filter((m) => m !== userId);
    notify(conv, "member.removed", me, { userId });
  },

  async leaveConversation(session, campId, id) {
    await delay();
    const { me, conv, ch } = readable(session, campId, id);
    if (ch) {
      if (ch.required) throw conflict("required_channel", "You can't leave a required channel. Mute it instead.");
      ch.joinedIds.delete(me);
      return;
    }
    if (conv.kind === "direct") throw forbidden("You can't leave a direct conversation.");
    conv.memberIds = conv.memberIds.filter((m) => m !== me);
    if (conv.ownerId === me) conv.ownerId = conv.memberIds[0];
    notify(conv, "member.removed", me, { userId: me });
  },

  async recipients(session, campId, q) {
    await delay();
    const { me, access } = viewer(session, campId);
    const needle = q.trim().toLowerCase();
    const items = allCandidates(campId)
      .map((id) => recipientFor(campId, me, access, id))
      .filter((r): r is Recipient => Boolean(r) && (!needle || r!.name.toLowerCase().includes(needle)))
      .sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name))
      .slice(0, 25);
    return { items, householdOnly: false };
  },

  async createConversation(session, campId, input, key) {
    await delay();
    const { me, access } = viewer(session, campId);
    return idem(`${me}:${key}`, () => {
      const ids = [...new Set(input.recipientIds)].filter((x) => x !== me);
      if (!ids.length) throw problem(422, "validation_failed", "Check the recipients", "Add at least one person.");
      if (ids.length > GROUP_CAP - 1) throw conflict("capacity_reached", "Group conversations can have up to 50 people.");
      const bad = ids.map((u) => ({ u, r: recipientFor(campId, me, access, u) })).filter((x) => !x.r?.available);
      if (bad.length) {
        const minor = bad.some((x) => isMinor(x.u));
        throw problem(403, minor ? "minor_restricted" : "recipient_unavailable", "Can't message", `${bad.map((x) => personName(x.u)).join(", ")} can't receive messages from you. Remove them to continue.`, {
          current: { ids: bad.map((x) => x.u) },
        });
      }
      checkBody(input.firstMessage, false);
      throttle(me);
      const d = db();
      let conv = ids.length === 1 ? [...d.convs.values()].find((c) => c.campId === campId && c.kind === "direct" && c.memberIds.includes(me) && c.memberIds.includes(ids[0]!)) : undefined;
      if (!conv) {
        conv = {
          id: `cv_new${++d.convSeq}_${Date.now().toString(36)}`,
          campId,
          kind: ids.length === 1 ? "direct" : "group",
          title: ids.length > 1 ? input.title?.trim() || undefined : undefined,
          memberIds: [me, ...ids],
          ownerId: ids.length > 1 ? me : undefined,
          prefs: new Map(),
          joinedAt: new Map([me, ...ids].map((m) => [m, 0])),
          version: 1,
        };
        d.convs.set(conv.id, conv);
        d.messages.set(conv.id, []);
      }
      const msg: MsgRec = {
        id: nextId("msg"),
        threadId: conv.id,
        authorId: me,
        body: input.firstMessage.body,
        sentAt: Date.now(),
        deleted: false,
        reactions: new Map(),
        attachments: attachmentsFrom(input.firstMessage.attachments),
        mentions: [],
        version: 1,
      };
      d.messages.get(conv.id)!.push(msg);
      conv.prefs.set(me, { ...prefOf(conv, me), lastReadId: msg.id });
      notify(conv, "message.created", me, { messageId: msg.id });
      return { conversationId: conv.id };
    });
  },

  async channels(session, campId) {
    await delay();
    const { me, access } = viewer(session, campId);
    const visible = [...db().channels.values()].filter((c) => c.campId === campId && inAudience(c, campId, me, access));
    const mine = visible.filter((c) => channelJoined(c, me)).map((c) => toChannel(c, me));
    const more = visible.filter((c) => !channelJoined(c, me) && !c.archivedAt).map((c) => toChannel(c, me));
    const area = access.roles.find((r) => r.role === "coordinator") ? store().people.find((p) => p.id === me)?.memberships.find((m) => m.campId === campId)?.coordinatorArea : undefined;
    return {
      mine: mine.sort((a, b) => Number(a.archived) - Number(b.archived) || Number(b.required) - Number(a.required) || a.name.localeCompare(b.name)),
      more,
      canManage: managerOf(access),
      scopeLabel: hasRole(access, "camp_admin") ? undefined : area,
    };
  },

  async announcements(session, campId, limit) {
    await delay();
    const { me, access } = viewer(session, campId);
    const items: Announcement[] = [];
    for (const ch of db().channels.values()) {
      if (ch.campId !== campId || !inAudience(ch, campId, me, access) || !channelJoined(ch, me)) continue;
      for (const m of db().messages.get(ch.conversationId) ?? []) {
        if (!m.announcement || m.deleted) continue;
        items.push({
          messageId: m.id,
          conversationId: ch.conversationId,
          channelName: ch.name,
          body: m.body,
          sentAt: new Date(m.sentAt).toISOString(),
          urgent: m.announcement === "urgent",
          author: ref(m.authorId),
        });
      }
    }
    items.sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.sentAt.localeCompare(a.sentAt));
    return { items: items.slice(0, limit) };
  },

  async createChannel(session, campId, input) {
    await delay();
    const { me, access } = viewer(session, campId);
    if (!managerOf(access)) throw forbidden("Only camp admins and coordinators can create channels.");
    if (!hasRole(access, "camp_admin") && (input.audience.kind === "all" || input.audience.kind === "residents")) {
      const area = store().people.find((p) => p.id === me)?.memberships.find((m) => m.campId === campId)?.coordinatorArea ?? "your area";
      throw problem(403, "out_of_scope", "Outside your area", `You can create channels for ${area} only.`);
    }
    const name = input.name.trim();
    if ([...db().channels.values()].some((c) => c.campId === campId && c.name.toLowerCase() === name.toLowerCase()))
      throw conflict("duplicate", `A channel called '${name}' already exists.`);
    const id = nextId("ch");
    const convId = nextId("cv");
    db().convs.set(convId, { id: convId, campId, kind: "channel", title: name, memberIds: [], prefs: new Map(), joinedAt: new Map(), version: 1 });
    db().messages.set(convId, []);
    const label =
      input.audience.kind === "committee"
        ? `${store().committees.find((c) => c.id === input.audience.committeeId)?.name ?? "Committee"} members`
        : input.audience.kind === "households"
          ? `${input.audience.householdIds?.length ?? 0} households`
          : input.audience.kind === "role"
            ? `People with the ${input.audience.role} role`
            : input.audience.kind === "all"
              ? "All members"
              : "All residents";
    const rec: ChanRec = {
      id,
      campId,
      conversationId: convId,
      name,
      description: input.description,
      audience: { ...input.audience, label },
      posting: input.posting,
      postersLabel: "channel managers",
      required: input.required,
      joinedIds: new Set([me]),
      version: 1,
    };
    db().channels.set(id, rec);
    return toChannel(rec, me);
  },

  async updateChannel(session, campId, channelId, input, ifMatch) {
    await delay();
    const { me, access } = viewer(session, campId);
    const ch = db().channels.get(channelId);
    if (!ch || ch.campId !== campId) throw notFound();
    if (!managerOf(access)) throw forbidden();
    if (versionOf(ifMatch) !== String(ch.version)) throw problem(412, "version_mismatch", "Changed elsewhere", "This channel changed. Review it and try again.");
    if (input.name) ch.name = input.name.trim();
    if (input.description !== undefined) ch.description = input.description;
    if (input.posting) ch.posting = input.posting;
    if (input.required !== undefined) ch.required = input.required;
    if (input.archived) ch.archivedAt = Date.now();
    ch.version++;
    return toChannel(ch, me);
  },

  async setChannelMembership(session, campId, channelId, joined) {
    await delay();
    const { me, access } = viewer(session, campId);
    const ch = db().channels.get(channelId);
    if (!ch || ch.campId !== campId || !inAudience(ch, campId, me, access)) throw notFound();
    if (!joined && ch.required) throw conflict("required_channel", "You can't leave a required channel. Mute it instead.");
    if (joined && ch.archivedAt) throw conflict("archived", "This channel is archived.");
    if (joined) ch.joinedIds.add(me);
    else ch.joinedIds.delete(me);
  },
};
