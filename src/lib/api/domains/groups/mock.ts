import "server-only";
import {
  aiSummaryLines,
  groupCategories,
  runnersMedia,
  runnersScript,
  runnersSpecials,
  seedGroupEvents,
  seedGroupReports,
  seedGroups,
  seedLists,
  seedPolls,
  seedSignups,
  seedTodos,
  stickerPacks,
} from "@/demo-data/groups";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { hasRole } from "@/lib/permissions/access";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import { conflict, forbidden, notFound, problem } from "../../errors";
import {
  DAY,
  HOUR,
  MIN,
  attachmentsFrom,
  checkBody,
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
import { photoPlaceholder, qrDataUrl } from "../../mock/demo-utils";
import { blockedBy } from "../../mock/blocks";
import { emit, store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import type { InboxRow, NotificationLevel } from "../messaging/types";
import { wallMock } from "../wall/mock";
import type { GroupsApi } from "./contract";
import { chargeAiUse } from "../ai/mock-shared";
import type {
  Audience,
  GroupDetail,
  GroupEvent,
  GroupMedia,
  GroupPoll,
  GroupReport,
  GroupRole,
  GroupSummary,
  GroupTodo,
  GroupVisibility,
  InviteLink,
  PostingSettings,
  Reminder,
  RsvpStatus,
  SharedList,
  SignupSheet,
} from "./types";

type Session = Parameters<typeof accessIn>[0];

type GRec = {
  id: string;
  campId: string;
  name: string;
  description: string;
  avatarUrl?: string;
  categoryId: string;
  visibility: GroupVisibility;
  members: Map<string, { role: GroupRole; joinedAt: number; level: NotificationLevel; mutedUntil?: number; lastReadId?: string }>;
  banned: Set<string>;
  archivedAt?: number;
  posting: PostingSettings;
  invite: { code: string; enabled: boolean; expiresAt?: number; uses: number };
  directInvites: { id: string; personId: string; by: string; code: string; at: number }[];
  requests: { id: string; personId: string; message?: string; at: number; decided?: { by: string; decision: "approve" | "decline" } }[];
  ai: { enabled: boolean; consents: Set<string> };
  pins: string[];
  lastPost: Map<string, number>;
  version: number;
};
type PollRec = Omit<GroupPoll, "options" | "myVotes" | "totalVoters" | "closesAt" | "canClose"> & {
  groupId: string;
  options: { id: string; label: string }[];
  closesAt?: number;
  votes: Map<string, string[]>;
};
type EventRec = {
  id: string;
  groupId: string;
  createdBy: string;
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
  rsvps: Map<string, { status: RsvpStatus; guests: number }>;
  cancelled: boolean;
  version: number;
};
type SignupRec = {
  id: string;
  groupId: string;
  createdBy: string;
  title: string;
  description?: string;
  slots: { id: string; label: string; date?: string; time?: string; capacity: number; claimedBy: string[] }[];
};
type TodoRec = {
  id: string;
  groupId: string;
  createdBy: string;
  title: string;
  assigneeId?: string;
  dueDate?: string;
  dueTime?: string;
  reminder: Reminder;
  done: boolean;
  version: number;
};
type ListRec = {
  id: string;
  groupId: string;
  createdBy: string;
  name: string;
  kind: SharedList["kind"];
  items: { id: string; text: string; quantity?: string; checkedBy?: string; createdBy: string }[];
};
type ReportRec = {
  id: string;
  groupId: string;
  category: GroupReport["category"];
  messageId?: string;
  body: string;
  authorId: string;
  context: { authorId: string; body: string }[];
  at: number;
  status: "open" | "closed";
  outcome?: string;
  race?: boolean;
};
type ScheduledRec = { id: string; groupId: string; authorId: string; body: string; sendAt: number; announcement: boolean };

const PIN_LIMIT = 10;
const CREATE_LIMIT = 3;
const TZ: Record<string, string> = { camp_alder: "Asia/Dubai", camp_birch: "Europe/London" };
const tzOf = (campId: string) => TZ[campId] ?? "UTC";
const stickerUrl = (id: string, label: string) => photoPlaceholder(label, id.length);

const db = defineDomainStore("groups", () => {
  const now = Date.now();
  const groups = new Map<string, GRec>();
  const messages = new Map<string, MsgRec[]>();
  for (const s of seedGroups) {
    const members = new Map<string, GRec["members"] extends Map<string, infer V> ? V : never>();
    for (const [pid, role] of Object.entries(s.members))
      members.set(pid, { role, joinedAt: now - 120 * DAY, level: s.muted?.includes(pid) ? "muted" : "all" });
    for (const pid of s.extraMemberIds ?? []) members.set(pid, { role: "member", joinedAt: now - 90 * DAY, level: "all" });
    groups.set(s.id, {
      id: s.id,
      campId: s.campId,
      name: s.name,
      description: s.description,
      categoryId: s.category,
      visibility: s.visibility,
      members,
      banned: new Set(s.banned ?? []),
      archivedAt: s.archivedDaysAgo ? now - s.archivedDaysAgo * DAY : undefined,
      posting: {
        messages: s.posting?.messages ?? "all",
        polls: s.posting?.polls ?? "all",
        events: s.posting?.events ?? "all",
        slowMode: (s.posting?.slowMode ?? 0) as PostingSettings["slowMode"],
      },
      invite: {
        code: s.inviteCode,
        enabled: s.inviteEnabled ?? true,
        expiresAt: s.inviteExpiresInDays ? now + s.inviteExpiresInDays * DAY : undefined,
        uses: s.inviteUses ?? 0,
      },
      directInvites: (s.directInvites ?? []).map((d, i) => ({
        id: `${s.id}_inv${i}`,
        personId: d.personId,
        by: d.by,
        code: d.code,
        at: now - d.minutesAgo * MIN,
      })),
      requests: (s.pendingRequests ?? []).map((r, i) => ({
        id: `${s.id}_req${i}`,
        personId: r.personId,
        message: r.message,
        at: now - r.minutesAgo * MIN,
      })),
      ai: { enabled: Boolean(s.aiEnabled), consents: new Set(s.aiConsents ?? []) },
      pins: [],
      lastPost: new Map(),
      version: 1,
    });
    messages.set(s.id, []);
    const core = store().groups.find((g) => g.id === s.id);
    if (core) core.memberIds = [...members.keys()];
  }
  // Mark one garden request as decided by another moderator during review (409 already_decided).
  const garden = groups.get("grp_garden")!;
  garden.requests[1]!.decided = { by: "u_samir", decision: "approve" };

  // Polls
  const polls = new Map<string, PollRec>();
  const pollIds = new Map<string, string>();
  for (const p of seedPolls) {
    const id = `poll_${p.key}`;
    pollIds.set(p.key, id);
    polls.set(id, {
      id,
      groupId: p.groupId,
      question: p.question,
      options: p.options.map((label, i) => ({ id: `${id}_o${i}`, label })),
      multiple: p.multiple,
      anonymous: p.anonymous,
      allowChange: p.allowChange,
      closesAt: p.closesInMinutes ? now + p.closesInMinutes * MIN : undefined,
      closed: Boolean(p.closed),
      createdBy: p.createdBy,
      votes: new Map(Object.entries(p.votes).map(([who, idx]) => [who, idx.map((i) => `${id}_o${i}`)])),
    });
  }
  // Events
  const events = new Map<string, EventRec>();
  const eventIds = new Map<string, string>();
  for (const ev of seedGroupEvents) {
    const id = `gev_${ev.key}`;
    eventIds.set(ev.key, id);
    const tz = tzOf(groups.get(ev.groupId)!.campId);
    events.set(id, {
      id,
      groupId: ev.groupId,
      createdBy: ev.createdBy,
      title: ev.title,
      date: addDaysToLocalDate(localDateInZone(new Date(now), tz), ev.inDays),
      startTime: ev.startTime,
      endTime: ev.endTime,
      location: ev.location,
      description: ev.description,
      capacity: ev.capacity,
      allowGuests: Boolean(ev.allowGuests),
      rsvpClosed: Boolean(ev.rsvpClosed),
      rsvps: new Map(Object.entries(ev.rsvps).map(([k, v]) => [k, { status: v.status, guests: v.guests ?? 0 }])),
      cancelled: false,
      version: 1,
    });
  }
  // Runners chat: older media messages over three months, then 200 recent messages.
  const runners = messages.get("grp_runners")!;
  const push = (m: Omit<MsgRec, "threadId" | "reactions" | "deleted" | "mentions" | "version"> & Partial<MsgRec>) =>
    runners.push({ threadId: "grp_runners", reactions: new Map(), deleted: false, mentions: [], version: 1, ...m });
  const mediaStart = now - 90 * DAY;
  const posters = ["u_grace", "u_kwame", "u_marta", "x_matteo", "x_sofia", "u_priya"];
  for (let i = 0; i < runnersMedia.photos + runnersMedia.videos; i++) {
    const video = i % 15 === 7;
    push({
      id: `grp_runners_media${i}`,
      authorId: posters[i % posters.length]!,
      body: "",
      sentAt: mediaStart + i * 30 * HOUR,
      attachments: [
        seedAttachment(
          `grp_runners_ma${i}`,
          {
            name: video ? `clip-${i}.mp4` : `run-${i}.jpg`,
            kind: video ? "video" : "image",
            size: 400_000 + i * 1000,
            label: video ? `Run clip ${i}` : `Run photo ${i}`,
            durationSeconds: video ? 20 + i : undefined,
          },
          i,
        ),
      ],
    });
  }
  runnersMedia.files.forEach((f, i) =>
    push({
      id: `grp_runners_file${i}`,
      authorId: posters[(i + 2) % posters.length]!,
      body: "",
      sentAt: mediaStart + (i * 9 + 3) * DAY,
      attachments: [
        {
          ...seedAttachment(`grp_runners_fa${i}`, { name: f.name, kind: "file", size: f.size }),
          url: f.downloadable ? `mock-file:${f.name}` : "",
        },
      ],
    }),
  );
  runnersMedia.links.forEach((l, i) =>
    push({
      id: `grp_runners_link${i}`,
      authorId: posters[(i + 1) % posters.length]!,
      body: l.title ? `${l.title}: ${l.url}` : l.url,
      sentAt: mediaStart + (i * 6 + 1) * DAY,
      attachments: [],
    }),
  );
  const recentStart = now - 4 * DAY;
  for (let i = 0; i < 200; i++) {
    const special = runnersSpecials.find((s) => s.index === i);
    const line = runnersScript[i % runnersScript.length]!;
    const id = `grp_runners_m${i}`;
    const base = {
      id,
      authorId: special?.authorId ?? line.from,
      body: special ? special.body : line.body,
      sentAt: recentStart + i * 28 * MIN,
      attachments: [] as MsgRec["attachments"],
    };
    if (special?.kind === "announcement") Object.assign(base, { announcement: "normal" });
    if (special?.kind === "voice")
      base.attachments = [
        seedAttachment(`${id}_v`, { name: "voice-note.webm", kind: "audio", size: 80_000, durationSeconds: special.durationSeconds }),
      ];
    if (special?.kind === "gif")
      base.attachments = [seedAttachment(`${id}_g`, { name: "high-five.gif", kind: "image", size: 900_000, label: "High five GIF" }, 3)];
    if (special?.kind === "photo")
      base.attachments = [
        seedAttachment(`${id}_p`, { name: "sunrise.jpg", kind: "image", size: 700_000, label: "Sunrise over the lake" }, 1),
      ];
    push({
      ...base,
      sticker:
        special?.kind === "sticker"
          ? { id: special.stickerId!, label: "Running shoe", url: stickerUrl(special.stickerId!, "Running shoe") }
          : undefined,
      pollId: special?.pollKey ? pollIds.get(special.pollKey) : undefined,
      eventId: special?.eventKey ? eventIds.get(special.eventKey) : undefined,
      reactions: toReactions(i % 11 === 0 ? { "👍": ["u_grace", "u_kwame"] } : i % 13 === 0 ? { "😂": ["u_noor"] } : {}),
      editedAt: i === 44 ? recentStart + i * 28 * MIN + MIN : undefined,
      removedByModerator: i === 140,
    });
    if (special?.pinned) groups.get("grp_runners")!.pins.push(id);
  }
  const runnersRec = groups.get("grp_runners")!;
  runnersRec.members.get("u_noor")!.lastReadId = "grp_runners_m193";
  // Short chats for the other groups.
  const short: Record<string, [string, string, number][]> = {
    grp_parents: [
      ["u_marta", "Reminder: the class trip form is due Thursday.", 600],
      ["u_noor", "Thanks! I'll send mine tomorrow.", 580],
      ["u_grace", "Can anyone carpool on Monday?", 120],
    ],
    grp_garden: [
      ["u_samir", "Seed swap on Saturday at 10.", 2000],
      ["u_noor", "I'll bring basil and mint.", 1900],
      ["u_kwame", "The new hose arrived.", 400],
    ],
    grp_cooking: [
      ["u_fatima", "Next supper club theme: Lebanese night!", 3000],
      ["u_daniel", "I'll make tabbouleh.", 2900],
    ],
    grp_film: [["u_daniel", "Thanks for a great season everyone. See you in spring!", 21 * 24 * 60]],
    grp_book: [["u_priya", "This month: The Remains of the Day.", 5000]],
    grp_chess: [["u_arjun", "Tournament brackets are up in the hall.", 800]],
    grp_yoga: [["u_marta", "Mats are in the storage room if you need one.", 1500]],
    grp_toddlers: [["u_grace", "Playroom booked for Tuesday 9:30.", 700]],
    grp_secret: [["u_samir", "Cake ordered!", 300]],
    grp_quiet: [["u_lucas", "Lift maintenance in Block A on Monday morning.", 400]],
    grp_allotment: [["u_ama", "Spare courgettes by the gate.", 200]],
  };
  for (const [gid, lines] of Object.entries(short))
    lines.forEach(([author, body, mins], i) =>
      messages
        .get(gid)!
        .push({
          id: `${gid}_m${i}`,
          threadId: gid,
          authorId: author,
          body,
          sentAt: now - mins * MIN,
          deleted: false,
          reactions: new Map(),
          attachments: [],
          mentions: [],
          version: 1,
        }),
    );
  // Coordination
  const signups = new Map<string, SignupRec>();
  seedSignups.forEach((s, i) => {
    const tz = tzOf(groups.get(s.groupId)!.campId);
    const id = `sgn_${i}`;
    signups.set(id, {
      id,
      groupId: s.groupId,
      createdBy: s.createdBy,
      title: s.title,
      description: s.description,
      slots: s.slots.map((sl, j) => ({
        id: `${id}_s${j}`,
        label: sl.label,
        date: sl.inDays !== undefined ? addDaysToLocalDate(localDateInZone(new Date(now), tz), sl.inDays) : undefined,
        time: sl.time,
        capacity: sl.capacity,
        claimedBy: [...sl.claimedBy],
      })),
    });
  });
  const todos = new Map<string, TodoRec>();
  seedTodos.forEach((t, i) => {
    const tz = tzOf(groups.get(t.groupId)!.campId);
    todos.set(`todo_${i}`, {
      id: `todo_${i}`,
      groupId: t.groupId,
      createdBy: t.createdBy,
      title: t.title,
      assigneeId: t.assigneeId,
      dueDate: t.dueInDays !== undefined ? addDaysToLocalDate(localDateInZone(new Date(now), tz), t.dueInDays) : undefined,
      dueTime: t.dueTime,
      reminder: t.reminder ?? "none",
      done: Boolean(t.done),
      version: 1,
    });
  });
  const lists = new Map<string, ListRec>();
  seedLists.forEach((l, i) =>
    lists.set(`lst_${i}`, {
      id: `lst_${i}`,
      groupId: l.groupId,
      createdBy: l.createdBy,
      name: l.name,
      kind: l.kind,
      items: l.items.map((it, j) => ({ id: `lst_${i}_i${j}`, ...it })),
    }),
  );
  const reports = new Map<string, ReportRec>();
  seedGroupReports.forEach((r, i) => {
    if (r.category === "safety") return; // child-safety reports go to camp safeguarding, never to group moderators
    reports.set(`grep_${i}`, {
      id: `grep_${i}`,
      groupId: r.groupId,
      category: r.category,
      body: r.messageBody,
      authorId: r.authorId,
      context: r.context ?? [],
      at: now - r.minutesAgo * MIN,
      status: "open",
      race: i === 1,
    });
  });
  return {
    groups,
    messages,
    polls,
    events,
    signups,
    todos,
    lists,
    reports,
    scheduled: new Map<string, ScheduledRec>(),
    created: new Map<string, number[]>(),
    seq: 0,
  };
});

// ---- Access ----

function viewer(session: Session, campId: string) {
  const { person, access, camp } = accessIn(session, campId);
  const resident = hasRole(access, "resident") && !isMinor(person.id);
  return {
    me: person.id,
    access,
    resident,
    verified: resident && access.flags.isVerifiedAdult,
    features: featuresForPlan(camp.plan) as readonly string[],
  };
}

const residentOnly = () => problem(403, "not_resident", "Residents only", "Groups are for verified adult residents.");

function groupFor(session: Session, campId: string, id: string, need: "any" | "member" | "moderator" | "admin" = "any") {
  const v = viewer(session, campId);
  if (!v.resident) throw residentOnly();
  const g = db().groups.get(id);
  if (!g || g.campId !== campId) throw notFound();
  const m = g.members.get(v.me);
  if (!m && g.visibility === "invite_only") throw notFound();
  if (need !== "any") {
    if (!m)
      throw problem(
        403,
        "not_member",
        "Members only",
        g.visibility === "private" ? "This group is private. Request to join to see its messages." : "Join the group to do this.",
      );
    if (need === "moderator" && m.role === "member") throw forbidden("Only group admins and moderators can do this.");
    if (need === "admin" && m.role !== "admin") throw forbidden("Only group admins can change this.");
  }
  return { ...v, g, m };
}

const staffOf = (role?: GroupRole) => role === "admin" || role === "moderator";
const allowed = (aud: Audience, role?: GroupRole) => aud === "all" || staffOf(role);
const categoryOf = (id: string) => groupCategories.find((c) => c.id === id) ?? { id: "general", label: "General" };
const inviteUrl = (campId: string, code: string) => `/c/${store().camps.find((c) => c.id === campId)?.slug ?? campId}/groups/join/${code}`;
const levelOf = (m: { level: NotificationLevel; mutedUntil?: number }) => (m.mutedUntil && m.mutedUntil < Date.now() ? "all" : m.level);

function unreadFor(g: GRec, me: string) {
  const m = g.members.get(me);
  if (!m) return 0;
  const list = db().messages.get(g.id) ?? [];
  const idx = m.lastReadId ? list.findIndex((x) => x.id === m.lastReadId) : list.length - 1;
  return list.slice(idx + 1).filter((x) => x.authorId !== me && !x.deleted).length;
}

function summary(g: GRec, me: string): GroupSummary {
  const m = g.members.get(me);
  return {
    id: g.id,
    name: g.name,
    description: g.description,
    avatarUrl: g.avatarUrl,
    category: categoryOf(g.categoryId),
    visibility: g.visibility,
    memberCount: g.members.size,
    myRole: m?.role,
    joinState: m ? "member" : g.banned.has(me) ? "banned" : g.requests.some((r) => r.personId === me && !r.decided) ? "requested" : "none",
    unread: unreadFor(g, me),
    muted: m ? levelOf(m) === "muted" : false,
    archived: Boolean(g.archivedAt),
    lastMessage: m ? lastMessageOf(g, me) : undefined,
  };
}

function lastMessageOf(g: GRec, me: string) {
  const last = db()
    .messages.get(g.id)
    ?.findLast((x) => !x.deleted);
  if (!last) return undefined;
  const who = last.authorId === me ? "You" : personName(last.authorId).split(" ")[0];
  return { preview: `${who}: ${previewOf(last, "").replace(/^You: /, "")}`, at: new Date(last.sentAt).toISOString() };
}

function slowWait(g: GRec, me: string, role?: GroupRole) {
  if (!g.posting.slowMode || staffOf(role)) return 0;
  const last = g.lastPost.get(me) ?? 0;
  return Math.max(0, Math.ceil((last + g.posting.slowMode * 1000 - Date.now()) / 1000));
}

function detail(g: GRec, me: string, features: readonly string[]): GroupDetail {
  const m = g.members.get(me);
  const role = m?.role;
  const wait = m ? slowWait(g, me, role) : 0;
  const block = g.archivedAt ? "archived" : !allowed(g.posting.messages, role) ? "staff_only" : wait > 0 ? "slow_mode" : undefined;
  const canSeeInvite = Boolean(m) && g.invite.enabled && (g.visibility === "public" || staffOf(role));
  return {
    ...summary(g, me),
    posting: g.posting,
    level: m ? levelOf(m) : "all",
    mutedUntil: m?.mutedUntil && m.mutedUntil > Date.now() ? new Date(m.mutedUntil).toISOString() : undefined,
    canPost: Boolean(m) && !block,
    postBlock: m ? block : undefined,
    slowWaitSeconds: wait || undefined,
    canCreatePoll: Boolean(m) && !g.archivedAt && allowed(g.posting.polls, role),
    canCreateEvent: Boolean(m) && !g.archivedAt && allowed(g.posting.events, role),
    canModerate: staffOf(role),
    isAdmin: role === "admin",
    canSeeInvite,
    inviteUrl: canSeeInvite ? inviteUrl(g.campId, g.invite.code) : undefined,
    qrImageUrl: canSeeInvite ? qrDataUrl(inviteUrl(g.campId, g.invite.code)) : undefined,
    ai: {
      available: features.includes("ai"),
      enabled: g.ai.enabled,
      myConsent: g.ai.consents.has(me),
      consentCount: [...g.ai.consents].filter((c) => g.members.has(c)).length,
      memberCount: g.members.size,
    },
    version: g.version,
  };
}

function pollView(p: PollRec, me: string, role?: GroupRole): GroupPoll {
  const now = Date.now();
  const closed = p.closed || Boolean(p.closesAt && p.closesAt <= now);
  const mine = p.votes.get(me) ?? [];
  const showResults = closed || mine.length > 0;
  return {
    id: p.id,
    question: p.question,
    options: p.options.map((o) => {
      const voters = [...p.votes].filter(([, ids]) => ids.includes(o.id)).map(([who]) => who);
      return {
        id: o.id,
        label: o.label,
        votes: showResults ? voters.length : 0,
        voters: showResults && !p.anonymous ? voters.map(ref) : undefined,
      };
    }),
    multiple: p.multiple,
    anonymous: p.anonymous,
    allowChange: p.allowChange,
    closesAt: p.closesAt ? new Date(p.closesAt).toISOString() : undefined,
    closed,
    myVotes: mine,
    totalVoters: p.votes.size,
    createdBy: p.createdBy,
    canClose: !closed && (p.createdBy === me || staffOf(role)),
  };
}

function eventView(e: EventRec, me: string, campId: string, role?: GroupRole): GroupEvent {
  const today = localDateInZone(new Date(), tzOf(campId));
  const going = [...e.rsvps.values()].filter((r) => r.status === "going").reduce((n, r) => n + 1 + r.guests, 0);
  const mine = e.rsvps.get(me);
  return {
    id: e.id,
    title: e.title,
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime,
    location: e.location,
    description: e.description,
    capacity: e.capacity,
    allowGuests: e.allowGuests,
    rsvpBy: e.rsvpBy,
    rsvpClosed: e.rsvpClosed || Boolean(e.rsvpBy && e.rsvpBy < today),
    going,
    maybe: [...e.rsvps.values()].filter((r) => r.status === "maybe").length,
    myRsvp: mine,
    cancelled: e.cancelled,
    past: e.date < today,
    canEdit: e.createdBy === me || staffOf(role),
    version: e.version,
  };
}

function notify(g: GRec, type: string, actor: string, data: Record<string, unknown> = {}) {
  emit(g.campId, { topic: `group:${g.id}`, type, occurredAt: new Date().toISOString(), actor, data: { groupId: g.id, ...data } });
}

function findMsg(g: GRec, id: string) {
  const m = db()
    .messages.get(g.id)
    ?.find((x) => x.id === id);
  if (!m) throw notFound();
  return m;
}

const threadOf = (g: GRec, m: MsgRec, me: string) =>
  toThread(
    m,
    me,
    (x) =>
      db()
        .messages.get(g.id)
        ?.find((y) => y.id === x),
    blockedBy(g.campId, me),
  );

function postMessage(g: GRec, me: string, fields: Partial<MsgRec> & { body: string }) {
  const msg: MsgRec = {
    id: nextId("gmsg"),
    threadId: g.id,
    authorId: me,
    sentAt: Date.now(),
    deleted: false,
    reactions: new Map(),
    attachments: [],
    mentions: [],
    version: 1,
    ...fields,
  };
  db().messages.get(g.id)!.push(msg);
  const mem = g.members.get(me);
  if (mem) mem.lastReadId = msg.id;
  g.lastPost.set(me, msg.sentAt);
  notify(g, "message.created", me, { messageId: msg.id });
  return msg;
}

/** Releases scheduled messages whose time has come (the backend's scheduler). */
function releaseScheduled(g: GRec) {
  const now = Date.now();
  for (const s of [...db().scheduled.values()]) {
    if (s.groupId !== g.id || s.sendAt > now) continue;
    db().scheduled.delete(s.id);
    const role = g.members.get(s.authorId)?.role;
    if (!role || !allowed(g.posting.messages, role) || g.archivedAt) continue;
    postMessage(g, s.authorId, { body: s.body, announcement: s.announcement ? "normal" : undefined });
  }
}

function todoView(t: TodoRec, me: string, campId: string, role?: GroupRole): GroupTodo {
  const today = localDateInZone(new Date(), tzOf(campId));
  return {
    id: t.id,
    title: t.title,
    assignee: t.assigneeId ? ref(t.assigneeId) : undefined,
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    reminder: t.reminder,
    done: t.done,
    overdue: !t.done && Boolean(t.dueDate && t.dueDate < today),
    canEdit: t.createdBy === me || t.assigneeId === me || staffOf(role),
    version: t.version,
  };
}

function listView(l: ListRec, me: string, role?: GroupRole): SharedList {
  return {
    id: l.id,
    name: l.name,
    kind: l.kind,
    items: l.items.map((it) => ({
      id: it.id,
      text: it.text,
      quantity: it.quantity,
      checked: Boolean(it.checkedBy),
      checkedBy: it.checkedBy ? personName(it.checkedBy) : undefined,
      canRemove: it.createdBy === me || l.createdBy === me || staffOf(role),
    })),
    canDelete: l.createdBy === me || staffOf(role),
  };
}

function signupView(s: SignupRec, me: string): SignupSheet {
  return {
    id: s.id,
    title: s.title,
    description: s.description,
    slots: s.slots.map((sl) => ({
      id: sl.id,
      label: sl.label,
      date: sl.date,
      time: sl.time,
      capacity: sl.capacity,
      taken: sl.claimedBy.length,
      names: sl.claimedBy.map(personName),
      mine: sl.claimedBy.includes(me),
    })),
  };
}

function inviteView(g: GRec): InviteLink {
  const url = inviteUrl(g.campId, g.invite.code);
  return {
    code: g.invite.code,
    url,
    qrImageUrl: qrDataUrl(url),
    enabled: g.invite.enabled,
    expiresAt: g.invite.expiresAt ? new Date(g.invite.expiresAt).toISOString() : undefined,
    uses: g.invite.uses,
    invites: g.directInvites.map((d) => ({ id: d.id, person: ref(d.personId), invitedAt: new Date(d.at).toISOString() })),
  };
}

function lastAdminGuard(g: GRec, userId: string, nextRole?: GroupRole) {
  const admins = [...g.members].filter(([, m]) => m.role === "admin").map(([id]) => id);
  if (admins.length === 1 && admins[0] === userId && nextRole !== "admin")
    throw conflict("last_admin", "A group needs at least one admin.");
}

function joinMember(g: GRec, personId: string) {
  g.members.set(personId, { role: "member", joinedAt: Date.now(), level: "all", lastReadId: db().messages.get(g.id)?.at(-1)?.id });
  const core = store().groups.find((x) => x.id === g.id);
  if (core && !core.memberIds.includes(personId)) core.memberIds.push(personId);
  notify(g, "member.joined", personId, { userId: personId });
}

function dropMember(g: GRec, personId: string) {
  g.members.delete(personId);
  const core = store().groups.find((x) => x.id === g.id);
  if (core) core.memberIds = core.memberIds.filter((m) => m !== personId);
}

function mediaOf(g: GRec, me: string, role?: GroupRole): GroupMedia[] {
  const out: GroupMedia[] = [];
  for (const m of db().messages.get(g.id) ?? []) {
    if (m.deleted || m.removedByModerator) continue;
    const base = {
      messageId: m.id,
      sentAt: new Date(m.sentAt).toISOString(),
      author: ref(m.authorId),
      canRemove: m.authorId === me || staffOf(role),
    };
    for (const a of m.attachments) {
      if (a.kind === "audio") continue;
      out.push({
        ...base,
        id: `${m.id}:${a.id}`,
        kind: a.kind === "image" || a.kind === "video" ? a.kind : "file",
        name: a.name,
        url: a.url,
        size: a.size,
        durationSeconds: a.durationSeconds,
        downloadable: Boolean(a.url),
      });
    }
    const link = m.body.match(/https?:\/\/\S+/);
    if (link) {
      const url = link[0];
      const title = m.body.includes(": ") ? m.body.split(": ")[0] : undefined;
      out.push({ ...base, id: `${m.id}:link`, kind: "link", name: url, url, title, domain: new URL(url).hostname, downloadable: false });
    }
  }
  return out.reverse();
}

/** Resident groups the viewer belongs to, as inbox rows (MSG-01). */
export function groupInboxRows(campId: string, me: string): InboxRow[] {
  return [...db().groups.values()]
    .filter((g) => g.campId === campId && g.members.has(me) && !g.archivedAt)
    .map((g) => {
      const m = g.members.get(me)!;
      const last = db().messages.get(g.id)?.at(-1);
      return {
        id: `group:${g.id}`,
        kind: "resident_group" as const,
        title: g.name,
        members: [],
        avatarUrl: g.avatarUrl,
        groupId: g.id,
        preview: last
          ? `${last.authorId === me ? "You" : personName(last.authorId).split(" ")[0]}: ${previewOf(last, "").replace(/^You: /, "")}`
          : "No messages yet",
        lastAt: new Date(last?.sentAt ?? 0).toISOString(),
        unread: unreadFor(g, me),
        mentioned: false,
        level: levelOf(m),
        mutedUntil: m.mutedUntil ? new Date(m.mutedUntil).toISOString() : undefined,
        pinned: false,
      };
    });
}

// ---- Adapter ----

export const groupsMock: GroupsApi = {
  async groups(session, campId, query) {
    await delay();
    const v = viewer(session, campId);
    if (!v.resident) throw residentOnly();
    const q = query.q?.trim().toLowerCase();
    const all = [...db().groups.values()].filter((g) => g.campId === campId);
    const items = all
      .filter((g) =>
        query.tab === "mine"
          ? g.members.has(v.me)
          : !g.members.has(v.me) && g.visibility !== "invite_only" && !g.archivedAt && !g.banned.has(v.me),
      )
      .filter((g) => !q || g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q))
      .filter((g) => !query.category || g.categoryId === query.category)
      .map((g) => summary(g, v.me))
      .sort((a, b) => Number(a.archived) - Number(b.archived) || b.unread - a.unread || a.name.localeCompare(b.name));
    const invitations = all
      .flatMap((g) => g.directInvites.filter((d) => d.personId === v.me && !g.members.has(v.me) && !g.archivedAt).map((d) => ({ g, d })))
      .map(({ g, d }) => ({ code: d.code, group: summary(g, v.me), invitedBy: ref(d.by), invitedAt: new Date(d.at).toISOString() }));
    return {
      items,
      total: items.length,
      invitations,
      canCreate: v.verified,
      createBlockedReason: v.verified ? undefined : "Verify your household membership to create groups.",
    };
  },

  async groupCategories(session, campId) {
    await delay();
    viewer(session, campId);
    return { items: groupCategories };
  },

  async createGroup(session, campId, input, key) {
    await delay();
    const v = viewer(session, campId);
    if (!v.verified) throw problem(403, "not_verified", "Verify your household", "Verify your household membership to create groups.");
    return idem(`${v.me}:${key}`, () => {
      const now = Date.now();
      const recent = (db().created.get(v.me) ?? []).filter((t) => now - t < HOUR);
      if (recent.length >= CREATE_LIMIT) {
        const minutes = Math.max(1, Math.ceil((HOUR - (now - recent[0]!)) / MIN));
        throw problem(429, "rate_limited", "Slow down", `You've created several groups recently. Try again in ${minutes} minutes.`, {
          current: { retryAfter: minutes * 60 },
        });
      }
      const name = input.name.trim();
      if (name.length < 3 || name.length > 60)
        throw problem(422, "validation_failed", "Check the name", "Name your group, for example 'Saturday runners'.", {
          errors: [{ field: "name", code: "length", message: "Name your group, for example 'Saturday runners'." }],
        });
      recent.push(now);
      db().created.set(v.me, recent);
      const id = `grp_new${++db().seq}_${now.toString(36)}`;
      const code = `${name
        .replace(/[^a-z]/gi, "")
        .slice(0, 3)
        .toUpperCase()
        .padEnd(3, "G")}${now.toString(36).slice(-3).toUpperCase()}`;
      const g: GRec = {
        id,
        campId,
        name,
        description: input.description?.trim() ?? "",
        avatarUrl: input.avatarUploadId ? mockUploadUrl(input.avatarUploadId) : undefined,
        categoryId: input.categoryId,
        visibility: input.visibility,
        members: new Map([[v.me, { role: "admin" as GroupRole, joinedAt: now, level: "all" as NotificationLevel }]]),
        banned: new Set(),
        posting: { messages: "all", polls: "all", events: "all", slowMode: 0 },
        invite: { code, enabled: input.inviteLink, uses: 0 },
        directInvites: [],
        requests: [],
        ai: { enabled: false, consents: new Set() },
        pins: [],
        lastPost: new Map(),
        version: 1,
      };
      db().groups.set(id, g);
      db().messages.set(id, []);
      store().groups.push({
        id,
        campId,
        name,
        category: categoryOf(input.categoryId).label,
        privacy: input.visibility,
        ownerId: v.me,
        memberIds: [v.me],
      });
      const invited: string[] = [];
      const notInvited: string[] = [];
      for (const pid of [...new Set(input.inviteeIds)].slice(0, 50)) {
        const inCamp = store().people.some((p) => p.id === pid && p.memberships.some((m) => m.campId === campId)) || pid.startsWith("x_");
        if (!inCamp || isMinor(pid) || pid === v.me) notInvited.push(pid);
        else {
          g.directInvites.push({ id: nextId("inv"), personId: pid, by: v.me, code: `${code}${g.directInvites.length + 1}`, at: now });
          invited.push(pid);
        }
      }
      const url = input.inviteLink ? inviteUrl(campId, code) : undefined;
      return {
        group: summary(g, v.me),
        inviteUrl: url,
        qrImageUrl: url ? qrDataUrl(url) : undefined,
        invited: invited.map(ref),
        notInvited: notInvited.map(ref),
      };
    });
  },

  async group(session, campId, id) {
    await delay();
    const { g, me, features } = groupFor(session, campId, id);
    releaseScheduled(g);
    return detail(g, me, features);
  },

  async updateGroup(session, campId, id, input, ifMatch) {
    await delay();
    const { g, me, features } = groupFor(session, campId, id, "admin");
    if (versionOf(ifMatch) !== String(g.version))
      throw problem(
        412,
        "version_mismatch",
        "Changed elsewhere",
        "Another admin changed these settings. Review the latest values and save again.",
      );
    if (input.name !== undefined) g.name = input.name.trim();
    if (input.description !== undefined) g.description = input.description.trim();
    if (input.avatarUploadId) g.avatarUrl = mockUploadUrl(input.avatarUploadId);
    if (input.categoryId) g.categoryId = input.categoryId;
    if (input.visibility) g.visibility = input.visibility;
    if (input.posting) g.posting = input.posting;
    g.version++;
    notify(g, "settings.updated", me);
    return detail(g, me, features);
  },

  async groupPreview(session, campId, id) {
    await delay();
    const { g, me } = groupFor(session, campId, id);
    if (g.visibility !== "public")
      throw problem(403, "not_member", "Members only", "This group is private. Request to join to see its messages.");
    const list = (db().messages.get(g.id) ?? []).filter((m) => !m.deleted && !m.removedByModerator).slice(-20);
    return { group: summary(g, me), messages: list.map((m) => ({ ...threadOf(g, m, me), attachments: [], reactions: [] })) };
  },

  async joinGroup(session, campId, id, message) {
    await delay();
    const { g, me, verified } = groupFor(session, campId, id);
    if (!verified) throw problem(403, "not_verified", "Verify your household", "Verify your household membership to join groups.");
    if (g.members.has(me)) return { state: "member" };
    if (g.banned.has(me))
      throw problem(403, "banned", "Can't join", "You can't join this group. Contact a group admin if you think this is a mistake.");
    if (g.archivedAt) throw conflict("conflict", "This group was archived and isn't taking new members.");
    if (g.visibility === "public") {
      joinMember(g, me);
      return { state: "member" };
    }
    if (message && message.length > 300)
      throw problem(422, "validation_failed", "Check the message", "Keep your message under 300 characters.");
    if (!g.requests.some((r) => r.personId === me && !r.decided))
      g.requests.push({ id: nextId("req"), personId: me, message, at: Date.now() });
    notify(g, "join_request.created", me);
    return { state: "requested" };
  },

  async cancelJoinRequest(session, campId, id) {
    await delay();
    const { g, me } = groupFor(session, campId, id);
    g.requests = g.requests.filter((r) => !(r.personId === me && !r.decided));
  },

  async leaveGroup(session, campId, id) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "member");
    lastAdminGuard(g, me);
    dropMember(g, me);
    notify(g, "member.left", me, { userId: me });
  },

  async groupMessages(session, campId, id, query) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    releaseScheduled(g);
    const list = db().messages.get(g.id) ?? [];
    let end = list.length;
    if (query.before)
      end = Math.max(
        0,
        list.findIndex((x) => x.id === query.before),
      );
    if (query.around) {
      const at = list.findIndex((x) => x.id === query.around);
      if (at >= 0) end = Math.min(list.length, at + 25);
    }
    const slice = list.slice(Math.max(0, end - 50), end);
    const polls = Object.fromEntries(
      slice.filter((x) => x.pollId).map((x) => [x.pollId!, pollView(db().polls.get(x.pollId!)!, me, m?.role)]),
    );
    const events = Object.fromEntries(
      slice
        .filter((x) => x.eventId && db().events.has(x.eventId))
        .map((x) => [x.eventId!, eventView(db().events.get(x.eventId!)!, me, campId, m?.role)]),
    );
    const lastOwn = [...list].reverse().find((x) => x.authorId === me && !x.deleted);
    let seen = null;
    if (lastOwn) {
      const idx = list.indexOf(lastOwn);
      const readers = [...g.members]
        .filter(([pid, mm]) => pid !== me && (mm.lastReadId ? list.findIndex((x) => x.id === mm.lastReadId) >= idx : true))
        .map(([pid]) => pid);
      seen = { messageId: lastOwn.id, count: readers.length, names: readers.slice(0, 30).map(personName) };
    }
    return { items: slice.map((x) => threadOf(g, x, me)), hasBefore: end - 50 > 0, seen, pins: g.pins, polls, events };
  },

  async sendGroupMessage(session, campId, id, input, key) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    return idem(`${me}:${key}`, () => {
      if (g.archivedAt) throw problem(403, "archived", "Archived", "This group is archived.");
      if (input.announcement && m?.role !== "admin") throw forbidden("Only group admins can post announcements.");
      if (!allowed(g.posting.messages, m?.role))
        throw problem(403, "cannot_post", "Can't post", "Only admins and moderators can post in this group.");
      const wait = slowWait(g, me, m?.role);
      if (wait > 0)
        throw problem(429, "slow_mode", "Slow mode", `Slow mode is on. You can send again in ${wait} seconds.`, {
          current: { retryAfter: wait },
        });
      checkBody(input, Boolean(input.stickerId));
      throttle(me);
      const sticker = input.stickerId ? stickerPacks.flatMap((p) => p.stickers).find((s) => s.id === input.stickerId) : undefined;
      const msg = postMessage(g, me, {
        body: input.body,
        replyToId: input.replyToId,
        attachments: attachmentsFrom(input.attachments),
        mentions: input.mentions ?? [],
        announcement: input.announcement ? "normal" : undefined,
        sticker: sticker ? { id: sticker.id, label: sticker.label, url: stickerUrl(sticker.id, sticker.label) } : undefined,
      });
      return threadOf(g, msg, me);
    });
  },

  async editGroupMessage(session, campId, id, messageId, body, ifMatch) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "member");
    const msg = findMsg(g, messageId);
    if (msg.authorId !== me || msg.deleted) throw forbidden("You can only edit your own messages.");
    if (versionOf(ifMatch) !== String(msg.version))
      throw problem(412, "version_mismatch", "Changed elsewhere", "This message changed. Try editing again.");
    checkBody({ body }, false);
    msg.body = body;
    msg.editedAt = Date.now();
    msg.version++;
    notify(g, "message.updated", me, { messageId });
    return threadOf(g, msg, me);
  },

  async deleteGroupMessage(session, campId, id, messageId) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const msg = findMsg(g, messageId);
    if (msg.authorId === me) msg.deleted = true;
    else if (staffOf(m?.role)) msg.removedByModerator = true;
    else throw forbidden("You can only delete your own messages.");
    g.pins = g.pins.filter((p) => p !== messageId);
    msg.version++;
    notify(g, msg.deleted ? "message.deleted" : "message.removed", me, { messageId });
    return { removedByModerator: Boolean(msg.removedByModerator) };
  },

  async toggleGroupReaction(session, campId, id, messageId, emoji, on) {
    const { g, me } = groupFor(session, campId, id, "member");
    const msg = findMsg(g, messageId);
    toggle(msg, me, emoji, on);
    notify(g, "reaction.changed", me, { messageId });
    return threadOf(g, msg, me);
  },

  async searchGroup(session, campId, id, q) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "member");
    const needle = q.trim().toLowerCase();
    const hits = needle
      ? (db().messages.get(g.id) ?? [])
          .filter((m) => !m.deleted && !m.removedByModerator && m.body.toLowerCase().includes(needle))
          .slice(-30)
          .reverse()
      : [];
    return { items: hits.map((m) => threadOf(g, m, me)) };
  },

  async markGroupRead(session, campId, id) {
    const { g, me, m } = groupFor(session, campId, id, "member");
    if (m) m.lastReadId = db().messages.get(g.id)?.at(-1)?.id;
    notify(g, "read.updated", me);
  },

  async setPin(session, campId, id, messageId, pinned) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "moderator");
    findMsg(g, messageId);
    if (pinned && !g.pins.includes(messageId)) {
      if (g.pins.length >= PIN_LIMIT) throw conflict("capacity_reached", "You can pin up to 10 messages. Unpin one first.");
      g.pins.push(messageId);
    }
    if (!pinned) g.pins = g.pins.filter((p) => p !== messageId);
    notify(g, "pin.changed", me);
    return { pins: g.pins };
  },

  async groupMembers(session, campId, id, query) {
    await delay();
    const { g } = groupFor(session, campId, id, "member");
    const q = query.q?.trim().toLowerCase();
    const order: Record<GroupRole, number> = { admin: 0, moderator: 1, member: 2 };
    const items = [...g.members]
      .map(([pid, m]) => ({ person: ref(pid), role: m.role, joinedAt: new Date(m.joinedAt).toISOString() }))
      .filter((m) => (!q || m.person.name.toLowerCase().includes(q)) && (!query.role || m.role === query.role))
      .sort((a, b) => order[a.role] - order[b.role] || a.person.name.localeCompare(b.person.name));
    return { items };
  },

  async setGroupNotifications(session, campId, id, level, mutedUntil) {
    await delay();
    const { m } = groupFor(session, campId, id, "member");
    if (m) {
      m.level = level;
      m.mutedUntil = level === "muted" && mutedUntil ? Date.parse(mutedUntil) : undefined;
    }
  },

  async scheduledMessages(session, campId, id) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "member");
    releaseScheduled(g);
    const items = [...db().scheduled.values()]
      .filter((s) => s.groupId === g.id && s.authorId === me)
      .sort((a, b) => a.sendAt - b.sendAt)
      .map((s) => ({ id: s.id, body: s.body, sendAt: new Date(s.sendAt).toISOString(), announcement: s.announcement }));
    return { items };
  },

  async scheduleMessage(session, campId, id, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    if (!allowed(g.posting.messages, m?.role) || g.archivedAt)
      throw problem(403, "cannot_post", "Can't post", "You can't post in this group.");
    const at = Date.parse(input.sendAt);
    if (at < Date.now() + 5 * MIN)
      throw problem(422, "validation_failed", "Check the time", "Choose a time at least 5 minutes from now.", {
        errors: [{ field: "sendAt", code: "too_soon", message: "Choose a time at least 5 minutes from now." }],
      });
    if (at > Date.now() + 30 * DAY)
      throw problem(422, "validation_failed", "Check the time", "You can schedule up to 30 days ahead.", {
        errors: [{ field: "sendAt", code: "too_late", message: "You can schedule up to 30 days ahead." }],
      });
    checkBody({ body: input.body }, false);
    const rec: ScheduledRec = {
      id: nextId("sch"),
      groupId: g.id,
      authorId: me,
      body: input.body,
      sendAt: at,
      announcement: input.announcement && m?.role === "admin",
    };
    db().scheduled.set(rec.id, rec);
    return { id: rec.id, body: rec.body, sendAt: new Date(at).toISOString(), announcement: rec.announcement };
  },

  async updateScheduledMessage(session, campId, id, sid, input) {
    await delay();
    const { me } = groupFor(session, campId, id, "member");
    const rec = db().scheduled.get(sid);
    if (!rec || rec.authorId !== me) throw notFound();
    const at = Date.parse(input.sendAt);
    if (at < Date.now() + 5 * MIN || at > Date.now() + 30 * DAY)
      throw problem(422, "validation_failed", "Check the time", "Choose a time between 5 minutes and 30 days from now.");
    rec.body = input.body;
    rec.sendAt = at;
    return { id: rec.id, body: rec.body, sendAt: new Date(at).toISOString(), announcement: rec.announcement };
  },

  async cancelScheduledMessage(session, campId, id, sid) {
    await delay();
    const { me } = groupFor(session, campId, id, "member");
    const rec = db().scheduled.get(sid);
    if (!rec || rec.authorId !== me) throw notFound();
    db().scheduled.delete(sid);
  },

  async stickers(session, campId) {
    viewer(session, campId);
    return {
      items: stickerPacks.map((p) => ({
        id: p.id,
        name: p.name,
        stickers: p.stickers.map((s) => ({ ...s, url: stickerUrl(s.id, s.label) })),
      })),
    };
  },

  async createPoll(session, campId, id, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    if (!allowed(g.posting.polls, m?.role) || g.archivedAt) throw forbidden("Only admins and moderators can create polls in this group.");
    const options = input.options.map((o) => o.trim()).filter(Boolean);
    if (options.length < 2) throw problem(422, "validation_failed", "Check the poll", "Add at least two options.");
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
      throw problem(422, "validation_failed", "Check the poll", "Options must be different.");
    const pid = nextId("poll");
    const rec: PollRec = {
      id: pid,
      groupId: g.id,
      question: input.question.trim(),
      options: options.map((label, i) => ({ id: `${pid}_o${i}`, label })),
      multiple: input.multiple,
      anonymous: input.anonymous,
      allowChange: input.allowChange,
      closesAt: input.closesAt ? Date.parse(input.closesAt) : undefined,
      closed: false,
      createdBy: me,
      votes: new Map(),
    };
    db().polls.set(pid, rec);
    postMessage(g, me, { body: "", pollId: pid });
    return pollView(rec, me, m?.role);
  },

  async votePoll(session, campId, id, pollId, optionIds) {
    const { g, me, m } = groupFor(session, campId, id, "member");
    const p = db().polls.get(pollId);
    if (!p || p.groupId !== g.id) throw notFound();
    const view = pollView(p, me, m?.role);
    if (view.closed) throw conflict("poll_closed", "This poll has closed. Results are final.");
    if (p.votes.has(me) && !p.allowChange) throw conflict("vote_change_not_allowed", "Votes in this poll can't be changed.");
    const valid = optionIds.filter((o) => p.options.some((x) => x.id === o));
    if (!valid.length || (!p.multiple && valid.length > 1)) throw problem(422, "validation_failed", "Check your vote", "Choose an option.");
    p.votes.set(me, valid);
    notify(g, "poll.updated", me, { pollId });
    return pollView(p, me, m?.role);
  },

  async retractVote(session, campId, id, pollId) {
    const { g, me, m } = groupFor(session, campId, id, "member");
    const p = db().polls.get(pollId);
    if (!p || p.groupId !== g.id) throw notFound();
    if (pollView(p, me, m?.role).closed) throw conflict("poll_closed", "This poll has closed. Results are final.");
    if (!p.allowChange) throw conflict("vote_change_not_allowed", "Votes in this poll can't be changed.");
    p.votes.delete(me);
    return pollView(p, me, m?.role);
  },

  async closePoll(session, campId, id, pollId) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const p = db().polls.get(pollId);
    if (!p || p.groupId !== g.id) throw notFound();
    if (p.createdBy !== me && !staffOf(m?.role)) throw forbidden("Only the poll's creator, admins and moderators can close it.");
    p.closed = true;
    notify(g, "poll.closed", me, { pollId });
    return pollView(p, me, m?.role);
  },

  async groupEvents(session, campId, id) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const items = [...db().events.values()].filter((e) => e.groupId === g.id && !e.cancelled).map((e) => eventView(e, me, campId, m?.role));
    return { items: items.sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)) };
  },

  async createGroupEvent(session, campId, id, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    if (!allowed(g.posting.events, m?.role) || g.archivedAt) throw forbidden("Only admins and moderators can create events in this group.");
    const today = localDateInZone(new Date(), tzOf(campId));
    if (input.date < today)
      throw problem(422, "validation_failed", "Check the date", "Choose today or a later date.", {
        errors: [{ field: "date", code: "past", message: "Choose today or a later date." }],
      });
    const rec: EventRec = {
      id: nextId("gev"),
      groupId: g.id,
      createdBy: me,
      ...input,
      rsvpClosed: false,
      rsvps: new Map(),
      cancelled: false,
      version: 1,
    };
    db().events.set(rec.id, rec);
    postMessage(g, me, { body: `New event: ${rec.title}`, eventId: rec.id });
    notify(g, "event.created", me, { eventId: rec.id });
    return eventView(rec, me, campId, m?.role);
  },

  async updateGroupEvent(session, campId, id, eventId, input, ifMatch) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const e = db().events.get(eventId);
    if (!e || e.groupId !== g.id) throw notFound();
    if (e.createdBy !== me && !staffOf(m?.role)) throw forbidden();
    if (versionOf(ifMatch) !== String(e.version))
      throw problem(412, "version_mismatch", "Changed elsewhere", "This event changed. Review it and try again.");
    Object.assign(e, input);
    e.version++;
    notify(g, "event.updated", me, { eventId });
    return eventView(e, me, campId, m?.role);
  },

  async cancelGroupEvent(session, campId, id, eventId) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const e = db().events.get(eventId);
    if (!e || e.groupId !== g.id) throw notFound();
    if (e.createdBy !== me && !staffOf(m?.role)) throw forbidden();
    e.cancelled = true;
    notify(g, "event.cancelled", me, { eventId });
  },

  async rsvp(session, campId, id, eventId, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const e = db().events.get(eventId);
    if (!e || e.groupId !== g.id || e.cancelled) throw notFound();
    const view = eventView(e, me, campId, m?.role);
    if (view.rsvpClosed || view.past) throw conflict("rsvp_closed", "RSVPs for this event have closed.");
    const guests = e.allowGuests ? Math.max(0, Math.min(10, input.guests)) : 0;
    if (input.status === "going" && e.capacity) {
      const mine = e.rsvps.get(me);
      const others = view.going - (mine?.status === "going" ? 1 + mine.guests : 0);
      if (others + 1 + guests > e.capacity)
        throw conflict("capacity_reached", `This event is full. ${view.going} people are going.`, eventView(e, me, campId, m?.role));
    }
    e.rsvps.set(me, { status: input.status, guests: input.status === "going" ? guests : 0 });
    notify(g, "rsvp.changed", me, { eventId });
    return eventView(e, me, campId, m?.role);
  },

  async signups(session, campId, id) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "member");
    return { items: [...db().signups.values()].filter((s) => s.groupId === g.id).map((s) => signupView(s, me)) };
  },

  async createSignup(session, campId, id, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    if (!allowed(g.posting.events, m?.role) || g.archivedAt)
      throw forbidden("Only admins and moderators can create sign-up sheets in this group.");
    const sid = nextId("sgn");
    const rec: SignupRec = {
      id: sid,
      groupId: g.id,
      createdBy: me,
      title: input.title,
      description: input.description,
      slots: input.slots.map((s, i) => ({ id: `${sid}_s${i}`, ...s, claimedBy: [] })),
    };
    db().signups.set(sid, rec);
    notify(g, "signup.updated", me);
    return signupView(rec, me);
  },

  async claimSlot(session, campId, id, signupId, slotId, claim) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "member");
    const s = db().signups.get(signupId);
    const slot = s?.slots.find((x) => x.id === slotId);
    if (!s || s.groupId !== g.id || !slot) throw notFound();
    if (claim) {
      if (slot.claimedBy.includes(me)) throw conflict("duplicate", "You're already signed up for this slot.");
      // Mock scenario: the one-place finish-line slot is taken by someone else between read and claim.
      if (slot.label === "Finish line timer" && slot.claimedBy.length === 0) slot.claimedBy.push("x_viktor");
      if (slot.claimedBy.length >= slot.capacity)
        throw conflict("slot_full", `${slot.label} filled up a moment ago. Pick another slot.`, signupView(s, me));
      slot.claimedBy.push(me);
    } else slot.claimedBy = slot.claimedBy.filter((x) => x !== me);
    notify(g, "signup.updated", me);
    return signupView(s, me);
  },

  async todos(session, campId, id) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    return { items: [...db().todos.values()].filter((t) => t.groupId === g.id).map((t) => todoView(t, me, campId, m?.role)) };
  },

  async createTodo(session, campId, id, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    if (g.archivedAt) throw problem(403, "archived", "Archived", "This group is archived.");
    if (input.assigneeId && !g.members.has(input.assigneeId))
      throw problem(422, "validation_failed", "Check the assignee", "Choose a group member.");
    const rec: TodoRec = { id: nextId("todo"), groupId: g.id, createdBy: me, ...input, done: false, version: 1 };
    db().todos.set(rec.id, rec);
    notify(g, "todo.created", me, { todoId: rec.id });
    return todoView(rec, me, campId, m?.role);
  },

  async updateTodo(session, campId, id, todoId, input, key) {
    const { g, me, m } = groupFor(session, campId, id, "member");
    const run = () => {
      const t = db().todos.get(todoId);
      if (!t || t.groupId !== g.id) throw notFound();
      if (g.archivedAt) throw problem(403, "archived", "Archived", "This group is archived.");
      const onlyTick = Object.keys(input).every((k) => k === "done");
      if (!onlyTick && t.createdBy !== me && t.assigneeId !== me && !staffOf(m?.role)) throw forbidden();
      Object.assign(t, input);
      t.version++;
      notify(g, "todo.updated", me, { todoId });
      return todoView(t, me, campId, m?.role);
    };
    return key ? idem(`${me}:${key}`, run) : run();
  },

  async deleteTodo(session, campId, id, todoId) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const t = db().todos.get(todoId);
    if (!t || t.groupId !== g.id) throw notFound();
    if (t.createdBy !== me && !staffOf(m?.role)) throw forbidden();
    db().todos.delete(todoId);
    notify(g, "todo.deleted", me, { todoId });
  },

  async lists(session, campId, id) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    return { items: [...db().lists.values()].filter((l) => l.groupId === g.id).map((l) => listView(l, me, m?.role)) };
  },

  async createList(session, campId, id, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    if (g.archivedAt) throw problem(403, "archived", "Archived", "This group is archived.");
    const rec: ListRec = { id: nextId("lst"), groupId: g.id, createdBy: me, name: input.name.trim(), kind: input.kind, items: [] };
    db().lists.set(rec.id, rec);
    return listView(rec, me, m?.role);
  },

  async deleteList(session, campId, id, listId) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const l = db().lists.get(listId);
    if (!l || l.groupId !== g.id) throw notFound();
    if (l.createdBy !== me && !staffOf(m?.role)) throw forbidden();
    db().lists.delete(listId);
  },

  async addListItem(session, campId, id, listId, input) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const l = db().lists.get(listId);
    if (!l || l.groupId !== g.id) throw notFound();
    l.items.push({ id: nextId("item"), text: input.text.trim(), quantity: input.quantity?.trim() || undefined, createdBy: me });
    notify(g, "list.updated", me, { listId });
    return listView(l, me, m?.role);
  },

  async tickListItem(session, campId, id, listId, itemId, checked, key) {
    const { g, me, m } = groupFor(session, campId, id, "member");
    const run = () => {
      const l = db().lists.get(listId);
      const it = l?.items.find((x) => x.id === itemId);
      if (!l || l.groupId !== g.id || !it) throw notFound();
      it.checkedBy = checked ? me : undefined;
      notify(g, "list.updated", me, { listId });
      return listView(l, me, m?.role);
    };
    return key ? idem(`${me}:${key}`, run) : run();
  },

  async removeListItem(session, campId, id, listId, itemId) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const l = db().lists.get(listId);
    if (!l || l.groupId !== g.id) throw notFound();
    const it = l.items.find((x) => x.id === itemId);
    if (it && it.createdBy !== me && l.createdBy !== me && !staffOf(m?.role)) throw forbidden();
    l.items = l.items.filter((x) => x.id !== itemId);
    return listView(l, me, m?.role);
  },

  async groupMedia(session, campId, id, kind) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const all = mediaOf(g, me, m?.role);
    return {
      items: all.filter((x) =>
        kind === "media" ? x.kind === "image" || x.kind === "video" : kind === "files" ? x.kind === "file" : x.kind === "link",
      ),
    };
  },

  async removeGroupMedia(session, campId, id, mediaId) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "member");
    const [messageId, attId] = mediaId.split(":");
    const msg = findMsg(g, messageId!);
    if (msg.authorId !== me && !staffOf(m?.role)) throw forbidden();
    if (attId === "link") msg.body = msg.body.replace(/https?:\/\/\S+/, "").replace(/:\s*$/, "");
    else msg.attachments = msg.attachments.filter((a) => a.id !== attId);
    msg.version++;
    notify(g, "message.updated", me, { messageId });
  },

  async setMemberRole(session, campId, id, userId, role) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "admin");
    const target = g.members.get(userId);
    if (!target) throw notFound();
    lastAdminGuard(g, userId, role);
    target.role = role;
    notify(g, "member.role_changed", me, { userId });
  },

  async removeGroupMember(session, campId, id, userId, ban) {
    await delay();
    const { g, me, m } = groupFor(session, campId, id, "moderator");
    const target = g.members.get(userId);
    if (!target) throw notFound();
    if (m?.role === "moderator" && target.role !== "member") throw forbidden("Moderators can remove members only.");
    lastAdminGuard(g, userId);
    dropMember(g, userId);
    if (ban) g.banned.add(userId);
    notify(g, "member.removed", me, { userId });
  },

  async joinRequests(session, campId, id) {
    await delay();
    const { g } = groupFor(session, campId, id, "moderator");
    return {
      // Decided requests leave the list, except one another moderator decided during review (409 already_decided).
      items: g.requests.map((r) => ({ id: r.id, person: ref(r.personId), message: r.message, requestedAt: new Date(r.at).toISOString() })),
    };
  },

  async decideJoinRequest(session, campId, id, requestId, decision) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "moderator");
    const r = g.requests.find((x) => x.id === requestId);
    if (!r) throw notFound();
    if (r.decided) {
      const who = personName(r.decided.by);
      g.requests = g.requests.filter((x) => x.id !== requestId);
      throw conflict("already_decided", `${who} already ${r.decided.decision === "approve" ? "approved" : "declined"} this request.`);
    }
    r.decided = { by: me, decision };
    g.requests = g.requests.filter((x) => x.id !== requestId);
    if (decision === "approve") joinMember(g, r.personId);
    notify(g, "join_request.decided", me, { requestId });
  },

  async inviteLink(session, campId, id) {
    await delay();
    const { g, m } = groupFor(session, campId, id, "member");
    if (g.visibility !== "public" && !staffOf(m?.role)) throw forbidden("Only group admins and moderators can see the invite link.");
    return inviteView(g);
  },

  async updateInviteLink(session, campId, id, input) {
    await delay();
    const { g } = groupFor(session, campId, id, "admin");
    if (input.enabled !== undefined) g.invite.enabled = input.enabled;
    if (input.expiresAt !== undefined) g.invite.expiresAt = input.expiresAt ? Date.parse(input.expiresAt) : undefined;
    return inviteView(g);
  },

  async resetInviteLink(session, campId, id) {
    await delay();
    const { g } = groupFor(session, campId, id, "admin");
    g.invite.code = `${g.invite.code.slice(0, 3)}${Date.now().toString(36).slice(-4).toUpperCase()}`;
    g.invite.uses = 0;
    return inviteView(g);
  },

  async inviteToGroup(session, campId, id, userIds) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "moderator");
    const already = userIds.filter((u) => g.members.has(u));
    if (already.length) throw problem(422, "validation_failed", "Check the invitees", `${personName(already[0]!)} is already a member.`);
    for (const u of userIds.slice(0, 50)) {
      if (isMinor(u) || g.directInvites.some((d) => d.personId === u)) continue;
      g.directInvites.push({
        id: nextId("inv"),
        personId: u,
        by: me,
        code: `${g.invite.code}${g.directInvites.length + 1}`,
        at: Date.now(),
      });
    }
    return inviteView(g);
  },

  async cancelInvite(session, campId, id, inviteId) {
    await delay();
    const { g } = groupFor(session, campId, id, "moderator");
    g.directInvites = g.directInvites.filter((d) => d.id !== inviteId);
    return inviteView(g);
  },

  async groupReports(session, campId, id) {
    await delay();
    const { g } = groupFor(session, campId, id, "moderator");
    const items = [...db().reports.values()]
      .filter((r) => r.groupId === g.id)
      .sort((a, b) => Number(a.status === "closed") - Number(b.status === "closed") || b.at - a.at)
      .map((r) => ({
        id: r.id,
        category: r.category,
        message: { id: r.messageId ?? r.id, body: r.body, author: ref(r.authorId) },
        context: r.context.map((c) => ({ author: ref(c.authorId), body: c.body })),
        reportedAt: new Date(r.at).toISOString(),
        status: r.status,
        outcome: r.outcome,
      }));
    return { items };
  },

  async actOnReport(session, campId, id, reportId, action, note) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "moderator");
    const r = db().reports.get(reportId);
    if (!r || r.groupId !== g.id) throw notFound();
    if (r.status === "closed") throw conflict("already_decided", "Another moderator already handled this report.");
    if (r.race) {
      r.race = false;
      r.status = "closed";
      r.outcome = "Dismissed by Samir Tanaka";
      throw conflict("already_decided", "Samir Tanaka already dismissed this report.");
    }
    if ((action === "warn" || action === "escalate") && !note?.trim())
      throw problem(422, "validation_failed", "Add a note", "Add a note so the member or camp moderators understand why.");
    if (action === "remove_message" && r.messageId) {
      const msg = db()
        .messages.get(g.id)
        ?.find((x) => x.id === r.messageId);
      if (msg) msg.removedByModerator = true;
    }
    if (action === "remove_member" && g.members.get(r.authorId)?.role === "member") dropMember(g, r.authorId);
    r.status = "closed";
    r.outcome = {
      remove_message: "Message removed",
      warn: "Warning sent",
      remove_member: "Member removed",
      dismiss: "Dismissed",
      escalate: "Sent to camp moderators",
    }[action];
    notify(g, "report.actioned", me, { reportId });
  },

  async reportGroupContent(session, campId, id, input) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "any");
    if (input.category === "safety") {
      // Child safety skips group moderators and goes to camp safeguarding (WAL-03).
      await wallMock.reportContent(session, campId, {
        targetType: "group_message",
        targetId: input.messageId ?? g.id,
        category: "safety",
        details: input.details,
      });
      return;
    }
    const list = db().messages.get(g.id) ?? [];
    const msg = input.messageId ? list.find((x) => x.id === input.messageId) : undefined;
    const idx = msg ? list.indexOf(msg) : -1;
    const reportId = nextId("grep");
    db().reports.set(reportId, {
      id: reportId,
      groupId: g.id,
      category: input.category,
      messageId: msg?.id,
      body: msg ? msg.body || previewOf(msg, "") : `Report about the group "${g.name}"`,
      authorId: msg?.authorId ?? me,
      context:
        input.includeContext && idx > 0
          ? list.slice(Math.max(0, idx - 10), idx).map((c) => ({ authorId: c.authorId, body: c.body || previewOf(c, "") }))
          : [],
      at: Date.now(),
      status: "open",
    });
    notify(g, "report.created", me);
  },

  async setGroupAi(session, campId, id, enabled) {
    await delay();
    const { g, features } = groupFor(session, campId, id, "admin");
    if (!features.includes("ai")) throw problem(423, "plan_locked", "Premium feature", "AI features are part of the Premium plan.");
    g.ai.enabled = enabled;
  },

  async setAiConsent(session, campId, id, consent) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "member");
    if (consent) g.ai.consents.add(me);
    else g.ai.consents.delete(me);
  },

  async aiSummary(session, campId, id) {
    await delay();
    const { g, me, features } = groupFor(session, campId, id, "member");
    if (!features.includes("ai") || !g.ai.enabled) throw problem(423, "plan_locked", "Not available", "AI isn't turned on for this group.");
    if (!g.ai.consents.has(me)) throw problem(403, "consent_required", "Consent needed", "Agree to AI summaries first.");
    chargeAiUse(campId); // shared Connect AI allowance (batch 9)
    const list = (db().messages.get(g.id) ?? []).slice(-60);
    const used = list.filter((m) => g.ai.consents.has(m.authorId)).length;
    return { text: aiSummaryLines, used, leftOut: list.length - used };
  },

  async aiSuggestion(session, campId, id, kind) {
    await delay();
    const { g, me, features } = groupFor(session, campId, id, "member");
    if (!features.includes("ai") || !g.ai.enabled || !g.ai.consents.has(me))
      throw problem(403, "consent_required", "Consent needed", "Agree to AI help first.");
    const tz = tzOf(campId);
    const note = "Drafted by AI from messages of members who agreed. Review it before you post.";
    if (kind === "poll")
      return {
        kind,
        note,
        poll: {
          question: "Which distance for the Saturday long run?",
          options: ["5 km", "8 km", "10 km"],
          multiple: false,
          anonymous: false,
          allowChange: true,
        },
      };
    if (kind === "event")
      return {
        kind,
        note,
        event: {
          title: "Saturday long run",
          date: addDaysToLocalDate(localDateInZone(new Date(), tz), 4),
          startTime: "06:30",
          location: "Gate 2",
          allowGuests: false,
          description: "8 km at an easy pace.",
        },
      };
    return {
      kind,
      note,
      todos: [
        { title: "Find volunteers for the water table", reminder: "none" },
        { title: "Confirm the fun run route with the office", reminder: "none" },
      ],
    };
  },

  async archiveGroup(session, campId, id, archived) {
    await delay();
    const { g, me } = groupFor(session, campId, id, "admin");
    g.archivedAt = archived ? Date.now() : undefined;
    notify(g, "group.archived", me, { archived });
  },

  async deleteGroup(session, campId, id) {
    await delay();
    const { g } = groupFor(session, campId, id, "admin");
    db().groups.delete(g.id);
    store().groups = store().groups.filter((x) => x.id !== g.id);
  },

  async invitePreview(session, campId, code) {
    await delay();
    const v = viewer(session, campId);
    if (!v.resident) throw residentOnly();
    const upper = code.toUpperCase();
    if (upper === "EXPIRED1")
      throw problem(410, "expired", "Expired", "This invite link doesn't work anymore. Ask a group admin for a new one.");
    for (const g of db().groups.values()) {
      if (g.campId !== campId) continue;
      const direct = g.directInvites.find((d) => d.code.toUpperCase() === upper);
      if (g.invite.code.toUpperCase() !== upper && !direct) continue;
      if (!direct && (!g.invite.enabled || (g.invite.expiresAt && g.invite.expiresAt < Date.now())))
        throw problem(410, "expired", "Expired", "This invite link doesn't work anymore. Ask a group admin for a new one.");
      const banned = g.banned.has(v.me);
      return {
        group: summary(g, v.me),
        invitedBy: direct ? ref(direct.by) : undefined,
        alreadyMember: g.members.has(v.me),
        canJoin: v.verified && !banned && !g.archivedAt,
        blockedReason: banned
          ? "You can't join this group. Contact a group admin if you think this is a mistake."
          : g.archivedAt
            ? "This group was archived and isn't taking new members."
            : !v.verified
              ? "Verify your household membership to join groups."
              : undefined,
      };
    }
    throw notFound();
  },

  async acceptInvite(session, campId, code, key) {
    await delay();
    const preview = await groupsMock.invitePreview(session, campId, code);
    const v = viewer(session, campId);
    return idem(`${v.me}:${key}`, () => {
      const g = db().groups.get(preview.group.id)!;
      if (g.banned.has(v.me))
        throw problem(403, "banned", "Can't join", "You can't join this group. Contact a group admin if you think this is a mistake.");
      if (g.archivedAt) throw conflict("conflict", "This group was archived and isn't taking new members.");
      if (!v.verified) throw problem(403, "not_verified", "Verify your household", "Verify your household membership to join groups.");
      if (!g.members.has(v.me)) {
        joinMember(g, v.me);
        g.invite.uses++;
        g.directInvites = g.directInvites.filter((d) => d.personId !== v.me);
      }
      return { groupId: g.id };
    });
  },

  async declineInvite(session, campId, code) {
    await delay();
    const v = viewer(session, campId);
    const upper = code.toUpperCase();
    for (const g of db().groups.values()) {
      if (g.campId !== campId) continue;
      const before = g.directInvites.length;
      g.directInvites = g.directInvites.filter((d) => !(d.personId === v.me && d.code.toUpperCase() === upper));
      if (g.directInvites.length !== before) return;
    }
    throw notFound();
  },
};
