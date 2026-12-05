import { MoneyText } from "@/components/shared/display/MoneyText";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { SpendingLimit } from "@/lib/api/domains/finance/types";
import { formatInZone } from "@/lib/format/date";

/** FINANCE-2: the coordinator's limit counts across the delegation period and also caps any single approval. */
export function SpendingLimitNote({ limit, className }: { limit: SpendingLimit; className?: string }) {
  return (
    <Alert className={`bg-info-soft ${className ?? ""}`}>
      <AlertTitle>
        <MoneyText value={limit.remaining} emphasis /> left of your spending limit
      </AlertTitle>
      <AlertDescription className="text-foreground">
        You&apos;ve used <MoneyText value={limit.used} /> of <MoneyText value={limit.limit} /> since{" "}
        {formatInZone(limit.periodStart, "date", "UTC")}. The limit resets on {formatInZone(limit.periodEnd, "date", "UTC")}. You can&apos;t
        approve or request more than what&apos;s left.
      </AlertDescription>
    </Alert>
  );
}
