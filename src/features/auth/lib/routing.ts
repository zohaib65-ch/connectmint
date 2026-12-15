import "server-only";
import { api, type Session } from "@/lib/api";
import { safeAuthNext, verifyPath } from "./next";

/**
 * Rule 2, post-sign-in routing: unverified → /verify; valid next → next; exactly one active
 * membership → that camp; otherwise the community selector.
 */
export async function routeAfterSignIn(session: Session, next: string | null): Promise<string> {
  const me = await api.me(session);
  if (!me.verified) return verifyPath(next);
  const safe = safeAuthNext(next);
  if (safe) return safe;
  const memberships = await api.memberships(session);
  const active = memberships.filter((m) => m.status !== "suspended" && m.membershipStatus === "active");
  if (!memberships.length && (await api.myHouseholds(session)).length) return "/homeconnect";
  // M3 Batch 4: a household staff login (no camp, no household of their own) opens the Staff workspace.
  if (!memberships.length && (await api.myStaffWorkplaces(session)).length) return "/homeconnect/work";
  return active.length === 1 && memberships.length === 1 ? `/c/${active[0]!.slug}/home` : "/communities";
}
