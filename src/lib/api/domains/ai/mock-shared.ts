// Connect AI mock: the in-memory store, who may use which agent, the agent catalogue and the monthly allowance.

import "server-only";
import { aiAllowanceSeed, aiMeetings, aiSeedConversations, guideFacts } from "@/demo-data/ai";
import { hcMembers } from "@/demo-data/home-connect";
import { guideSeed, type SeedArticle } from "@/demo-data/guide";
import type { Session } from "../../contract";
import { forbidden, problem } from "../../errors";
import { accessIn, defineDomainStore } from "../../mock/core";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import type { Access } from "@/lib/permissions/access";
import type {
  Agent,
  AgentSlug,
  AiAction,
  AiConsent,
  AiMessage,
  AiRetention,
  AiSource,
  Conversation,
  StreamEvent,
  Transcription,
} from "./types";

export type ExecKind =
  | "event_draft"
  | "minutes_draft"
  | "create_tasks"
  | "finance_approve"
  | "shift_claim"
  | "emergency_notice"
  | "hc_task"
  | "grocery_list"
  | "staff_schedule"
  | "hire_invite"
  | "share_private"
  | "join_group";

export type StoredAction = {
  action: AiAction;
  campId: string;
  ownerId: string;
  conversationId: string;
  exec: ExecKind;
  payload: Record<string, unknown>;
};

/** An answer being streamed: its events with the time each becomes readable. */
export type StoredStream = { events: { at: number; ev: StreamEvent }[]; stoppedAt?: number; final: AiMessage };

export type StoredConversation = Conversation & { campId: string; ownerId: string; messages: AiMessage[]; streaming?: string };

function seedConversations(): Map<string, StoredConversation> {
  const map = new Map<string, StoredConversation>();
  for (const c of aiSeedConversations) {
    const at = new Date(Date.now() - c.hoursAgo * 3_600_000).toISOString();
    const messages: AiMessage[] = [];
    for (const [i, t] of c.turns.entries()) {
      messages.push({ id: `${c.id}_q${i}`, role: "user", text: t.q, status: "complete", citations: [], actions: [], createdAt: at });
      const fact = t.factIndex !== undefined ? guideFacts[t.factIndex] : undefined;
      const article = fact ? guideSeed.find((a) => a.id === fact.articleId) : undefined;
      messages.push({
        id: `${c.id}_a${i}`,
        role: "assistant",
        text: fact
          ? fact.answer
          : "Here's how Thursday could look while Divya Pillai is off. I'd move the laundry and the floors to Friday morning.",
        status: "complete",
        grounding: fact ? "sourced" : "not_applicable",
        citations: article && fact ? [citationFor(article, fact.excerpt)] : [],
        actions: t.expiredAction
          ? [
              {
                id: `${c.id}_act${i}`,
                kind: "staff_schedule",
                category: "staff_schedule",
                title: "Move Thursday's tasks to Friday",
                details: [
                  { label: "Staff", value: "Divya Pillai" },
                  { label: "Change", value: "Laundry and floors move from Thursday to Friday morning" },
                ],
                confirmLabel: "Change schedule",
                doneLabel: "Schedule changed",
                status: "pending",
                expiresAt: new Date(Date.now() - (c.hoursAgo - 0.25) * 3_600_000).toISOString(),
              },
            ]
          : [],
        createdAt: at,
      });
    }
    map.set(c.id, {
      id: c.id,
      campId: c.campId,
      ownerId: c.ownerId,
      agent: c.agent as AgentSlug,
      title: c.title,
      createdAt: at,
      lastMessageAt: at,
      messages,
    });
  }
  return map;
}

export function citationFor(a: SeedArticle, excerpt: string) {
  return {
    id: `cit_${a.id}`,
    sourceId: `src_${a.id}`,
    title: a.title,
    revisionDate: a.revisedOn ?? a.updatedAt.slice(0, 10),
    href: `/guide/${a.slug}`,
    excerpt,
  };
}

