// Connect AI shapes (docs/api-contract.md § Connect AI) and the AI knowledge sources of ADM-17 (§ Admin).

import type { Money } from "@/lib/format/money";

export type AgentSlug =
  | "camp-guide"
  | "event-planner"
  | "committee-secretary"
  | "finance-assistant"
  | "bus-duty"
  | "household"
  | "welcome"
  | "community-insights";

export const agentSlugs: AgentSlug[] = [
  "camp-guide",
  "event-planner",
  "committee-secretary",
  "finance-assistant",
  "bus-duty",
  "household",
  "welcome",
  "community-insights",
];

export type AgentIcon = "guide" | "event" | "committee" | "finance" | "bus" | "household" | "welcome" | "insights";
export type AgentRoleGroup = "everyone" | "committees" | "finance" | "bus" | "household" | "admin";

export type Agent = {
  slug: AgentSlug;
  name: string;
  description: string;
  icon: AgentIcon;
  roleGroup: AgentRoleGroup;
  /** What the agent reads, in plain words ("Answers use Elm Crossing's published guide and policies you're allowed to read."). */
  canSee: string;
  canDo: string[];
  /** What it never does on its own (shown on first use). */
  cannotDo: string[];
  /** Up to four, built by the server from this camp's own content. */
  starterPrompts: string[];
  supportsTranscription: boolean;
  /** Who the agent is for, used in the role denial ("This assistant is for committee members and chairs."). */
  audienceLabel: string;
};

export type AiUsage = { used: number; allowance: number; remainingThisMonth: number; resetsOn: string };

export type Conversation = { id: string; agent: AgentSlug; title: string; lastMessageAt: string; createdAt: string };

export type Citation = { id: string; sourceId: string; title: string; revisionDate: string; href: string; excerpt: string };

export type ActionCategory = "spending" | "emergency_alert" | "hiring" | "private_info" | "staff_schedule" | "other";
export type ActionStatus = "pending" | "confirmed" | "declined" | "expired" | "failed";

export type AiAction = {
  id: string;
  kind: string;
  category: ActionCategory;
  title: string;
  details: { label: string; value: string; money?: Money }[];
  /** Private information this action would share, and with whom (business rule 7). */
  shares?: { what: string[]; with: string };
  confirmLabel: string;
  /** Toast and status verb after success ("Request approved"). */
  doneLabel: string;
  status: ActionStatus;
  expiresAt: string;
  /** Emergency alerts confirm twice: this is the audience named in the dialog. */
  audience?: string;
  result?: { href: string; label: string };
  error?: { code: string; detail: string };
};

export type AiChart = {
  type: "bar" | "line";
  title: string;
  labels: string[];
  series: { label: string; data: number[] }[];
  format: "number" | "percent";
};

export type Grounding = "sourced" | "no_authoritative_answer" | "not_applicable";

export type AiMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  status: "streaming" | "complete" | "stopped" | "failed";
  citations: Citation[];
  grounding?: Grounding;
  actions: AiAction[];
  chart?: AiChart;
  createdAt: string;
};

export type StreamEvent =
  | { type: "message.started"; messageId: string }
  | { type: "delta"; text: string }
  | { type: "citation"; citation: Citation }
  | { type: "grounding"; status: Grounding }
  | { type: "action_proposal"; action: AiAction }
  | { type: "chart"; chart: AiChart }
  | { type: "message.completed"; message: AiMessage }
  | { type: "error"; code: string; detail: string };

/** One read of an answer's stream from `cursor` on. `done` once completed, stopped or failed. */
export type StreamChunk = { events: StreamEvent[]; cursor: number; done: boolean };

export type SendResult = { userMessage: AiMessage; assistantMessageId: string; conversation: Conversation };

export type TranscriptionMeeting = {
  meetingId: string;
  committeeName: string;
  title: string;
  startsAt: string;
  canTranscribe: boolean;
  blockedReason?: string;
};

export type AiConsent = {
  id: string;
  kind: "meeting_transcription";
  meetingId: string;
  recordedBy: { id: string; name: string };
  recordedAt: string;
};

export type Transcription = {
  id: string;
  meetingId: string;
  status: "queued" | "processing" | "ready" | "failed";
  conversationId?: string;
  messageId?: string;
  failureReason?: string;
};

// ---- ADM-17 knowledge sources ----

export type SourceKind = "guide_article" | "policy" | "document" | "upload";
export type SourceAudience = { type: "camp" | "residents" | "roles"; roleKeys?: string[] };

export type AiSource = {
  id: string;
  title: string;
  kind: SourceKind;
  origin?: { type: "guide_article"; id: string; href: string };
  revisionDate: string;
  audience: SourceAudience;
  published: boolean;
  ingestion: { status: "queued" | "processing" | "ready" | "failed"; error?: string; chunkCount?: number; lastIndexedAt?: string };
  version: number;
};

export type SourceCandidate = { type: "guide_article"; id: string; title: string; revisionDate: string; audience: SourceAudience };

/** Retention of AI data (open question AI-6): how long conversations and meeting audio are kept. */
export type AiRetention = {
  conversationDays: 30 | 90 | 180 | 365;
  meetingAudioDays: 0 | 7 | 30;
  transcriptDays: 30 | 90 | 365;
  allowTranscription: boolean;
  version: number;
};
