// Resolves /c/[camp] for the signed-in user. Deduplicated per request with React cache.
// Unknown camps and camps the user isn't a member of resolve identically (tenant isolation, tests 1 and 15).

import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { api, ApiError } from "@/lib/api";
import type { Access, Camp, Me, Membership } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";

export type CampContext = { camp: Camp; access: Access; me: Me; memberships: Membership[] };
export type CampResolution = { ok: true; ctx: CampContext } | { ok: false; reason: "tenant" | "error"; requestId?: string };

export const resolveCamp = cache(async (slug: string): Promise<CampResolution> => {
  const session = await getSession();
  if (!session.token) redirect(`/login?next=/c/${encodeURIComponent(slug)}/home`);
  try {
    const [memberships, me] = await Promise.all([api.memberships(session), api.me(session)]);
    // A membership still waiting for verification can't open the camp yet.
    if (!memberships.some((m) => m.slug === slug && m.membershipStatus === "active")) return { ok: false, reason: "tenant" };
    const camp = await api.campBySlug(session, slug);
    const access = await api.access(session, camp.campId);
    return { ok: true, ctx: { camp, access, me, memberships } };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect(`/login?next=/c/${encodeURIComponent(slug)}/home`);
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return { ok: false, reason: "tenant" };
    if (error instanceof ApiError) return { ok: false, reason: "error", requestId: error.problem.requestId };
    throw error;
  }
});