function seedSources(): Map<string, AiSource> {
  const map = new Map<string, AiSource>();
  for (const a of guideSeed.filter((x) => x.published)) {
    map.set(`src_${a.id}`, {
      id: `src_${a.id}`,
      title: a.title,
      kind: a.category === "policies" ? "policy" : "guide_article",
      origin: { type: "guide_article", id: a.id, href: `/guide/${a.slug}` },
      revisionDate: a.revisedOn ?? a.updatedAt.slice(0, 10),
      audience: a.audience ? { type: "roles", roleKeys: a.audience } : { type: "camp" },
      published: true,
      ingestion: { status: "ready", chunkCount: 4 + a.blocks.length, lastIndexedAt: a.updatedAt },
      version: 1,
    });
    (map.get(`src_${a.id}`) as AiSource & { campId?: string }).campId = a.campId;
  }
  const upload = (
    id: string,
    campId: string,
    title: string,
    status: "failed" | "ready",
    error?: string,
  ): AiSource & { campId: string } => ({
    id,
    campId,
    title,
    kind: "upload",
    revisionDate: "2026-11-02",
    audience: { type: "residents" },
    published: status === "ready",
    ingestion: {
      status,
      error,
      chunkCount: status === "ready" ? 12 : undefined,
      lastIndexedAt: status === "ready" ? "2026-11-02T09:00:00Z" : undefined,
    },
    version: 1,
  });
  map.set(
    "src_up_elm_clubhouse",
    upload(
      "src_up_elm_clubhouse",
      "camp_elm",
      "Clubhouse booking handbook",
      "failed",
      "The PDF is password-protected. Upload a copy without a password.",
    ),
  );
  map.set("src_up_elm_welcome", upload("src_up_elm_welcome", "camp_elm", "New residents' pack 2026", "ready"));
  return map;
}

export const aiDb = defineDomainStore("ai", () => ({
  seq: 0,
  conversations: seedConversations(),
  streams: new Map<string, StoredStream>(),
  actions: new Map<string, StoredAction>(),
  idempotency: new Map<string, unknown>(),
  usage: new Map(Object.entries(aiAllowanceSeed).map(([k, v]) => [k, { ...v }])),
  sends: new Map<string, number[]>(),
  consents: new Map<string, AiConsent>(
    aiMeetings
      .filter((m) => m.consentBy)
      .map((m) => [
        m.id,
        {
          id: `cns_${m.id}`,
          kind: "meeting_transcription" as const,
          meetingId: m.id,
          recordedBy: { id: m.consentBy!, name: "Chidi Okafor" },
          recordedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        },
      ]),
  ),
  transcriptions: new Map<
    string,
    Transcription & { campId: string; ownerId: string; startedAt: number; meetingTitle: string; delivered?: boolean }
  >(),
  sources: seedSources() as Map<string, AiSource & { campId?: string }>,
  retention: new Map<string, AiRetention>(),
  decidedRequests: new Set<string>(),
  filledShifts: new Set<string>(),
  claimedShifts: new Set<string>(),
  revoked: new Set<string>(),
}));

export const nextAiId = (prefix: string) => `${prefix}_${++aiDb().seq}${Math.random().toString(36).slice(2, 6)}`;

// ---- Who may use which agent (business rule 3; the server decides, the UI only lists what it gets) ----

export type AiWho = ReturnType<typeof aiWho>;

export function aiWho(s: Session, campId: string) {
  const { person, camp, access } = accessIn(s, campId);
  const features = featuresOf(camp.plan);
  if (!features.includes("ai"))
    throw problem(423, "plan_locked", "Premium feature", "Connect AI is part of the Premium plan.", { current: { feature: "ai" } });
  const membership = person.memberships.find((m) => m.campId === campId)!;
  return { person, camp, access, membership, householdId: membership.householdId, revoked: aiDb().revoked.has(person.id) };
}

const featuresOf = (plan: Parameters<typeof featuresForPlan>[0]) => featuresForPlan(plan) as string[];

