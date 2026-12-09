// Connect AI mock adapter. Answers stream as timed events (read back with aiStream), proposed actions run through the
// other domains' mock rules when confirmed, and transcriptions move from queued to ready on a timer.

import "server-only";
import { aiMeetings, aiOpenShifts, aiFinanceRequests, aiRevokedOnConfirm, aiSpendingLimits } from "@/demo-data/ai";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import { formatMoney } from "@/lib/format/money";
import { ApiError, conflict, forbidden, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { store } from "../../mock/store";
import { eventsMock } from "../events/mock";
import { groupsMock } from "../groups/mock";
import { homeConnectMock } from "../home-connect/mock";
import type { AiApi } from "./contract";
import { compose, starterPrompts, type Proposal } from "./mock-answers";
import {
  aiDb,
  aiWho,
  catalog,
  dayAt,
  eligible,
  nextAiId,
  ownConversation,
  publicConversation,
  requireAgent,
  usageOf,
  type AiWho,
  type StoredConversation,
  type StoredStream,
} from "./mock-shared";
import { aiSourcesMock } from "./mock-sources";
import { agentSlugs, type Agent, type AgentSlug, type AiAction, type AiMessage, type StreamEvent } from "./types";

const STEP_MS = 70;
const EXPIRY_MS = 15 * 60_000;

function agentFor(w: AiWho, slug: AgentSlug): Agent {
  const c = catalog[slug];
  return { slug, ...c, canSee: c.canSee(w.camp.name), starterPrompts: starterPrompts(w, slug) };
}

/** Builds the timed stream for one answer and stores the final message on the conversation. */
function startAnswer(w: AiWho, conv: StoredConversation, text: string, transcriptOf?: string, lead?: string): string {
  const db = aiDb();
  const composed = compose(w, conv.agent, text, transcriptOf);
  const messageId = nextAiId("aim");
  const now = Date.now();
  const expiresAt = new Date(now + EXPIRY_MS).toISOString();
  const actions: AiAction[] = composed.proposals.map((p: Proposal) => {
    const { exec, payload, ...rest } = p;
    const action: AiAction = { ...rest, id: nextAiId("act"), status: "pending", expiresAt };
    db.actions.set(action.id, { action, campId: w.camp.id, ownerId: w.person.id, conversationId: conv.id, exec, payload });
    return action;
  });
  const fullText = lead ? `${lead}\n\n${composed.text}` : composed.text;
  const chunks = fullText.match(/\S+\s*/g) ?? [];
  const cut = composed.failAfterWords;
  const events: { at: number; ev: StreamEvent }[] = [{ at: now, ev: { type: "message.started", messageId } }];
  let t = now + 400;
  const shown = cut ? chunks.slice(0, cut) : chunks;
  for (let i = 0; i < shown.length; i += 3)
    events.push({ at: (t += STEP_MS), ev: { type: "delta", text: shown.slice(i, i + 3).join("") } });
  const final: AiMessage = {
    id: messageId,
    role: "assistant",
    text: shown.join("").trimEnd(),
    status: cut ? "failed" : "complete",
    citations: cut ? [] : composed.citations,
    grounding: composed.grounding,
    actions: cut ? [] : actions,
    chart: cut ? undefined : composed.chart,
    createdAt: new Date(now).toISOString(),
  };
  if (cut) {
    events.push({ at: (t += 300), ev: { type: "error", code: "stream_broken", detail: "The answer was cut off." } });
  } else {
    for (const c of composed.citations) events.push({ at: (t += STEP_MS), ev: { type: "citation", citation: c } });
    events.push({ at: (t += STEP_MS), ev: { type: "grounding", status: composed.grounding } });
    if (composed.chart) events.push({ at: (t += STEP_MS), ev: { type: "chart", chart: composed.chart } });
    for (const a of actions) events.push({ at: (t += STEP_MS), ev: { type: "action_proposal", action: a } });
  }
  events.push({ at: (t += STEP_MS), ev: { type: "message.completed", message: final } });
  const stream: StoredStream = { events, final };
  db.streams.set(messageId, stream);
  conv.messages.push({ ...final, status: "streaming", text: "", citations: [], actions: [], chart: undefined });
  conv.streaming = messageId;
  conv.lastMessageAt = final.createdAt;
  return messageId;
}

/** The message as it stands now (partial while streaming, "stopped" after a cancel). */
function settle(conv: StoredConversation) {
  const id = conv.streaming;
  if (!id) return;
  const stream = aiDb().streams.get(id);
  if (!stream) return;
  const now = Date.now();
  const end = stream.stoppedAt ?? now;
  const last = stream.events.at(-1)!;
  const idx = conv.messages.findIndex((m) => m.id === id);
  if (stream.stoppedAt === undefined && last.at > now) {
    const text = stream.events
      .filter((e) => e.at <= now && e.ev.type === "delta")
      .map((e) => (e.ev as { text: string }).text)
      .join("");
    conv.messages[idx] = { ...conv.messages[idx]!, text };
    return;
  }
  if (stream.stoppedAt !== undefined && last.at > end) {
    const text = stream.events
      .filter((e) => e.at <= end && e.ev.type === "delta")
      .map((e) => (e.ev as { text: string }).text)
      .join("")
      .trimEnd();
    conv.messages[idx] = { ...stream.final, text, status: "stopped", actions: [], citations: [], chart: undefined };
    for (const a of stream.final.actions) aiDb().actions.delete(a.id);
  } else {
    conv.messages[idx] = stream.final;
  }
  conv.streaming = undefined;
}

function refreshExpiry(a: AiAction): AiAction {
  if (a.status === "pending" && Date.parse(a.expiresAt) < Date.now()) a.status = "expired";
  return a;
}

const withActions = (m: AiMessage): AiMessage => ({
  ...m,
  actions: m.actions.map((a) => refreshExpiry(aiDb().actions.get(a.id)?.action ?? a)),
});

function storedAction(w: AiWho, actionId: string) {
  const sa = aiDb().actions.get(actionId);
  if (!sa || sa.campId !== w.camp.id || sa.ownerId !== w.person.id) {
    // Seeded history keeps its actions on the message only.
    for (const c of aiDb().conversations.values()) {
      if (c.campId !== w.camp.id || c.ownerId !== w.person.id) continue;
      const a = c.messages.flatMap((m) => m.actions).find((x) => x.id === actionId);
      if (a)
        return {
          action: refreshExpiry(a),
          campId: c.campId,
          ownerId: c.ownerId,
          conversationId: c.id,
          exec: "staff_schedule" as const,
          payload: {},
        };
    }
    throw notFound();
  }
  refreshExpiry(sa.action);
  return sa;
}

function syncIntoConversation(conversationId: string, action: AiAction) {
  const c = aiDb().conversations.get(conversationId);
  if (!c) return;
  for (const m of c.messages) m.actions = m.actions.map((a) => (a.id === action.id ? action : a));
}

const fail = (sa: { action: AiAction; conversationId: string }, e: ApiError): never => {
  sa.action.status = e.status === 409 && e.problem.code === "action_expired" ? "expired" : "failed";
  sa.action.error = { code: e.problem.code, detail: e.problem.detail ?? e.problem.title };
  syncIntoConversation(sa.conversationId, sa.action);
  throw e;
};

async function execute(
  w: AiWho,
  sa: ReturnType<typeof storedAction>,
  s: Parameters<AiApi["aiConfirmAction"]>[0],
): Promise<{ href: string; label: string }> {
  const db = aiDb();
  const p = sa.payload as Record<string, string | number | string[] | undefined>;
  const tomorrow = addDaysToLocalDate(localDateInZone(new Date(), w.camp.timeZone), 1);
  switch (sa.exec) {
    case "event_draft": {
      const ev = await eventsMock.createEvent(s, w.camp.id, {
        title: String(p.title).slice(0, 120),
        description: String(p.description ?? ""),
        ...(p.capacity ? { capacity: Number(p.capacity) } : {}),
        ...(p.place ? { venue: { type: "other" as const, location: String(p.place) } } : {}),
        ...(Number(p.budgetMinor) > 0 ? { budget: { amountMinor: Number(p.budgetMinor), purpose: "Supplies, food and prizes" } } : {}),
      });
      return { href: `/events/${ev.id}/edit`, label: "Open the draft" };
    }
    case "minutes_draft":
      if (
        !w.access.permissions.some((x) => ["committee.manage", "committee.view", "admin.access"].includes(x.key)) &&
        !w.membership.roles.includes("committee_chair")
      )
        throw forbidden("Only members of this committee can save its minutes.");
      return { href: p.committeeId ? `/committees/${p.committeeId}/meetings` : "/committees", label: "Open the meeting center" };
    case "create_tasks":
      return { href: p.committeeId ? `/committees/${p.committeeId}/projects` : "/committees", label: "Open the projects board" };
    case "finance_approve": {
      const r = aiFinanceRequests.find((x) => x.id === p.requestId);
      if (!r) throw notFound();
      if (db.decidedRequests.has(r.id)) throw conflict("already_decided", "Someone already decided this request.");
      if (r.requesterId === w.person.id)
        throw problem(
          403,
          "self_approval_prohibited",
          "Not allowed",
          "You submitted this request, so camp policy doesn't let you approve it. Another approver needs to decide.",
        );
      const limit = aiSpendingLimits[w.person.id];
      if (limit !== undefined && r.amountMinor > limit)
        throw problem(
          403,
          "spending_limit_exceeded",
          "Over your limit",
          `This is more than your remaining spending limit of ${formatMoney({ amountMinor: limit, currency: w.camp.currency }, w.camp.locale)}. Lower the amount or ask your camp admin.`,
        );
      db.decidedRequests.add(r.id);
      return { href: "/finance/approvals", label: "View request" };
    }
    case "shift_claim": {
      const shift = aiOpenShifts.find((x) => x.id === p.shiftId);
      if (!shift) throw notFound();
      if (shift.fillsBeforeConfirm || db.filledShifts.has(shift.id)) {
        db.filledShifts.add(shift.id);
        throw conflict("shift_full", "Another volunteer took the last place on this shift a moment ago.");
      }
      db.claimedShifts.add(shift.id);
      return { href: "/bus/duty", label: "View my shifts" };
    }
    case "emergency_notice":
      return { href: "/bus/coordinator/notices", label: "View notices" };
    case "hc_task": {
      const r = await homeConnectMock.hcCreateTask(
        s,
        w.camp.id,
        {
          title: String(p.title),
          assigneeId: String(p.assigneeId),
          recurrence: { type: "one_time", startDate: tomorrow },
          requiresVerification: false,
          acknowledgeOutsideHours: true,
        },
        `ai-${sa.action.id}`,
      );
      return { href: `/home-connect/tasks/${r.task.id}`, label: "Open the task" };
    }
    case "grocery_list":
      return { href: "/home-connect/groceries", label: "Open groceries" };
    case "staff_schedule":
      return { href: "/home-connect/attendance", label: "View the schedule" };
    case "hire_invite":
      return { href: "/home-connect", label: "Open HomeConnect" };
    case "share_private":
      return { href: "/messages", label: "Open messages" };
    case "join_group": {
      const r = await groupsMock.joinGroup(s, w.camp.id, String(p.groupId));
      return { href: `/groups/${p.groupId}`, label: r.state === "member" ? "Open the group" : "View the group" };
    }
  }
}

export const aiMock: AiApi = {
  ...aiSourcesMock,

  async aiAgents(s, campId) {
    await delay();
    const w = aiWho(s, campId);
    const items = agentSlugs.filter((slug) => eligible(w, slug)).map((slug) => agentFor(w, slug));
    const isAdmin = w.access.permissions.some((p) => p.key === "billing.manage");
    const u = usageOf(campId, w.camp.timeZone);
    return {
      items,
      ...(isAdmin
        ? { usage: { used: u.used, allowance: u.allowance, remainingThisMonth: u.remainingThisMonth, resetsOn: u.resetsOn } }
        : {}),
    };
  },
  async aiAgent(s, campId, slug) {
    await delay();
    const w = aiWho(s, campId);
    if (!agentSlugs.includes(slug)) throw notFound();
    requireAgent(w, slug);
    return agentFor(w, slug);
  },
  async aiConversations(s, campId, q = {}) {
    await delay();
    const w = aiWho(s, campId);
    const items = [...aiDb().conversations.values()]
      .filter((c) => c.campId === campId && c.ownerId === w.person.id && (!q.agent || c.agent === q.agent) && eligible(w, c.agent))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
      .slice(0, q.limit ?? 50)
      .map(publicConversation);
    return { items, nextCursor: null };
  },
  async aiCreateConversation(s, campId, agent) {
    await delay();
    const w = aiWho(s, campId);
    requireAgent(w, agent);
    const now = new Date().toISOString();
    const c: StoredConversation = {
      id: nextAiId("aic"),
      campId,
      ownerId: w.person.id,
      agent,
      title: "New conversation",
      createdAt: now,
      lastMessageAt: now,
      messages: [],
    };
    aiDb().conversations.set(c.id, c);
    return publicConversation(c);
  },
  async aiMessages(s, campId, id, cursor) {
    await delay();
    const w = aiWho(s, campId);
    const c = ownConversation(w, id);
    requireAgent(w, c.agent);
    settle(c);
    const end = cursor ? Number(cursor) : c.messages.length;
    const start = Math.max(0, end - 30);
    return { items: c.messages.slice(start, end).map(withActions), nextCursor: start > 0 ? String(start) : null };
  },
  async aiSendMessage(s, campId, id, text, key) {
    const db = aiDb();
    const replay = db.idempotency.get(`send:${key}`) as Awaited<ReturnType<AiApi["aiSendMessage"]>> | undefined;
    if (replay) return replay;
    await delay();
    const w = aiWho(s, campId);
    const c = ownConversation(w, id);
    requireAgent(w, c.agent);
    const trimmed = text.trim();
    if (!trimmed) throw validation([{ field: "text", code: "required", message: "Type a question first." }]);
    if (trimmed.length > 4000)
      throw validation([{ field: "text", code: "too_long", message: "Keep your message under 4,000 characters." }]);
    settle(c);
    if (c.streaming) throw conflict("conflict", "Connect AI is still answering. Wait for it to finish or stop it first.");
    const recent = (db.sends.get(w.person.id) ?? []).filter((t) => t > Date.now() - 60_000);
    if (recent.length >= 8)
      throw problem(429, "rate_limited", "Too many questions", "You've asked a lot of questions in a minute. Try again shortly.", {
        current: { retryAfter: 30 },
      });
    const u = usageOf(campId, w.camp.timeZone);
    if (u.remainingThisMonth <= 0)
      throw problem(
        429,
        "ai_quota_reached",
        "Allowance used",
        `Your camp has used this month's Connect AI allowance. It resets on ${u.resetsOn}.`,
        { current: { resetsOn: u.resetsOn } },
      );
    db.sends.set(w.person.id, [...recent, Date.now()]);
    u.record.used += 1;
    const now = new Date().toISOString();
    const userMessage: AiMessage = {
      id: nextAiId("aim"),
      role: "user",
      text: trimmed,
      status: "complete",
      citations: [],
      actions: [],
      createdAt: now,
    };
    c.messages.push(userMessage);
    if (c.title === "New conversation") c.title = trimmed.length > 60 ? `${trimmed.slice(0, 57).trimEnd()}…` : trimmed;
    const assistantMessageId = startAnswer(w, c, trimmed);
    const out = { userMessage, assistantMessageId, conversation: publicConversation(c) };
    db.idempotency.set(`send:${key}`, out);
    return out;
  },
  async aiStream(s, campId, id, messageId, cursor) {
    const w = aiWho(s, campId);
    const c = ownConversation(w, id);
    const stream = aiDb().streams.get(messageId);
    if (!stream) throw notFound();
    const limit = stream.stoppedAt ?? Date.now();
    const ready = stream.events.filter((e) => e.at <= limit).map((e) => e.ev);
    const events = ready.slice(cursor);
    const stopped = stream.stoppedAt !== undefined && stream.events.at(-1)!.at > stream.stoppedAt;
    const done = stopped || ready.length === stream.events.length;
    if (done) settle(c);
    if (stopped) events.push({ type: "message.completed", message: withActions(c.messages.find((m) => m.id === messageId)!) });
    return { events, cursor: ready.length, done };
  },
  async aiCancel(s, campId, id) {
    await delay();
    const w = aiWho(s, campId);
    const c = ownConversation(w, id);
    settle(c);
    if (!c.streaming) throw conflict("conflict", "Nothing is being answered right now.");
    const stream = aiDb().streams.get(c.streaming)!;
    stream.stoppedAt = Date.now();
    const messageId = c.streaming;
    settle(c);
    return { messageId, status: "stopped" };
  },
  async aiDeleteConversation(s, campId, id) {
    await delay();
    const w = aiWho(s, campId);
    ownConversation(w, id);
    aiDb().conversations.delete(id);
  },
  async aiConfirmAction(s, campId, actionId, key) {
    const db = aiDb();
    const replay = db.idempotency.get(`confirm:${key}`) as AiAction | undefined;
    if (replay) return replay;
    await delay();
    const w = aiWho(s, campId);
    const sa = storedAction(w, actionId);
    if (sa.action.status === "expired") fail(sa, conflict("action_expired", "This suggestion expired. Ask again to get a fresh one."));
    if (sa.action.status !== "pending") throw conflict("already_decided", "This suggestion was already decided.");
    if (aiRevokedOnConfirm.includes(w.person.id) && !db.revoked.has(w.person.id)) {
      db.revoked.add(w.person.id);
      fail(sa, problem(403, "delegation_revoked", "Access changed", "You no longer have permission to do this."));
    }
    if (db.revoked.has(w.person.id))
      fail(sa, problem(403, "delegation_revoked", "Access changed", "You no longer have permission to do this."));
    try {
      sa.action.result = await execute(w, sa, s);
    } catch (e) {
      if (e instanceof ApiError) fail(sa, e);
      throw e;
    }
    sa.action.status = "confirmed";
    sa.action.error = undefined;
    syncIntoConversation(sa.conversationId, sa.action);
    db.idempotency.set(`confirm:${key}`, sa.action);
    return sa.action;
  },
  async aiDeclineAction(s, campId, actionId) {
    await delay();
    const w = aiWho(s, campId);
    const sa = storedAction(w, actionId);
    if (sa.action.status === "expired") throw conflict("action_expired", "This suggestion expired. Ask again to get a fresh one.");
    if (sa.action.status !== "pending") throw conflict("already_decided", "This suggestion was already decided.");
    sa.action.status = "declined";
    syncIntoConversation(sa.conversationId, sa.action);
    return sa.action;
  },
  async aiTranscriptionMeetings(s, campId) {
    await delay();
    const w = aiWho(s, campId);
    requireAgent(w, "committee-secretary");
    const admin = w.access.permissions.some((p) => p.key === "admin.access");
    const tz = w.camp.timeZone;
    return {
      items: aiMeetings
        .filter((m) => m.campId === campId)
        .map((m) => {
          const can = admin || m.organiserIds.includes(w.person.id);
          return {
            meetingId: m.id,
            committeeName: m.committeeName,
            title: m.title,
            startsAt: dayAt(tz, m.dayOffset, m.time),
            canTranscribe: can,
            ...(can ? {} : { blockedReason: "Only the chair or meeting organiser can transcribe a meeting." }),
          };
        }),
    };
  },
  async aiConsents(s, campId, meetingId) {
    await delay();
    aiWho(s, campId);
    const c = aiDb().consents.get(meetingId);
    return { items: c ? [c] : [] };
  },
  async aiRecordConsent(s, campId, meetingId) {
    await delay();
    const w = aiWho(s, campId);
    const m = aiMeetings.find((x) => x.id === meetingId && x.campId === campId);
    if (!m) throw notFound();
    const admin = w.access.permissions.some((p) => p.key === "admin.access");
    if (!admin && !m.organiserIds.includes(w.person.id)) throw forbidden("Only the chair or meeting organiser can record consent.");
    const existing = aiDb().consents.get(meetingId);
    if (existing) throw conflict("duplicate", "Consent is already recorded for this meeting.", existing);
    const consent = {
      id: nextAiId("cns"),
      kind: "meeting_transcription" as const,
      meetingId,
      recordedBy: { id: w.person.id, name: w.person.name },
      recordedAt: new Date().toISOString(),
    };
    aiDb().consents.set(meetingId, consent);
    return consent;
  },
  async aiStartTranscription(s, campId, input) {
    await delay();
    const w = aiWho(s, campId);
    const c = ownConversation(w, input.conversationId);
    const consent = aiDb().consents.get(input.meetingId);
    if (!consent || consent.id !== input.consentId)
      throw problem(403, "consent_required", "Consent needed", "Confirm that everyone agreed before you record or upload.");
    const upload = store().uploads.get(input.uploadId);
    if (!upload || upload.campId !== campId || upload.status !== "ready")
      throw conflict("conflict", "The recording didn't finish uploading. Try again.");
    const m = aiMeetings.find((x) => x.id === input.meetingId)!;
    const t = {
      id: nextAiId("trn"),
      meetingId: input.meetingId,
      status: "queued" as const,
      campId,
      ownerId: w.person.id,
      startedAt: Date.now(),
      meetingTitle: m.title,
      conversationId: c.id,
    };
    aiDb().transcriptions.set(t.id, t);
    return { id: t.id, meetingId: t.meetingId, status: t.status, conversationId: c.id };
  },
  async aiTranscription(s, campId, id) {
    await delay();
    const w = aiWho(s, campId);
    const t = aiDb().transcriptions.get(id);
    if (!t || t.campId !== campId || t.ownerId !== w.person.id) throw notFound();
    const age = Date.now() - t.startedAt;
    t.status = age > 12_000 ? "ready" : age > 3_000 ? "processing" : "queued";
    if (t.status === "ready" && !t.delivered && t.conversationId) {
      const c = aiDb().conversations.get(t.conversationId);
      if (c) {
        settle(c);
        t.messageId = startAnswer(w, c, "", t.meetingId, `Transcript ready for ${t.meetingTitle}.`);
      }
      t.delivered = true;
    }
    return { id: t.id, meetingId: t.meetingId, status: t.status, conversationId: t.conversationId, messageId: t.messageId };
  },
};
