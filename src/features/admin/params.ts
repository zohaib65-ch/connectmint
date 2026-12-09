// Search-param helpers for the admin pages.

export type Search = Record<string, string | string[] | undefined>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** The value when it's one of `allowed`, else undefined. */
export const pick = <T extends string>(v: string | string[] | undefined, allowed: readonly T[]): T | undefined => {
  const s = one(v);
  return (allowed as readonly string[]).includes(s) ? (s as T) : undefined;
};
export const pageOf = (v: string | string[] | undefined) => Math.max(1, Math.min(1000, Number(one(v)) || 1));
export const text = (v: string | string[] | undefined) => one(v).slice(0, 100) || undefined;