const has = (a: Access, ...keys: string[]) => a.permissions.some((p) => keys.includes(p.key));
const role = (a: Access, ...roles: string[]) => a.roles.some((r) => roles.includes(r.role));

export function eligible(w: AiWho, slug: AgentSlug): boolean {
  const a = w.access;
  const admin = has(a, "admin.access");
  const coordinator = role(a, "coordinator") && !w.revoked;
  switch (slug) {
    case "camp-guide":
      return true;
    case "event-planner":
      return admin || has(a, "event.create");
    case "committee-secretary":
      return admin || has(a, "committee.view", "committee.manage") || role(a, "committee_chair", "committee_member") || coordinator;
    case "finance-assistant":
      return admin || has(a, "finance.view", "finance.request") || coordinator;
    case "bus-duty":
      return admin || has(a, "bus.participate", "bus.shift.claim", "bus.coordinate");
    case "household":
      return !!w.householdId && hcMembers.some((m) => m.householdId === w.householdId && m.personId === w.person.id);
    case "welcome":
      return !!w.householdId;
    case "community-insights":
      return admin || (coordinator && has(a, "reports.view"));
  }
}

export function requireAgent(w: AiWho, slug: AgentSlug) {
  if (!eligible(w, slug))
    throw forbidden(`This assistant is for ${catalog[slug].audienceLabel}. Your role in this camp doesn't include it.`);
}

type CatalogEntry = Omit<Agent, "slug" | "starterPrompts" | "canSee"> & { canSee: (camp: string) => string };

export const catalog: Record<AgentSlug, CatalogEntry> = {
  "camp-guide": {
    name: "Camp Guide Assistant",
    description: "Answers questions from the Camp Guide, with the source and revision date",
    icon: "guide",
    roleGroup: "everyone",
    canSee: (c) => `Answers use ${c}'s published guide and policies you're allowed to read.`,
    canDo: [
      "Answer questions about camp rules, policies, contacts and facilities",
      "Show the guide page and revision date each answer comes from",
    ],
    cannotDo: [
      "Guess when the guide doesn't cover something: it tells you and points you to the camp office",
      "Change anything in the camp",
    ],
    supportsTranscription: false,
    audienceLabel: "everyone in the camp",
  },
  "event-planner": {
    name: "Event Planner",
    description: "Turns a budget, audience, place and date into a proposal, supplies, agenda and staffing",
    icon: "event",
    roleGroup: "committees",
    canSee: () => "Answers use events, facility availability and budgets you're allowed to see.",
    canDo: ["Draft a proposal with supplies, agenda and staffing", "Save an event draft for you to review in the event builder"],
    cannotDo: ["Publish an event or book a facility without you", "Spend money"],
    supportsTranscription: false,
    audienceLabel: "people who can create events",
  },
  "committee-secretary": {
    name: "Committee Secretary",
    description: "Turns notes or a recording into minutes, decisions, tasks and follow-ups",
    icon: "committee",
    roleGroup: "committees",
    canSee: () => "Answers use the meetings, agendas, minutes and projects of your committees.",
    canDo: [
      "Draft minutes with decisions, tasks and follow-ups",
      "Save draft minutes and create tasks after you confirm",
      "Transcribe a meeting once everyone has agreed to be recorded",
    ],
    cannotDo: ["Approve minutes: the chair still does that", "Record anyone without consent"],
    supportsTranscription: true,
    audienceLabel: "committee members and chairs",
  },
  "finance-assistant": {
    name: "Finance Assistant",
    description: "Explains budgets and requests, and prepares decisions for you to confirm",
    icon: "finance",
    roleGroup: "finance",
    canSee: () => "Answers use the budgets, requests and expenses you're allowed to see.",
    canDo: ["Summarise what's waiting for your decision and what's left in each budget", "Prepare an approval for you to confirm"],
    cannotDo: ["Approve spending without you", "Approve a request you submitted yourself"],
    supportsTranscription: false,
    audienceLabel: "finance officers, committee chairs and camp admins",
  },
  "bus-duty": {
    name: "Bus Duty Assistant",
    description: "Finds open duty shifts and prepares claims and notices",
    icon: "bus",
    roleGroup: "bus",
    canSee: () => "Answers use your enrollment, your shifts and the duty rules.",
    canDo: ["Find shifts that need volunteers", "Claim a shift after you confirm", "Draft a notice for families on a bus"],
    cannotDo: ["Post an emergency alert without you confirming twice"],
    supportsTranscription: false,
    audienceLabel: "bus programme families, volunteers and coordinators",
  },
  household: {
    name: "Household Assistant",
    description: "Plans tasks, groceries and meals for your household",
    icon: "household",
    roleGroup: "household",
    canSee: () => "Answers use your household's HomeConnect records only.",
    canDo: ["Create tasks and grocery lists", "Plan meals", "Prepare a staff schedule change or an invitation to work"],
    cannotDo: ["Change a staff schedule, hire anyone or share private details without you"],
    supportsTranscription: false,
    audienceLabel: "adults in a household that uses HomeConnect",
  },
  welcome: {
    name: "Welcome Assistant",
    description: "Helps new residents settle in: first steps, groups and committees",
    icon: "welcome",
    roleGroup: "everyone",
    canSee: (c) => `Answers use ${c}'s guide, the welcome checklist, public groups and committees, and events.`,
    canDo: ["Suggest first steps and groups to join", "Send a join request after you confirm"],
    cannotDo: ["Join anything for you without asking"],
    supportsTranscription: false,
    audienceLabel: "members with a household in the camp",
  },
  "community-insights": {
    name: "Community Insights",
    description: "Answers questions about the camp with charts from aggregate figures",
    icon: "insights",
    roleGroup: "admin",
    canSee: () => "Answers use camp-wide totals only, never individual records. Groups under 5 people are hidden.",
    canDo: ["Answer questions with charts and tables of camp-wide figures"],
    cannotDo: ["Show figures about individual people or households"],
    supportsTranscription: false,
    audienceLabel: "camp admins and coordinators with reports access",
  },
};

