import type { Session } from "../../contract";
import type {
  Agent,
  AgentSlug,
  AiConsent,
  AiAction,
  AiMessage,
  AiRetention,
  AiSource,
  AiUsage,
  Conversation,
  SendResult,
  SourceAudience,
  SourceCandidate,
  SourceKind,
  StreamChunk,
  Transcription,
  TranscriptionMeeting,
} from "./types";

// Connect AI (AI-01, AI-02) and AI knowledge sources (ADM-17). Every call needs the `ai` feature (423 plan_locked).
// Answers stream: the mock emits the same events on timers, the http adapter relays the API's text/event-stream.
export interface AiApi {
  // GET /camps/{campId}/ai/agents (usage for admins only)
  aiAgents(s: Session, campId: string): Promise<{ items: Agent[]; usage?: AiUsage }>;
  // GET /camps/{campId}/ai/agents/{agent} (403 forbidden when the role doesn't include it)
  aiAgent(s: Session, campId: string, agent: AgentSlug): Promise<Agent>;
  // GET /camps/{campId}/ai/conversations?agent&limit
  aiConversations(
    s: Session,
    campId: string,
    query?: { agent?: AgentSlug; limit?: number },
  ): Promise<{ items: Conversation[]; nextCursor: string | null }>;
  // POST /camps/{campId}/ai/conversations
  aiCreateConversation(s: Session, campId: string, agent: AgentSlug): Promise<Conversation>;
  // GET /camps/{campId}/ai/conversations/{id}/messages?cursor&limit (returned oldest first for display)
  aiMessages(
    s: Session,
    campId: string,
    conversationId: string,
    cursor?: string | null,
  ): Promise<{ items: AiMessage[]; nextCursor: string | null }>;
  // POST /camps/{campId}/ai/conversations/{id}/messages (Idempotency-Key; 409 conflict, 429 rate_limited / ai_quota_reached)
  aiSendMessage(s: Session, campId: string, conversationId: string, text: string, key: string): Promise<SendResult>;
  /** Reads the answer's stream events from `cursor` on (the SSE body of the POST above, relayed). */
  aiStream(s: Session, campId: string, conversationId: string, messageId: string, cursor: number): Promise<StreamChunk>;
  // POST /camps/{campId}/ai/conversations/{id}/cancel
  aiCancel(s: Session, campId: string, conversationId: string): Promise<{ messageId: string; status: "stopped" }>;
  // DELETE /camps/{campId}/ai/conversations/{id}
  aiDeleteConversation(s: Session, campId: string, conversationId: string): Promise<void>;
  // POST /camps/{campId}/ai/actions/{actionId}/confirm (Idempotency-Key; runs through the normal domain rules)
  aiConfirmAction(s: Session, campId: string, actionId: string, key: string): Promise<AiAction>;
  // POST /camps/{campId}/ai/actions/{actionId}/decline
  aiDeclineAction(s: Session, campId: string, actionId: string): Promise<AiAction>;
  // GET /camps/{campId}/ai/transcription-meetings
  aiTranscriptionMeetings(s: Session, campId: string): Promise<{ items: TranscriptionMeeting[] }>;
  // GET /camps/{campId}/ai/consents?kind=meeting_transcription&meetingId
  aiConsents(s: Session, campId: string, meetingId: string): Promise<{ items: AiConsent[] }>;
  // POST /camps/{campId}/ai/consents
  aiRecordConsent(s: Session, campId: string, meetingId: string): Promise<AiConsent>;
  // POST /camps/{campId}/ai/transcriptions (403 consent_required)
  aiStartTranscription(
    s: Session,
    campId: string,
    input: { meetingId: string; uploadId: string; consentId: string; conversationId: string },
  ): Promise<Transcription>;
  // GET /camps/{campId}/ai/transcriptions/{id}
  aiTranscription(s: Session, campId: string, transcriptionId: string): Promise<Transcription>;

  // ---- ADM-17 knowledge sources and retention ----
  aiSources(s: Session, campId: string, query?: { kind?: SourceKind; q?: string }): Promise<{ items: AiSource[]; total: number }>;
  aiSourceCandidates(s: Session, campId: string): Promise<{ items: SourceCandidate[] }>;
  aiAddSource(
    s: Session,
    campId: string,
    input:
      | { origin: { type: "guide_article"; id: string } }
      | { uploadId: string; title: string; revisionDate: string; audience: SourceAudience },
  ): Promise<AiSource>;
  aiUpdateSource(
    s: Session,
    campId: string,
    sourceId: string,
    input: { published?: boolean; title?: string; revisionDate?: string; audience?: SourceAudience },
    version: number,
  ): Promise<AiSource>;
  aiReindexSource(s: Session, campId: string, sourceId: string): Promise<AiSource>;
  aiDeleteSource(s: Session, campId: string, sourceId: string): Promise<void>;
  // GET/PUT /camps/{campId}/ai/retention (proposed; open question AI-6)
  aiRetention(s: Session, campId: string): Promise<AiRetention>;
  aiSaveRetention(s: Session, campId: string, input: Omit<AiRetention, "version">, version: number): Promise<AiRetention>;
}
