"use client";

import { WifiOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { useOnline } from "@/hooks/use-online";
import type { EventStatus } from "@/lib/api/domains/events/types";
import { eventStatusBadge } from "../labels";

/** OfflineBanner with the screen's own wording (docs/screens.md § Events). */
export function EventsOffline({ message }: { message: string }) {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="mb-4 flex items-center gap-2 rounded-card border border-attention bg-attention-soft px-4 py-2 text-sm text-foreground">
      <WifiOffIcon aria-hidden className="size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

/** Re-renders the server page when the window regains focus, and optionally on an interval while visible. */
export function AutoRefresh({ intervalMs }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    let timer: ReturnType<typeof setInterval> | undefined;
    if (intervalMs)
      timer = setInterval(() => {
        if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
      }, intervalMs);
    return () => {
      window.removeEventListener("focus", onFocus);
      if (timer) clearInterval(timer);
    };
  }, [router, intervalMs]);
  return null;
}

export function EventStatusBadge({ status, size }: { status: EventStatus; size?: "sm" | "md" }) {
  const b = eventStatusBadge[status];
  return <StatusBadge status={b.status} label={b.label} size={size} />;
}

/** "Fetch" a problem's detail for toasts and alerts. */
export function problemText(p: { detail?: string; title: string }) {
  return p.detail ?? p.title;
}

export type ReasonRule = { label: string; min: number; max: number; message: string };

/**
 * A ConfirmDialog opened by state (for actions in menus and sticky bars), with an optional required reason.
 * Returning false from onConfirm keeps it open.
 */
export function ControlledConfirm({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = "default",
  reason,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "default" | "destructive";
  reason?: ReasonRule;
  onConfirm: (reason?: string) => Promise<boolean | void> | boolean | void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        onOpenChange(next);
        if (!next) {
          setText("");
          setError(null);
        }
      }}
    >
      <AlertDialogContent className="rounded-overlay shadow-overlay">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-heading">{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {reason ? (
          <Field data-invalid={Boolean(error)}>
            <FieldLabel htmlFor="confirm-reason">{reason.label}</FieldLabel>
            <Textarea placeholder="Add a reason" id="confirm-reason" value={text} aria-invalid={Boolean(error)} onChange={(e) => setText(e.target.value)} rows={3} />
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={tone === "destructive" ? "destructive" : "default"}
            disabled={pending}
            aria-busy={pending}
            onClick={() => {
              const t = text.trim();
              if (reason && (t.length < reason.min || t.length > reason.max)) {
                setError(reason.message);
                return;
              }
              startTransition(async () => {
                const r = await onConfirm(reason ? t : undefined);
                if (r !== false) {
                  onOpenChange(false);
                  setText("");
                  setError(null);
                }
              });
            }}
          >
            {pending ? <Spinner /> : null}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Shows a toast once on mount (server-decided notices such as redirects). */
export function MountToast({ title }: { title: string }) {
  useEffect(() => {
    toast.add({ title, type: "error" });
  }, [title]);
  return null;
}
