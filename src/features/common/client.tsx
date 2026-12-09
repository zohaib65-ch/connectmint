"use client";

// Client helpers shared by the Facilities, School, Documents, Rewards, Marketplace and Feedback screens: retry,
// idempotency keys, the action wrapper (toast plus refresh, 412 refetch) and server-error mapping onto forms.

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { zodResolver } from "@hookform/resolvers/zod";
import { WifiOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { useForm, type Control, type FieldValues, type UseFormReturn } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import { localDateInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";

export type ClientResult<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** A fresh idempotency key per dialog opening, reused for retries of the same submission. */
export function useIdempotencyKey(open: boolean) {
  const [state, setState] = useState(() => ({ open, key: newKey() }));
  if (state.open !== open) setState({ open, key: open ? newKey() : state.key });
  return state.key;
}

export const problemText = (p: { detail?: string; title?: string; errors?: { message: string }[] }) =>
  p.errors?.[0]?.message ?? p.detail ?? p.title ?? "That didn't work. Try again.";

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export function RetryError({ title, description, requestId }: { title: string; description?: string; requestId?: string }) {
  const router = useRouter();
  return (
    <ErrorState
      title={title}
      description={description ?? "Check your connection and try again."}
      requestId={requestId}
      onRetry={() => router.refresh()}
    />
  );
}

/** Refreshes server data when the window regains focus (the spec's "refreshes on window focus"). */
export function FocusRefresh({ everyMs }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    const timer = everyMs ? window.setInterval(() => document.visibilityState === "visible" && router.refresh(), everyMs) : undefined;
    return () => {
      window.removeEventListener("focus", onFocus);
      if (timer) window.clearInterval(timer);
    };
  }, [router, everyMs]);
  return null;
}

/**
 * Runs a Server Action: success toast and refresh, problem toast unless `onProblem` handles it, and a refetch on
 * 412 so the screen shows the latest version.
 */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const exec = useCallback(
    async <T,>(
      tag: string,
      fn: () => Promise<ClientResult<T>>,
      opts: {
        success?: string | ((d: T) => string);
        refresh?: boolean;
        onProblem?: (p: Problem) => boolean | void;
        onOk?: (d: T) => void;
      } = {},
    ): Promise<ClientResult<T>> => {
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
          if (r.problem.status === 412 || r.problem.status === 409) start(() => router.refresh());
        }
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

/** Maps 422 field errors onto the form; anything unmapped comes back for the dialog's Alert. */
export function mapProblem<T extends FieldValues>(form: UseFormReturn<T>, p: Problem): string | null {
  const unmapped = applyServerErrors(form, p);
  if (unmapped.length) return unmapped[0]!;
  if (p.errors?.length) return null;
  return problemText(p);
}

export function PersonAvatar({ photoUrl, className }: { name: string; photoUrl?: string; className?: string }) {
  return (
    <Avatar className={cn("size-10", className)}>
      {photoUrl ? <AvatarImage src={photoUrl} alt="" /> : null}
      <AvatarFallback className="text-xs bg-muted">
        <PersonPlaceholder />
      </AvatarFallback>
    </Avatar>
  );
}

/** Camp-local today and time, read after mount (never during render). Empty strings until then. */
export function useCampClock(timeZone: string) {
  const [clock, setClock] = useState({ today: "", nowTime: "", now: 0 });
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      const nowTime = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
      setClock({ today: localDateInZone(d, timeZone), nowTime, now: d.getTime() });
    };
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [timeZone]);
  return clock;
}

/** Online-only screens: offline, the page content is replaced by the spec's offline state. */
export function OnlineOnlyPage({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const online = useOnline();
  if (online) return <>{children}</>;
  return <EmptyState icon={WifiOffIcon} title={title} description={description} />;
}

export function Unmapped({ text }: { text: string | null }) {
  return text ? (
    <Alert variant="destructive" className="bg-destructive-soft">
      <AlertDescription className="text-foreground">{text}</AlertDescription>
    </Alert>
  ) : null;
}

export function useDialogForm<V extends FieldValues>(schema: Parameters<typeof zodResolver>[0], defaults: V) {
  const formId = useId();
  const [alert, setAlert] = useState<string | null>(null);
  const form = useForm<V>({ resolver: zodResolver(schema as never) as never, defaultValues: defaults as never });
  const fail = (p: Problem) => {
    const unmapped = applyServerErrors(form, p);
    setAlert(unmapped.length ? unmapped.join(" ") : null);
  };
  return { formId, form, alert, setAlert, fail, c: form.control as unknown as Control<FieldValues> };
}

/** Form dialog: Dialog on desktop, Drawer on phones; Cancel and a pending submit, disabled offline. */
export function DialogShell({
  title,
  description,
  onClose,
  formId,
  pending,
  submitLabel,
  destructive,
  submitDisabledReason,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  formId: string;
  pending: boolean;
  submitLabel: string;
  destructive?: boolean;
  submitDisabledReason?: string;
  children: ReactNode;
}) {
  const online = useOnline();
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton
            form={formId}
            className="h-11"
            pending={pending}
            disabled={!online}
            disabledReason={online ? submitDisabledReason : "You're offline. Connect to save."}
            variant={destructive ? "destructive" : "default"}
          >
            {submitLabel}
          </SubmitButton>
        </>
      }
    >
      {children}
    </ResponsiveDialog>
  );
}

/** "8 of 11 attended" style counts. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Opens a signed file URL in a new tab (downloads follow the browser's own handling). */
export function openFile(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}