// ---- Usage ----

export function usageOf(campId: string, timeZone: string) {
  const db = aiDb();
  const u = db.usage.get(campId) ?? { allowance: 500, used: 40 };
  db.usage.set(campId, u);
  const today = localDateInZone(new Date(), timeZone);
  const resetsOn = `${addDaysToLocalDate(`${today.slice(0, 7)}-28`, 5).slice(0, 7)}-01`;
  return { used: u.used, allowance: u.allowance, remainingThisMonth: Math.max(0, u.allowance - u.used), resetsOn, record: u };
}

export const dayAt = (timeZone: string, dayOffset: number, time: string) =>
  zonedToUtc(addDaysToLocalDate(localDateInZone(new Date(), timeZone), dayOffset), time, timeZone);

export const ownConversation = (w: AiWho, id: string) => {
  const c = aiDb().conversations.get(id);
  if (!c || c.campId !== w.camp.id || c.ownerId !== w.person.id)
    throw problem(404, "not_found", "Not found", "This conversation doesn't exist or isn't yours.");
  return c;
};

export const publicConversation = (c: StoredConversation): Conversation => ({
  id: c.id,
  agent: c.agent,
  title: c.title,
  lastMessageAt: c.lastMessageAt,
  createdAt: c.createdAt,
});

/**
 * Embedded AI panels (group summaries, Household Assistant and Bus Duty Assistant suggestions) are part of the same
 * Connect AI domain: they draw on the camp's monthly allowance and answer 429 ai_quota_reached when it's used up.
 */
export function chargeAiUse(campId: string, timeZone = "UTC") {
  const u = usageOf(campId, timeZone);
  if (u.remainingThisMonth <= 0)
    throw problem(
      429,
      "ai_quota_reached",
      "Allowance used",
      `Your camp has used this month's Connect AI allowance. It resets on ${u.resetsOn}.`,
      { current: { resetsOn: u.resetsOn } },
    );
  u.record.used += 1;
}
