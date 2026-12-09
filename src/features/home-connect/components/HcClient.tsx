"use client";

// Client helpers shared by the HomeConnect and staff screens: retry, realtime refresh, the action wrapper and the
// offline queue for checklist ticks, task-step ticks, purchase ticks and check-ins.

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { PersonRef } from "@/lib/api/domains/home-connect/types";
import type { Problem } from "@/lib/api/problem";
import { enqueue, listOutbox, onOutboxChange, replay, updateItem, type OutboxItem, type QueueableKind } from "@/lib/offline/outbox";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { cn } from "@/lib/utils";
import { problemText } from "../labels";

export { PlainSelect } from "@/features/bus/components/BusClient";

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function HcRetryError({ title, description, requestId }: { title: string; description?: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description={description} requestId={requestId} onRetry={() => router.refresh()} />;
}

/** Refreshes the page when the household's HomeConnect topic sends an event (ids and statuses only). */
export function HcLiveRefresh({ householdIds }: { householdIds: string[] }) {
  const router = useRouter();
  const key = householdIds.join(",");
  useRealtime(
    useCallback((t: string) => key.split(",").some((id) => t === `household:${id}:home-connect`), [key]),
    () => router.refresh(),
  );
  return null;
}

type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export function useHcAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const exec = useCallback(
    async <T,>(
      tag: string,
      fn: () => Promise<Result<T>>,
      opts: {
        success?: string | ((d: T) => string);
        refresh?: boolean;
        onProblem?: (p: Problem) => boolean | void;
        onOk?: (d: T) => void;
      } = {},
    ): Promise<Result<T>> => {
      setBusy(tag);
      try {
        const r = await fn();
        if (r.ok) {
          const msg = typeof opts.success === "function" ? opts.success(r.data) : opts.success;
          if (msg) toast.add({ title: msg, type: "success" });
          opts.onOk?.(r.data);
          if (opts.refresh !== false) start(() => router.refresh());
        } else {
          if (!opts.onProblem?.(r.problem)) toast.add({ title: problemText(r.problem), type: "error" });
          if (r.problem.status === 412) start(() => router.refresh());
        }
        return r;
      } catch {
        toast.add({ title: "You’re offline or the server didn’t answer.", description: "Try again.", type: "error" });
        return { ok: false, problem: { status: 0, code: "network", title: "Network error" } };
      } finally {
        setBusy(null);
      }
    },
    [router],
  );
  return { exec, busy, pending: pending || busy !== null };
}

export function showProblem<T extends FieldValues>(form: UseFormReturn<T> | null, p: Problem) {
  const unmapped = form ? applyServerErrors(form, p) : [];
  if (!form || unmapped.length || !p.errors?.length) toast.add({ title: unmapped[0] ?? problemText(p), type: "error" });
}

export function PersonAvatar({ person, className }: { person: Pick<PersonRef, "name" | "avatarUrl">; className?: string }) {
  return (
    <Avatar className={cn("size-8", className)}>
      {person.avatarUrl ? <AvatarImage src={person.avatarUrl} alt="" /> : null}
      <AvatarFallback className="text-xs bg-muted">
        <PersonPlaceholder />
      </AvatarFallback>
    </Avatar>
  );
}

// ---- Offline queue -------------------------------------------------------------------------------------------

/** Every HomeConnect outbox payload carries this marker so other modules' replays skip it (and ours skip theirs). */
export type HcPayload = { domain: "home_connect"; ref: string } & Record<string, unknown>;
export type QueuedState = { state: OutboxItem["state"]; error?: string; outboxId: string };

/**
 * Queues writes of one kind while offline and replays them when the connection returns. `send` performs the write
 * with the item's idempotency key; a 4xx marks the item failed with the server's reason (never re-applied).
 */
export function useHcOutbox(
  campId: string,
  kind: QueueableKind,
  send: (payload: HcPayload, key: string) => Promise<Result<unknown>>,
  side: "household" | "staff" = "household",
) {
  const router = useRouter();
  const online = useOnline();
  const [queued, setQueued] = useState<Record<string, QueuedState>>({});
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const mine = useCallback(
    (i: OutboxItem) =>
      i.kind === kind &&
      i.campId === campId &&
      (i.payload as Partial<HcPayload>)?.domain === "home_connect" &&
      !!(i.payload as { staff?: boolean }).staff === (side === "staff"),
    [campId, kind, side],
  );

  const sync = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter(mine);
    setQueued(Object.fromEntries(list.map((i) => [(i.payload as HcPayload).ref, { state: i.state, error: i.error, outboxId: i.id }])));
  }, [mine]);

  const flush = useCallback(async () => {
    let applied = false;
    await replay(async (item) => {
      if (!mine(item)) return { ok: false, error: "Skipped", retryable: true };
      const r = await sendRef.current(item.payload as HcPayload, item.idempotencyKey);
      if (r.ok) {
        applied = true;
        return { ok: true };
      }
      return { ok: false, error: problemText(r.problem), retryable: r.problem.status === 0 || r.problem.status >= 500 };
    }).catch(() => undefined);
    if (applied) router.refresh();
  }, [mine, router]);

  useEffect(() => {
    const t = setTimeout(() => void sync(), 0);
    const off = onOutboxChange(() => void sync());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [sync]);

  useEffect(() => {
    if (!online) return;
    const t = setTimeout(() => void flush(), 0);
    return () => clearTimeout(t);
  }, [online, flush]);

  const queue = useCallback(
    (payload: Omit<HcPayload, "domain">) => enqueue(kind, campId, { ...payload, domain: "home_connect", staff: side === "staff" }),
    [campId, kind, side],
  );

  const retry = useCallback(
    async (ref: string) => {
      const q = queued[ref];
      if (!q) return;
      const item = (await listOutbox()).find((i) => i.id === q.outboxId);
      if (item) await updateItem({ ...item, state: "queued", error: undefined });
      if (online) void flush();
    },
    [queued, online, flush],
  );

  return { online, queued, queue, retry, count: Object.keys(queued).length };
}
