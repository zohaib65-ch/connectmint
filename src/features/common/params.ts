// Search-param readers for Server Component pages: untrusted strings in, bounded values out.

export type SP = Record<string, string | string[] | undefined>;

export const str = (v: string | string[] | undefined, max = 120): string | undefined => {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.length <= max ? s : undefined;
};

export const oneOf = <T extends string>(v: string | string[] | undefined, allowed: readonly T[], fallback: T): T => {
  const s = str(v, 40);
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : fallback;
};

export const int = (v: string | string[] | undefined, min: number, max: number): number | undefined => {
  const s = str(v, 10);
  if (!s || !/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n >= min && n <= max ? n : undefined;
};

export const dateParam = (v: string | string[] | undefined): string | undefined => {
  const s = str(v, 10);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
};

export const timeParam = (v: string | string[] | undefined): string | undefined => {
  const s = str(v, 5);
  return s && /^\d{2}:\d{2}$/.test(s) ? s : undefined;
};

export const pageParam = (v: string | string[] | undefined) => int(v, 1, 999) ?? 1;

export const monthParam = (v: string | string[] | undefined): string | undefined => {
  const s = str(v, 7);
  return s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : undefined;
};

/** First and last day of a "YYYY-MM" month. */
export const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
};
