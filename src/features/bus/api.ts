import "server-only";
import { api, ApiError } from "@/lib/api";
import type { ApprovalType, Direction } from "@/lib/api/domains/bus/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for BUS-01…16. Each returns a Result so pages render PermissionDenied / PlanGate /
// ErrorState from the problem (403 bus_not_participant, 404, 423 plan_locked) instead of throwing.

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export async function getBusContext(campId: string) {
  const s = await getSession();
  return result(() => api.busContext(s, campId));
}

/** BUS-01: dashboard, the next ten school days of rides, duty summary and open change requests. */
export async function getParentHome(campId: string, from?: string) {
  const s = await getSession();
  return result(async () => {
    const [dashboard, rides, changes] = await Promise.all([api.busDashboard(s, campId), api.busRides(s, campId, { from, days: 10 }), api.changeRequests(s, campId, "all")]);
    const duty = dashboard.showDuty ? await api.dutySummary(s, campId) : null;
    return { dashboard, rides, changes: changes.items, duty };
  });
}

/** BUS-02: options, saved enrollment or draft. */
export async function getEnrollment(campId: string) {
  const s = await getSession();
  return result(async () => {
    const [options, enrollment] = await Promise.all([api.enrollmentOptions(s, campId), api.enrollment(s, campId)]);
    return { options, enrollment };
  });
}

/** BUS-03: change request form data. */
export async function getChangeForm(campId: string) {
  const s = await getSession();
  return result(async () => {
    const [options, enrollment, changes] = await Promise.all([api.enrollmentOptions(s, campId), api.enrollment(s, campId), api.changeRequests(s, campId, "all")]);
    return { options, enrollment, changes: changes.items };
  });
}

/** BUS-04: shifts in range, summary and swaps. */
export async function getDuty(campId: string, q: { from: string; to: string; busId?: string; direction?: string; open?: boolean; mine?: boolean }) {
  const s = await getSession();
  return result(async () => {
    const [shifts, summary, swaps] = await Promise.all([api.duty(s, campId, q), api.dutySummary(s, campId), api.swaps(s, campId)]);
    return { shifts: shifts.items, summary, swaps: swaps.items };
  });
}

export async function getShift(campId: string, shiftId: string) {
  const s = await getSession();
  return result(() => api.shift(s, campId, shiftId));
}

export async function getManifest(campId: string, busId: string, date: string, direction: Direction) {
  const s = await getSession();
  return result(() => api.manifest(s, campId, busId, date, direction));
}

export async function getLiveBoard(campId: string, busId: string, q: { date?: string; direction?: Direction }) {
  const s = await getSession();
  return result(() => api.liveBoard(s, campId, busId, q));
}

export async function getChannel(campId: string, busId: string) {
  const s = await getSession();
  return result(() => api.busChannel(s, campId, busId));
}

export async function getCoordinatorDashboard(campId: string, q: { termId?: string; grade?: string }) {
  const s = await getSession();
  return result(() => api.coordinatorDashboard(s, campId, q));
}

/** BUS-10: terms, the selected term and its planning figures, buses and assignment proposal. */
export async function getTermPlanner(campId: string, termId?: string) {
  const s = await getSession();
  return result(async () => {
    const terms = await api.terms(s, campId);
    const id = termId && terms.items.some((t) => t.id === termId) ? termId : (terms.items.find((t) => t.status === "published") ?? terms.items[0])?.id;
    if (!id) return { terms: terms.items, term: null, planning: null, settings: null };
    const [term, planning, settings] = await Promise.all([api.term(s, campId, id), api.termPlanning(s, campId, id), api.busProgramSettings(s, campId).catch(() => null)]);
    return { terms: terms.items, term, planning, settings };
  });
}

export async function getRules(campId: string, termId: string, q: { status?: string; type?: string; page?: number }) {
  const s = await getSession();
  return result(async () => {
    const [rules, exemptions, codes, audit] = await Promise.all([api.rules(s, campId, termId), api.exemptions(s, campId, q), api.reasonCodes(s, campId), api.busAudit(s, campId, "all")]);
    return { rules, exemptions, codes: codes.items, audit: audit.items };
  });
}

export async function getRoutes(campId: string, termId: string) {
  const s = await getSession();
  return result(async () => {
    const [routes, vehicles, buses, proposal] = await Promise.all([api.routes(s, campId), api.vehicles(s, campId), api.termBuses(s, campId, termId), api.proposal(s, campId, termId)]);
    return { routes: routes.items, supervision: routes.supervision, vehicles: vehicles.items, buses: buses.items, proposal };
  });
}

export async function getRelease(campId: string, termId: string) {
  const s = await getSession();
  return result(() => api.releaseSettings(s, campId, termId));
}

export async function getRoster(campId: string, termId: string, q: { busId?: string; date?: string; staffing?: "under"; page?: number }, ai: boolean) {
  const s = await getSession();
  return result(async () => {
    const [templates, blackouts, versions, shifts, buses] = await Promise.all([
      api.shiftTemplates(s, campId, termId),
      api.blackouts(s, campId, termId),
      api.rosterVersions(s, campId, termId),
      api.rosterShifts(s, campId, { termId, ...q }),
      api.termBuses(s, campId, termId),
    ]);
    const suggestions = ai ? await api.rosterSuggestions(s, campId, termId).then((r) => r.items).catch(() => null) : null;
    return { templates: templates.items, blackouts, versions: versions.items, shifts, buses: buses.items, suggestions };
  });
}

export async function getApprovals(campId: string, q: { status: "pending" | "decided"; type?: ApprovalType; page?: number }, selected?: string) {
  const s = await getSession();
  return result(async () => {
    const [list, codes] = await Promise.all([api.approvals(s, campId, q), api.reasonCodes(s, campId)]);
    const detail = selected ? await api.approval(s, campId, selected).catch(() => null) : null;
    return { list, codes: codes.items.filter((c) => c.active && c.appliesTo.includes("decision")), detail };
  });
}

export async function getNotices(campId: string, page: number) {
  const s = await getSession();
  return result(async () => {
    const [options, notices, templates] = await Promise.all([api.noticeOptions(s, campId), api.busNotices(s, campId, page), api.statusTemplates(s, campId)]);
    return { options, notices, templates: templates.items };
  });
}
