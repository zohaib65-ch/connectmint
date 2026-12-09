import { Progress } from "@/components/ui/progress";
import type { Money } from "@/lib/api/types";
import { formatMoney, subtractMoney } from "@/lib/format/money";

/** Spending under a delegation against its limit (ADM-15, COO-01/02). Turns amber from 80%. */
export function SpendingMeter({ used, limit, label = "Spending limit" }: { used: Money; limit: Money; label?: string }) {
  const pct = limit.amountMinor > 0 ? Math.min(100, Math.round((used.amountMinor / limit.amountMinor) * 100)) : 0;
  const left = subtractMoney(limit, used);
  const high = pct >= 80;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular text-muted-foreground">
          {formatMoney(used)} of {formatMoney(limit)}
        </span>
      </div>
      <Progress value={pct} aria-label={`${label}: ${pct}% used`} className={high ? "[&_[data-slot=progress-indicator]]:bg-attention" : undefined} />
      <p className={`text-[13px] ${high ? "text-attention-foreground" : "text-muted-foreground"}`}>{left.amountMinor > 0 ? `${formatMoney(left)} left` : "Limit reached. New spending requests need a higher limit."}</p>
    </div>
  );
}
