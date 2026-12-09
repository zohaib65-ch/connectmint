"use client";

// Sends a question and reads the answer's stream events into the conversation (delta, citation, grounding, chart,
// action_proposal, message.completed, error). The service layer relays the API's text/event-stream; the mock emits the
// same events on timers. Nothing is queued offline and nothing is optimistic except showing the question at once.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentSlug, AiMessage, StreamEvent } from "@/lib/api/domains/ai/types";
import type { Problem } from "@/lib/api/problem";
import { cancelAction, readStreamAction, sendMessageAction } from "../actions";

export type LocalMessage = AiMessage & { local?: { state: "sending" | "failed"; key: string; error?: string } };

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const POLL_MS = 250;

function apply(m: AiMessage, ev: StreamEvent): AiMessage {
  switch (ev.type) {
    case "delta":
      return { ...m, text: m.text + ev.text };
    case "citation":
      return { ...m, citations: [...m.citations, ev.citation] };
    case "grounding":
      return { ...m, grounding: ev.status };
    case "chart":
      return { ...m, chart: ev.chart };
    case "action_proposal":
      return { ...m, actions: [...m.actions, ev.action] };
    case "message.completed":
      return ev.message;
    case "error":
      return { ...m, status: "failed", text: m.text.trimEnd() };
    default:
      return m;
  }
}

export function useAgentStream(opts: {
  campId: string;
  agent: AgentSlug;
  conversationId: string | null;
  initial: AiMessage[];
  onConversation: (id: string, isNew: boolean) => void;
}) {
  const { campId, agent } = opts;
  const [messages, setMessages] = useState<LocalMessage[]>(opts.initial);
  const [conversationId, setConversationId] = useState(opts.conversationId);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [usageProblem, setUsageProblem] = useState<Problem | null>(null);
  const alive = useRef(true);
  const onConversation = useRef(opts.onConversation);
  useEffect(() => {
    onConversation.current = opts.onConversation;
  }, [opts.onConversation]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const follow = useCallback(
    async (convId: string, messageId: string) => {
      setStreamingId(messageId);
      let cursor = 0;
      for (;;) {
        if (!alive.current) return;
        const r = await readStreamAction({ campId, conversationId: convId, messageId, cursor }).catch(() => null);
        if (!r || !r.ok) {
          setMessages((ms) => ms.map((m) => (m.id === messageId ? { ...m, status: "failed" } : m)));
          break;
        }
        cursor = r.data.cursor;
        if (r.data.events.length)
          setMessages((ms) => ms.map((m) => (m.id === messageId ? r.data.events.reduce(apply, m as AiMessage) : m)));
        if (r.data.done) break;
        await new Promise((res) => setTimeout(res, POLL_MS));
      }
      if (alive.current) setStreamingId(null);
    },
    [campId],
  );

  // A conversation reopened while an answer was still streaming picks the stream up again.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    const last = opts.initial.at(-1);
    if (last?.role === "assistant" && last.status === "streaming" && opts.conversationId) {
      const t = setTimeout(() => {
        setMessages((ms) => ms.map((m) => (m.id === last.id ? { ...m, text: "", citations: [], actions: [] } : m)));
        void follow(opts.conversationId!, last.id);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [follow, opts.initial, opts.conversationId]);

  const send = useCallback(
    async (text: string, retryKey?: string) => {
      const key = retryKey ?? newKey();
      const localId = `local_${key}`;
      setUsageProblem(null);
      setMessages((ms) => [
        ...ms.filter((m) => m.id !== localId),
        {
          id: localId,
          role: "user",
          text,
          status: "complete",
          citations: [],
          actions: [],
          createdAt: new Date().toISOString(),
          local: { state: "sending", key },
        },
      ]);
      const r = await sendMessageAction({ campId, conversationId: conversationId ?? undefined, agent, text, key }).catch(() => null);
      if (!r || !r.ok) {
        const problem = r && !r.ok ? r.problem : null;
        if (problem?.status === 429) setUsageProblem(problem);
        const error =
          problem?.status === 422
            ? (problem.errors?.[0]?.message ?? "Check your message.")
            : problem?.status === 409
              ? (problem.detail ?? "Wait for the answer to finish.")
              : "Not sent. Try again.";
        setMessages((ms) => ms.map((m) => (m.id === localId ? { ...m, local: { state: "failed", key, error } } : m)));
        return;
      }
      const isNew = !conversationId;
      setConversationId(r.data.conversation.id);
      onConversation.current(r.data.conversation.id, isNew);
      setMessages((ms) => [
        ...ms.map((m) => (m.id === localId ? { ...r.data.userMessage, local: undefined } : m)),
        {
          id: r.data.assistantMessageId,
          role: "assistant",
          text: "",
          status: "streaming",
          citations: [],
          actions: [],
          createdAt: new Date().toISOString(),
        },
      ]);
      void follow(r.data.conversation.id, r.data.assistantMessageId);
    },
    [agent, campId, conversationId, follow],
  );

  const stop = useCallback(async () => {
    if (conversationId) await cancelAction({ campId, conversationId }).catch(() => null);
  }, [campId, conversationId]);

  const updateMessages = useCallback((fn: (ms: LocalMessage[]) => LocalMessage[]) => setMessages(fn), []);

  return { messages, setMessages: updateMessages, conversationId, streaming: streamingId !== null, send, stop, usageProblem };
}
