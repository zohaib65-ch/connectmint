"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useForm, type Control, type FieldValues } from "react-hook-form";
import { WifiOffIcon } from "lucide-react";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Problem } from "@/lib/api/problem";
import { localDateInZone } from "@/lib/format/date";
import { useOnline } from "@/hooks/use-online";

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

export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Online-only screens: offline, the page content is replaced by the spec's offline state. */
export function OnlineOnlyPage({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const online = useOnline();
  if (online) return <>{children}</>;
  return <EmptyState icon={WifiOffIcon} title={title} description={description} />;
}

/** Server error with Try again (refetches the Server Component). */
export function RetryError({ title, requestId }: { title: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description="Check your connection, then try again." requestId={requestId} onRetry={() => router.refresh()} />;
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

export function DialogShell({
  title,
  description,
  onClose,
  formId,
  pending,
  submitLabel,
  destructive,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  formId: string;
  pending: boolean;
  submitLabel: string;
  destructive?: boolean;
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
            disabledReason={online ? undefined : "You're offline. Connect to save."}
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

/** Quarter hours to "2.5". */
export const hoursText = (quarters: number) => String(Math.round((quarters / 4) * 100) / 100);
