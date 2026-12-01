import { safeClientNext } from "./client-next";

/** Rule 1: a same-origin relative path that isn't an auth route that would loop. */
export const safeAuthNext = safeClientNext;

export const verifyPath = (next: string | null) => {
  const safe = safeAuthNext(next);
  return safe ? `/verify?next=${encodeURIComponent(safe)}` : "/verify";
};
