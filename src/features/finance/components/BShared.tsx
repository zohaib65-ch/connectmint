// Group B (FIN-02, FIN-03, FIN-04, FIN-09) presentational helpers shared by server and client components.

import { MoneyText } from "@/components/shared/display/MoneyText";
import { Skeleton } from "@/components/ui/skeleton";
import type { AppliedRate, Money } from "@/lib/api/domains/finance/types";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { formatRate } from "../labels";

/** CurrencyAmount: the amount in its own currency, with the base equivalent and the locked rate beneath. */
export function CurrencyAmount({
  amount,
  baseAmount,
  rate,
  emphasis,
  className,
}: {
  amount: Money;
  baseAmount?: Money;
  rate?: AppliedRate;
  emphasis?: boolean;
  className?: string;
}) {
  const foreign = !!baseAmount && baseAmount.currency !== amount.currency;
  return (
    <span className={cn("inline-flex flex-col", className)}>
      <MoneyText value={amount} emphasis={emphasis} />
      {foreign ? (
        <span className="text-[13px] text-muted-foreground">
          <MoneyText value={baseAmount} />
          {rate
            ? ` at ${formatRate(rate.value, amount.currency, baseAmount.currency)} on ${formatInZone(rate.effectiveOn, "date", "UTC")}`
            : null}
        </span>
      ) : null}
    </span>
  );
}

function HeaderSkeleton() {
  return (
    <div className="mb-6 space-y-2">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
  );
}

/** FIN-02 / FIN-09: tab bar and table-shaped rows (Items on phones). */
export function BListSkeleton({ label, rows }: { label: string; rows: number }) {
  return (
    <div role="status" aria-label={label} className="w-full">
      <HeaderSkeleton />
      <Skeleton className="mb-4 h-11 w-96 max-w-full" />
      <div className="divide-y rounded-card border bg-card shadow-card">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:gap-6">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-28 md:ml-auto" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** FIN-03: header, summary card with five label/value bars, side panel with three buttons and a four-step timeline. */
export function BDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading the request" className="w-full">
      <HeaderSkeleton />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="space-y-3 rounded-card border bg-card p-4 shadow-card">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-48" />
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-card border bg-card p-4 shadow-card">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-6 rounded-full" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** FIN-04: limit notice, two radio cards, six fields. */
export function BFormSkeleton() {
  return (
    <div role="status" aria-label="Loading the request form" className="w-full max-w-[720px]">
      <HeaderSkeleton />
      <Skeleton className="mb-6 h-16 w-full" />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="mb-6 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
    </div>
  );
}
