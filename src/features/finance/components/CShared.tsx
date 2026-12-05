"use client";

// Group C helpers shared by the receipt center (FIN-05), expenses (FIN-07, FIN-08) and audit history (FIN-10).

import { WifiOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AuditEntry as TimelineEntry } from "@/components/shared/data/timelines";
import type { AppliedRate, AuditEntry, Money } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { useOnline } from "@/hooks/use-online";
import { auditActionLabel, formatRate, formatSignedMoney, problemMessages } from "../labels";

/** A fresh Idempotency-Key per attempt (a retry of the same submission reuses the form's key). */
export const newKey = () => crypto.randomUUID();

/** The server's message for a problem, falling back to the finance copy table. */
export function problemText(p: Problem): string {
  return p.detail ?? problemMessages[p.code ?? ""] ?? p.title ?? "Something went wrong. Try again.";
}

/** Inline online-only notice: finance never queues offline (business rule 8). */
export function OfflineNotice({ message }: { message: string }) {
  const online = useOnline();
  if (online) return null;
  return (
    <Alert className="bg-attention-soft">
      <WifiOffIcon aria-hidden />
      <AlertDescription className="text-foreground">{message}</AlertDescription>
    </Alert>
  );
}

/** True while the browser is offline (actions disable). */
export function useOffline() {
  return !useOnline();
}

/** An amount in its own currency with the base-currency equivalent and rate beneath (CurrencyAmount). */
export function CurrencyAmount({
  value,
  base,
  rate,
  emphasis,
  className,
}: {
  value: Money;
  base?: Money;
  rate?: AppliedRate;
  emphasis?: boolean;
  className?: string;
}) {
  const foreign = base && base.currency !== value.currency;
  return (
    <span className={className}>
      <span className="block">
        <MoneyText value={value} emphasis={emphasis} />
      </span>
      {foreign ? (
        <span className="block text-xs text-muted-foreground">
          <MoneyText value={base} />
          {rate ? <span className="block">{formatRate(rate.value, value.currency, base.currency)}</span> : null}
        </span>
      ) : null}
    </span>
  );
}

/** ErrorState whose "Try again" re-renders the server page. */
export function CRetryError({ title, requestId }: { title: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description="Check your connection and try again." requestId={requestId} onRetry={() => router.refresh()} />;
}

/** Finance audit entries in the shared AuditTimeline shape. */
export function toTimeline(entries: AuditEntry[]): TimelineEntry[] {
  return entries.map((e) => ({
    id: e.id,
    actor: e.actor.name,
    action: `${auditActionLabel(e.action).toLowerCase()}${e.amountChange ? ` (${formatSignedMoney(e.amountChange)})` : ""}`,
    at: e.occurredAt,
    ...(e.reason ? { reason: e.reason } : {}),
    ...(e.reversalOf ? { reversalOf: e.reversalOf } : {}),
  }));
}
