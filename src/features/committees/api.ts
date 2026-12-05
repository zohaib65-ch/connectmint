import "server-only";
import { cache } from "react";
import { api, ApiError } from "@/lib/api";
import type { Committee, CommitteeQuery, ProjectQuery, ViewerCommitteeRole } from "@/lib/api/domains/committees/types";
import type { Problem, Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { resolveCamp, type CampContext, type CampResolution } from "@/lib/tenant/resolve";

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export const DIRECTORY_PAGE_SIZE = 25;

/** COM-01: one page of the directory. */
export async function getCommitteeDirectory(campId: string, query: CommitteeQuery) {
  const session = await getSession();
  return result(() => api.committees(session, campId, { limit: DIRECTORY_PAGE_SIZE, ...query }));
}

/** COM-02, COM-04: type, parent, people and budget options for the form. */
export async function getCommitteeFormOptions(campId: string, committeeId?: string) {
  const session = await getSession();
  return result(() => api.committeeFormOptions(session, campId, committeeId));
}

/** GET {c}, deduplicated per request (layout and page both read it). */
export const getCommittee = cache(async (campId: string, committeeId: string): Promise<Result<Committee>> => {
  const session = await getSession();
  return result(() => api.committee(session, campId, committeeId));
});

/** COM-03: dashboard counts, next meeting, events, first page of activity. Sections fail independently. */
export async function getCommitteeDashboard(campId: string, committeeId: string) {
  const session = await getSession();
  const [dashboard, activity] = await Promise.all([
    result(() => api.committeeDashboard(session, campId, committeeId)),
    result(() => api.committeeActivity(session, campId, committeeId)),
  ]);
  return { dashboard, activity };
}

/** COM-05: members, plus requests and audit for managers. */
export async function getCommitteeMembers(campId: string, committeeId: string, canManage: boolean, query: { q?: string; role?: string }) {
  const session = await getSession();
  return result(async () => {
    const [members, requests, audit] = await Promise.all([
      api.committeeMembers(session, campId, committeeId, query),
      canManage ? api.committeeMembershipRequests(session, campId, committeeId, "pending") : Promise.resolve(null),
      canManage ? api.committeeAudit(session, campId, committeeId, "membership") : Promise.resolve(null),
    ]);
    return { members, requests: requests?.items ?? [], audit: audit?.items ?? [] };
  });
}

/** COM-06: projects plus the member list for owner pickers and filters. */
export async function getCommitteeProjects(campId: string, committeeId: string, query: ProjectQuery) {
  const session = await getSession();
  return result(async () => {
    const [projects, members, allOpen] = await Promise.all([
      api.committeeProjects(session, campId, committeeId, query),
      api.committeeMembers(session, campId, committeeId, {}),
      api.committeeProjects(session, campId, committeeId, {}),
    ]);
    return { projects: projects.items, members: members.items.filter((m) => m.role !== "invited"), allProjects: allOpen.items };
  });
}

/** COM-07: project, activity, members and sibling projects (dependency picker). */
export async function getCommitteeProject(campId: string, committeeId: string, projectId: string) {
  const session = await getSession();
  return result(async () => {
    const [project, activity, members, siblings] = await Promise.all([
      api.committeeProject(session, campId, committeeId, projectId),
      api.committeeProjectActivity(session, campId, committeeId, projectId),
      api.committeeMembers(session, campId, committeeId, {}),
      api.committeeProjects(session, campId, committeeId, {}),
    ]);
    return { project, activity: activity.items, members: members.items.filter((m) => m.role !== "invited"), siblings: siblings.items };
  });
}

export type CommitteeWorkspace = {
  ctx: CampContext;
  /** `/c/{slug}` */
  base: string;
  /** `/c/{slug}/committees/{committeeId}` */
  href: string;
  committee: Committee;
  /** chair, co_chair, secretary, treasurer, member or none. */
  role: ViewerCommitteeRole;
  /** Members and managers in scope (ADM, COO) can open the workspace tabs. */
  canOpenWorkspace: boolean;
};

export type WorkspaceResolution =
  | { ok: true; ws: CommitteeWorkspace }
  | { ok: false; kind: "tenant"; resolution: Extract<CampResolution, { ok: false }> }
  | { ok: false; kind: "section"; ctx: CampContext }
  | { ok: false; kind: "problem"; ctx: CampContext; problem: Problem };

/**
 * Server helper for every committee workspace page (this module and meetings, volunteers, reports, documents):
 * resolves the camp, checks the committees section, loads the committee and the viewer's committee role.
 */
export const loadCommitteeWorkspace = cache(async (slug: string, committeeId: string): Promise<WorkspaceResolution> => {
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return { ok: false, kind: "tenant", resolution };
  const { ctx } = resolution;
  if (!ctx.access.roles.some((r) => r.role === "resident") || !ctx.camp.features.includes("committees.basic")) return { ok: false, kind: "section", ctx };
  const res = await getCommittee(ctx.camp.campId, committeeId);
  if (!res.ok) return { ok: false, kind: "problem", ctx, problem: res.problem };
  const base = `/c/${ctx.camp.slug}`;
  const committee = res.data;
  return {
    ok: true,
    ws: {
      ctx,
      base,
      href: `${base}/committees/${committee.id}`,
      committee,
      role: committee.viewer.role,
      canOpenWorkspace: committee.viewer.isMember || committee.viewer.canManage,
    },
  };
});
