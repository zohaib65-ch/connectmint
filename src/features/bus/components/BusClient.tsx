"use client";

// Client helpers shared by the bus screens: idempotency keys, retry, realtime refresh and the action wrapper.

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import type { Problem } from "@/lib/api/problem";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { problemText } from "../labels";

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** ErrorState whose "Try again" refetches the server-rendered page. */
export function BusRetryError({ title, description, requestId }: { title: string; description?: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description={description} requestId={requestId} onRetry={() => router.refresh()} />;
}

/** Refreshes the server data when a matching realtime event arrives. */
export function BusLiveRefresh({ topics }: { topics: string[] }) {
  const router = useRouter();
  useRealtime(
    useCallback((t: string) => topics.includes(t), [topics]),
    () => router.refresh(),
  );
  return null;
}

type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

/**
 * Runs a server action with pending state. On success: optional toast and refresh. On failure: the server's copy in a
 * toast (unless `onProblem` handles it and returns true).
 */
export function useBusAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const exec = useCallback(
    async <T,>(
      tag: string,
      fn: () => Promise<Result<T>>,
      opts: { success?: string | ((d: T) => string); refresh?: boolean; onProblem?: (p: Problem) => boolean | void; onOk?: (d: T) => void } = {},
    ): Promise<Result<T>> => {
      setBusy(tag);
      try {
        const r = await fn();
        if (r.ok) {
          const msg = typeof opts.success === "function" ? opts.success(r.data) : opts.success;
          if (msg) toast.add({ title: msg, type: "success" });
          opts.onOk?.(r.data);
          if (opts.refresh !== false) start(() => router.refresh());
        } else if (!opts.onProblem?.(r.problem)) toast.add({ title: problemText(r.problem), type: "error" });
        return r;
      } catch {
        toast.add({ title: "You're offline or the server didn't answer.", description: "Try again.", type: "error" });
        return { ok: false, problem: { status: 0, code: "network", title: "Network error" } };
      } finally {
        setBusy(null);
      }
    },
    [router],
  );
  return { exec, busy, pending: pending || busy !== null };
}

/** A labelled select outside react-hook-form (filters, small dialogs). */
export function PlainSelect({ id, label, value, onChange, options, placeholder = "Choose one", hideLabel }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string; hideLabel?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </Label>
      <Select items={options} value={value || null} onValueChange={(v) => onChange((v as string) ?? "")}>
        <SelectTrigger id={id} className="w-full min-h-11">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Puts a problem's field errors on the form and toasts whatever matches no field. */
export function showProblem<T extends FieldValues>(form: UseFormReturn<T> | null, p: Problem) {
  const unmapped = form ? applyServerErrors(form, p) : [];
  if (!form || unmapped.length || !p.errors?.length) toast.add({ title: unmapped[0] ?? problemText(p), type: "error" });
}
