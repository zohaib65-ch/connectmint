import "server-only";
import { ApiError } from "../../errors";
import { SESSION_COOKIE, del, get, patch, post, put, request } from "../../http/core";
import { isProblem } from "../../problem";
import type { AiApi } from "./contract";
import type { AiMessage, Conversation, StreamEvent } from "./types";

const c = (campId: string) => `/camps/${encodeURIComponent(campId)}/ai`;
const e = encodeURIComponent;

/**
 * The API answers a sent message with `text/event-stream`. The server reads that stream into this buffer and the
 * chat island reads it back with `aiStream` (cursor = events already shown). Buffers live for 10 minutes.
 */
const g = globalThis as unknown as { __cmAiStreams?: Map<string, { events: StreamEvent[]; done: boolean; at: number }> };
const streams = (g.__cmAiStreams ??= new Map());

function prune() {
  const cutoff = Date.now() - 10 * 60_000;
  for (const [k, v] of streams) if (v.at < cutoff) streams.delete(k);
}

async function pump(body: ReadableStream<Uint8Array>, onEvent: (ev: StreamEvent) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const type = /^event: (.+)$/m.exec(raw)?.[1]?.trim();
      const data = /^data: (.+)$/m.exec(raw)?.[1];
      if (!type || !data) continue;
      const parsed = JSON.parse(data) as Record<string, unknown>;
      onEvent({ type, ...parsed } as StreamEvent);
    }
  }
}

export const aiHttp: AiApi = {
  aiAgents: (s, campId) => get(s, `${c(campId)}/agents`),
  aiAgent: (s, campId, agent) => get(s, `${c(campId)}/agents/${e(agent)}`),
  aiConversations: (s, campId, q = {}) => {
    const p = new URLSearchParams();
    if (q.agent) p.set("agent", q.agent);
    if (q.limit) p.set("limit", String(q.limit));
    return get(s, `${c(campId)}/conversations${p.size ? `?${p}` : ""}`);
  },
  aiCreateConversation: (s, campId, agent) => post(s, `${c(campId)}/conversations`, { agent }),
  aiMessages: async (s, campId, id, cursor) => {
    const page = await get<{ items: AiMessage[]; nextCursor: string | null }>(
      s,
      `${c(campId)}/conversations/${e(id)}/messages?limit=30${cursor ? `&cursor=${e(cursor)}` : ""}`,
    );
    return { items: [...page.items].reverse(), nextCursor: page.nextCursor };
  },
  aiSendMessage: async (s, campId, id, text, key) => {
    prune();
    const base = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
    const response = await fetch(`${base}${c(campId)}/conversations/${e(id)}/messages`, {
      method: "POST",
      headers: {
        accept: "text/event-stream, application/json",
        "content-type": "application/json",
        "idempotency-key": key,
        ...(s.token ? { cookie: `${SESSION_COOKIE}=${s.token}` } : {}),
      },
      body: JSON.stringify({ text }),
      cache: "no-store",
    });
    if (!response.ok) {
      const json: unknown = await response.json().catch(() => null);
      throw new ApiError(isProblem(json) ? json : { status: response.status, code: "unexpected_response", title: "Unexpected response" });
    }
    const conversation = await get<Conversation>(s, `${c(campId)}/conversations/${e(id)}`).catch((): Conversation => ({
      id,
      agent: "camp-guide",
      title: text.slice(0, 60),
      lastMessageAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    }));
    const userMessage: AiMessage = {
      id: `local_${key}`,
      role: "user",
      text,
      status: "complete",
      citations: [],
      actions: [],
      createdAt: new Date().toISOString(),
    };
    // A replay with the same key returns the stored answer as JSON.
    if (response.headers.get("content-type")?.includes("application/json")) {
      const message = (await response.json()) as AiMessage;
      streams.set(message.id, { events: [{ type: "message.completed", message }], done: true, at: Date.now() });
      return { userMessage, assistantMessageId: message.id, conversation };
    }
    if (!response.body) throw new ApiError({ status: 502, code: "stream_missing", title: "The answer didn't arrive" });
    const entry = { events: [] as StreamEvent[], done: false, at: Date.now() };
    let messageId = "";
    let resolveStarted: (id: string) => void = () => undefined;
    const started = new Promise<string>((r) => (resolveStarted = r));
    void pump(response.body, (ev) => {
      if (ev.type === "message.started") {
        messageId = ev.messageId;
        streams.set(messageId, entry);
        resolveStarted(messageId);
      }
      entry.events.push(ev);
      if (ev.type === "message.completed" || ev.type === "error") entry.done = true;
    })
      .catch(() => entry.events.push({ type: "error", code: "stream_broken", detail: "The answer was cut off." }))
      .finally(() => {
        entry.done = true;
        resolveStarted(messageId);
      });
    const assistantMessageId = await started;
    return { userMessage, assistantMessageId, conversation };
  },
  aiStream: async (_s, _campId, _id, messageId, cursor) => {
    const entry = streams.get(messageId);
    if (!entry) return { events: [{ type: "error", code: "stream_missing", detail: "The answer was cut off." }], cursor, done: true };
    return { events: entry.events.slice(cursor), cursor: entry.events.length, done: entry.done };
  },
  aiCancel: (s, campId, id) => post(s, `${c(campId)}/conversations/${e(id)}/cancel`),
  aiDeleteConversation: (s, campId, id) => del(s, `${c(campId)}/conversations/${e(id)}`),
  aiConfirmAction: async (s, campId, actionId, key) =>
    (
      await request<Awaited<ReturnType<AiApi["aiConfirmAction"]>>>(
        s,
        "POST",
        `${c(campId)}/actions/${e(actionId)}/confirm`,
        {},
        undefined,
        key,
      )
    ).data,
  aiDeclineAction: (s, campId, actionId) => post(s, `${c(campId)}/actions/${e(actionId)}/decline`),
  aiTranscriptionMeetings: (s, campId) => get(s, `${c(campId)}/transcription-meetings`),
  aiConsents: (s, campId, meetingId) => get(s, `${c(campId)}/consents?kind=meeting_transcription&meetingId=${e(meetingId)}`),
  aiRecordConsent: (s, campId, meetingId) =>
    post(s, `${c(campId)}/consents`, { kind: "meeting_transcription", meetingId, everyoneAgreed: true }),
  aiStartTranscription: (s, campId, input) => post(s, `${c(campId)}/transcriptions`, input),
  aiTranscription: (s, campId, id) => get(s, `${c(campId)}/transcriptions/${e(id)}`),

  aiSources: (s, campId, q = {}) => {
    const p = new URLSearchParams();
    if (q.kind) p.set("kind", q.kind);
    if (q.q) p.set("q", q.q);
    return get(s, `${c(campId)}/sources${p.size ? `?${p}` : ""}`);
  },
  aiSourceCandidates: (s, campId) => get(s, `${c(campId)}/sources/candidates`),
  aiAddSource: (s, campId, input) => post(s, `${c(campId)}/sources`, input),
  aiUpdateSource: (s, campId, id, input, version) => patch(s, `${c(campId)}/sources/${e(id)}`, input, String(version)),
  aiReindexSource: (s, campId, id) => post(s, `${c(campId)}/sources/${e(id)}/reindex`),
  aiDeleteSource: (s, campId, id) => del(s, `${c(campId)}/sources/${e(id)}`),
  aiRetention: (s, campId) => get(s, `${c(campId)}/retention`),
  aiSaveRetention: (s, campId, input, version) => put(s, `${c(campId)}/retention`, input, String(version)),
};
