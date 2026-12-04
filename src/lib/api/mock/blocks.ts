// One block list per camp, shared by every mock domain (wall, directory, messaging). Decision: a block hides the
// blocked person's posts and comments from the blocker everywhere, and stops messages and mentions in both
// directions. Rebuilt by "Reset demo data".

import "server-only";
import { defineDomainStore } from "./core";

const DAY = 86_400_000;

/** Seeded blocks: blocker → blocked, in Alder Grove. */
const seed: { campId: string; by: string; target: string; daysAgo: number }[] = [
  { campId: "camp_alder", by: "u_noor", target: "x_oliver", daysAgo: 12 },
  { campId: "camp_alder", by: "x_viktor", target: "u_noor", daysAgo: 20 },
];

const blocksDb = defineDomainStore("blocks", () => {
  const now = Date.now();
  const map = new Map<string, Map<string, number>>();
  for (const b of seed) {
    const key = `${b.campId}:${b.by}`;
    const m = map.get(key) ?? new Map<string, number>();
    m.set(b.target, now - b.daysAgo * DAY);
    map.set(key, m);
  }
  return map;
});

/** People `personId` has blocked, with when. */
export function blocksOf(campId: string, personId: string): Map<string, number> {
  return blocksDb().get(`${campId}:${personId}`) ?? new Map();
}

/** Ids `personId` has blocked. */
export function blockedBy(campId: string, personId: string): Set<string> {
  return new Set(blocksOf(campId, personId).keys());
}

/** Ids of people who blocked `personId`. */
export function whoBlocked(campId: string, personId: string): Set<string> {
  const out = new Set<string>();
  for (const [key, targets] of blocksDb()) if (key.startsWith(`${campId}:`) && targets.has(personId)) out.add(key.slice(campId.length + 1));
  return out;
}

export const hasBlocked = (campId: string, by: string, target: string) => blocksOf(campId, by).has(target);

/** True when either person blocked the other (no messages or mentions between them). */
export const blockedEitherWay = (campId: string, a: string, b: string) => hasBlocked(campId, a, b) || hasBlocked(campId, b, a);

export function addBlock(campId: string, by: string, target: string): void {
  const key = `${campId}:${by}`;
  const m = blocksDb().get(key) ?? new Map<string, number>();
  m.set(target, Date.now());
  blocksDb().set(key, m);
}

export function removeBlock(campId: string, by: string, target: string): void {
  blocksDb().get(`${campId}:${by}`)?.delete(target);
}
