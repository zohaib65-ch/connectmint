import { formatMoney, type Money } from "@/lib/format/money";
import { cn } from "@/lib/utils";

export type MoneyTextProps = {
  value: Money;
  locale?: string;
  signDisplay?: "auto" | "always" | "exceptZero";
  emphasis?: boolean;
  className?: string;
};

export function MoneyText({ value, locale, signDisplay, emphasis, className }: MoneyTextProps) {
  return (
    <span className={cn("tabular whitespace-nowrap", emphasis && "font-semibold", value.amountMinor < 0 && "text-destructive", className)}>
      {formatMoney(value, locale, { signDisplay })}
    </span>
  );
}
