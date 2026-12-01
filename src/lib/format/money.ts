// Money is integer minor units plus an ISO 4217 code. Never floats in storage or arithmetic.

export type Money = { amountMinor: number; currency: string };

export function minorDigits(currency: string): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function formatMoney(value: Money, locale = "en-GB", options: { signDisplay?: "auto" | "always" | "exceptZero" } = {}): string {
  if (!Number.isInteger(value.amountMinor)) throw new Error("Money.amountMinor must be an integer");
  const digits = minorDigits(value.currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: value.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: options.signDisplay ?? "auto",
  }).format(value.amountMinor / 10 ** digits);
}

function assertSameCurrency(values: Money[]): string {
  const currency = values[0]?.currency;
  if (!currency || values.some((v) => v.currency !== currency)) {
    throw new Error("Cannot combine amounts in different currencies");
  }
  return currency;
}

export function addMoney(...values: Money[]): Money {
  const currency = assertSameCurrency(values);
  return { amountMinor: values.reduce((sum, v) => sum + v.amountMinor, 0), currency };
}

export function subtractMoney(from: Money, ...values: Money[]): Money {
  const currency = assertSameCurrency([from, ...values]);
  return { amountMinor: values.reduce((rest, v) => rest - v.amountMinor, from.amountMinor), currency };
}

/** available = allocated − committed − actual (docs/screens.md, FIN-01). */
export function availableBudget(allocated: Money, committed: Money, actual: Money): Money {
  return subtractMoney(allocated, committed, actual);
}

/** Parse user input like "1,250.50" into minor units for the currency. Returns null when invalid. */
export function parseMoneyInput(input: string, currency: string): number | null {
  const cleaned = input.replace(/[\s,]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const digits = minorDigits(currency);
  const [whole = "0", fraction = ""] = cleaned.replace("-", "").split(".");
  if (fraction.length > digits) return null;
  const minor = Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0") || 0);
  return cleaned.startsWith("-") ? -minor : minor;
}
