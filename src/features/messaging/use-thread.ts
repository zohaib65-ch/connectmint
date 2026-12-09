"use client";

// Shared thread state for conversations (MSG-02) and group chat (GRP-03): optimistic text sends with a client id,
// the offline outbox for queued text ("Waiting to sync"), replay with idempotency keys, and failed-send retry.
// Attachments, edits, deletes and reactions need a connection; callers disable them offline.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage } from "@/components/shared/feeds/types";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import type { SendMessageInput, ThreadMessage } from "@/lib/api/domains/messaging/types";
import { enqueue, listOutbox, onOutboxChange, removeItem, updateItem, type OutboxItem } from "@/lib/offline/outbox";
import { replayMessageAction } from "./actions";
import { newKey, retryAfterSeconds, toChatMessage } from "./adapters";

type Target = "conversation" | "group";
type Payload = { target: Target; targetId: string; message: SendMessageInput };
type SendResult = { ok: true; data: ThreadMessage } | { ok: false; problem: Problem };
type Pending = ChatMessage & { key: string; input: SendMessageInput; outboxId?: string };

export function sendFailure(problem: Problem, target: Target): string {
  if (problem.status === 429) {
    const s = retryAfterSeconds(problem);
    return problem.code === "slow_mode" ? (problem.detail ?? "Slow mode is on.") : `You're sending messages quickly. Try again in ${s ?? 20} seconds.`;
  }
  if (problem.status === 403 || problem.status === 404)
    return target === "group" ? "Couldn't send. You can no longer post in this group." : "Couldn't send. You're no longer a member of this conversation.";
  return problem.detail ?? "Not sent. Retry";
}

export function useThread({
  campId,
  target,
  targetId,
  me,
  initial,
  send,
}: {
  campId: string;
  target: Target;
  targetId: string;
  me: { id: string; name: string };
  initial: ThreadMessage[];
  send: (input: SendMessageInput, key: string) => Promise<SendResult>;
}) {
  const online = useOnline();
  const [items, setItems] = useState<ThreadMessage[]>(initial);
  const [pending, setPending] = useState<Pending[]>([]);
  const [wait, setWait] = useState<number | null>(null);
  const flushing = useRef(false);

  // A fresh server page replaces the list (adjusting state during render, not in an effect).
  const [source, setSource] = useState(initial);
  if (source !== initial) {
    setSource(initial);
    setItems(initial);
  }

  useEffect(() => {
    if (wait === null) return;
    const t = setTimeout(() => setWait((w) => (w === null || w <= 1 ? null : w - 1)), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const mine = useCallback((i: OutboxItem) => {
    const p = i.payload as Payload;
    return i.kind === "message" && i.campId === campId && p.target === target && p.targetId === targetId;
  }, [campId, target, targetId]);

  const loadQueued = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter(mine);
    setPending((cur) => [
      ...cur.filter((p) => !p.outboxId),
      ...list.map((i) => {
        const p = i.payload as Payload;
        return {
          id: `out_${i.id}`,
          key: i.idempotencyKey,
          input: p.message,
          outboxId: i.id,
          author: me,
          body: p.message.body,
          sentAt: i.createdAt,
          reactions: [],
          attachments: [],
          pending: i.state,
          error: i.state === "failed" ? i.error : undefined,
        };
      }),
    ]);
  }, [me, mine]);

  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    flushing.current = true;
    try {
      const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter((i) => mine(i) && i.state !== "failed").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      for (const item of list) {
        await updateItem({ ...item, state: "syncing" });
        const p = item.payload as Payload;
        const r = await replayMessageAction({ campId, target, targetId, idempotencyKey: item.idempotencyKey, message: p.message }).catch(() => null);
        if (r?.ok) {
          await removeItem(item.id);
          setItems((cur) => (cur.some((m) => m.id === r.data.id) ? cur : [...cur, r.data]));
        } else if (r && !r.ok && r.problem.status < 500 && r.problem.status !== 429) {
          await updateItem({ ...item, state: "failed", error: sendFailure(r.problem, target) });
        } else {
          await updateItem({ ...item, state: "queued" });
          break;
        }
      }
    } finally {
      flushing.current = false;
      void loadQueued();
    }
  }, [campId, target, targetId, mine, loadQueued]);

  useEffect(() => {
    const t = setTimeout(() => void loadQueued(), 0);
    const off = onOutboxChange(() => void loadQueued());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [loadQueued]);

  useEffect(() => {
    if (online) {
      const t = setTimeout(() => void flush(), 0);
      return () => clearTimeout(t);
    }
  }, [online, flush]);

  async function sendText(input: SendMessageInput, key = newKey()) {
    const temp: Pending = {
      id: `tmp_${key}`,
      key,
      input,
      author: me,
      body: input.body,
      sentAt: new Date().toISOString(),
      reactions: [],
      attachments: [],
      pending: "syncing",
      replyTo: undefined,
    };
    const textOnly = !input.attachments?.length && !input.announcement && !input.stickerId;
    if (!online) {
      if (!textOnly) throw new Error("offline");
      await enqueue("message", campId, { target, targetId, message: input } satisfies Payload);
      return;
    }
    if (textOnly) setPending((cur) => [...cur, temp]);
    const r = await send(input, key);
    if (r.ok) {
      setPending((cur) => cur.filter((p) => p.key !== key));
      setItems((cur) => (cur.some((m) => m.id === r.data.id) ? cur : [...cur, r.data]));
      return r.data;
    }
    const retry = retryAfterSeconds(r.problem);
    if (r.problem.status === 429 && retry) setWait(retry);
    const message = sendFailure(r.problem, target);
    if (textOnly) setPending((cur) => cur.map((p) => (p.key === key ? { ...p, pending: "failed", error: r.problem.status >= 500 ? "Not sent. Retry" : message } : p)));
    else toast.add({ title: message, type: "error" });
    if (!textOnly || r.problem.status === 429) setPending((cur) => cur.filter((p) => p.key !== key));
    if (r.problem.status === 429) toast.add({ title: message, type: "error" });
    return null;
  }

  async function retry(id: string) {
    const p = pending.find((x) => x.id === id);
    if (!p) return;
    if (p.outboxId) {
      const item = (await listOutbox()).find((i) => i.id === p.outboxId);
      if (item) await updateItem({ ...item, state: "queued", error: undefined });
      void flush();
      return;
    }
    setPending((cur) => cur.filter((x) => x.id !== id));
    await sendText(p.input, p.key);
  }

  async function discard(id: string) {
    const p = pending.find((x) => x.id === id);
    if (p?.outboxId) await removeItem(p.outboxId);
    setPending((cur) => cur.filter((x) => x.id !== id));
  }

  const messages = useMemo<ChatMessage[]>(() => [...items.map(toChatMessage), ...pending], [items, pending]);

  return { online, items, setItems, messages, pending, sendText, retry, discard, wait, setWait, isPending: (id: string) => pending.some((p) => p.id === id) };
}
