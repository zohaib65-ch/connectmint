import "server-only";
import { api, ApiError } from "@/lib/api";
import type { DeliveryQuery, RequestQuery } from "@/lib/api/domains/maintenance/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export const PAGE_SIZE = 25;

/** MNT-01, MNT-04, MNT-05: one page of requests for a scope and queue. */
export async function getRequests(campId: string, query: RequestQuery) {
  const session = await getSession();
  return result(() => api.maintenanceRequests(session, campId, { limit: PAGE_SIZE, ...query }));
}

/** MNT-02: categories, common areas and (STF) households. */
export async function getNewRequestOptions(campId: string, isStaff: boolean) {
  const session = await getSession();
  return result(async () => {
    const [categories, locations, households] = await Promise.all([
      api.maintenanceCategories(session, campId),
      api.maintenanceLocations(session, campId),
      isStaff ? api.maintenanceStaffHouseholds(session, campId) : Promise.resolve([]),
    ]);
    return { categories, locations, households };
  });
}

/** MNT-03: request, both threads (internal only when allowed), timeline and crew (coordinators). */
export async function getRequestDetail(campId: string, requestId: string) {
  const session = await getSession();
  return result(async () => {
    const request = await api.maintenanceRequest(session, campId, requestId);
    const staffSide = request.viewerRole !== "household";
    const [messages, internal, timeline, crew] = await Promise.all([
      api.maintenanceMessages(session, campId, requestId, "resident"),
      staffSide ? api.maintenanceMessages(session, campId, requestId, "internal") : Promise.resolve({ items: [], nextCursor: null }),
      api.maintenanceTimeline(session, campId, requestId),
      request.viewerRole === "coordinator" ? api.maintenanceCrew(session, campId) : Promise.resolve([]),
    ]);
    return { request, messages: messages.items, internal: internal.items, timeline: timeline.items, crew };
  });
}

/** MNT-04: queue page, summary counts, crew workload, filter options. */
export async function getConsole(campId: string, query: RequestQuery) {
  const session = await getSession();
  return result(async () => {
    const [page, crew, categories, locations] = await Promise.all([
      api.maintenanceRequests(session, campId, { limit: PAGE_SIZE, ...query, scope: "all", summary: true }),
      api.maintenanceCrew(session, campId),
      api.maintenanceCategories(session, campId),
      api.maintenanceLocations(session, campId),
    ]);
    return { page, crew, categories, locations };
  });
}

/** MNT-06: everything the routing tabs need (lists are small; tables page client-side over the URL). */
export async function getRouting(campId: string, deliveryQuery: DeliveryQuery) {
  const session = await getSession();
  return result(async () => {
    const [rules, recipients, inboxes, deliveries, inbound, categories, locations] = await Promise.all([
      api.routingRules(session, campId),
      api.routingRecipients(session, campId),
      api.routingInboxes(session, campId),
      api.routingDeliveries(session, campId, deliveryQuery),
      api.routingInbound(session, campId),
      api.maintenanceCategories(session, campId),
      api.maintenanceLocations(session, campId),
    ]);
    return { rules, recipients: recipients.items, inboxes: inboxes.items, deliveries, inbound: inbound.items, categories, locations };
  });
}

/** MNT-08: resolve a public deep link (session cookie if present). */
export async function getMaintenanceLink(token: string) {
  const session = await getSession();
  return result(() => api.maintenanceLink(session, token));
}
