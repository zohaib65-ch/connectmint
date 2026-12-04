import "server-only";
import { get, patch, post, put, request } from "../../http/core";
import type { MaintenanceApi } from "./contract";
import type { CrewMember, DeliveryQuery, MaintenanceCategory, MaintenanceLocation, RequestQuery, StaffHousehold } from "./types";

const etag = (version: number) => `"${version}"`;
const base = (campId: string) => `/camps/${campId}/maintenance`;
const req = (campId: string, id: string) => `${base(campId)}/requests/${encodeURIComponent(id)}`;

/** POST with If-Match (the shared `post` helper has no If-Match parameter). */
const postIfMatch = <T>(s: Parameters<typeof get>[0], path: string, body: unknown, version: number) =>
  request<T>(s, "POST", path, body, etag(version)).then((r) => r.data);
const delIfMatch = (s: Parameters<typeof get>[0], path: string, version: number) =>
  request<void>(s, "DELETE", path, undefined, etag(version)).then(() => undefined);

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const maintenanceHttp: MaintenanceApi = {
  maintenanceCategories: async (s, campId) => (await get<{ items: MaintenanceCategory[] }>(s, `${base(campId)}/categories`)).items,
  maintenanceLocations: async (s, campId) => (await get<{ items: MaintenanceLocation[] }>(s, `${base(campId)}/locations`)).items,
  maintenanceStaffHouseholds: async (s, campId) =>
    (await get<{ items: StaffHousehold[] }>(s, `${base(campId)}/households-for-staff`)).items,
  maintenanceRequests: (s, campId, query: RequestQuery) => get(s, `${base(campId)}/requests${qs(query)}`),
  // The shared request helper sets a fresh Idempotency-Key per call; the key from the form is used by the mock only.
  createMaintenanceRequest: (s, campId, input) => post(s, `${base(campId)}/requests`, input),
  maintenanceRequest: (s, campId, id) => get(s, req(campId, id)),
  editMaintenanceRequest: (s, campId, id, input, version) =>
    patch(
      s,
      req(campId, id),
      {
        description: input.description,
        location: input.locationDetails !== undefined ? { details: input.locationDetails } : undefined,
        accessTimes: input.accessTimes,
        someoneHome: input.someoneHome,
        accessNotes: input.accessNotes,
      },
      etag(version),
    ),
  cancelMaintenanceRequest: (s, campId, id, version) => postIfMatch(s, `${req(campId, id)}/cancel`, {}, version),
  updateMaintenanceStatus: (s, campId, id, input, version) => postIfMatch(s, `${req(campId, id)}/status`, input, version),
  assignMaintenanceRequest: (s, campId, id, input, version) => postIfMatch(s, `${req(campId, id)}/assignment`, input, version),
  bulkAssignMaintenance: (s, campId, input) => post(s, `${base(campId)}/requests/bulk-assign`, input),
  triageMaintenanceRequest: (s, campId, id, input, version) => patch(s, `${req(campId, id)}/triage`, input, etag(version)),
  escalateMaintenanceRequest: (s, campId, id, reason, version) => postIfMatch(s, `${req(campId, id)}/escalate`, { reason }, version),
  reopenMaintenanceRequest: (s, campId, id, reason, version) => postIfMatch(s, `${req(campId, id)}/reopen`, { reason }, version),
  confirmMaintenanceResolved: (s, campId, id, version) => postIfMatch(s, `${req(campId, id)}/confirm-resolved`, {}, version),
  closeMaintenanceRequest: (s, campId, id, note, version) => postIfMatch(s, `${req(campId, id)}/close`, { note }, version),
  maintenanceMessages: (s, campId, id, visibility) => get(s, `${req(campId, id)}/messages${qs({ visibility })}`),
  sendMaintenanceMessage: (s, campId, id, input) => post(s, `${req(campId, id)}/messages`, input),
  addMaintenancePhotos: (s, campId, id, photoUploadIds) => post(s, `${req(campId, id)}/photos`, { photoUploadIds }),
  maintenanceTimeline: (s, campId, id) => get(s, `${req(campId, id)}/timeline`),
  maintenanceCrew: async (s, campId) => (await get<{ items: CrewMember[] }>(s, `${base(campId)}/crew`)).items,

  routingRules: (s, campId) => get(s, `${base(campId)}/routing/rules`),
  createRoutingRule: (s, campId, input) => post(s, `${base(campId)}/routing/rules`, input),
  updateRoutingRule: (s, campId, ruleId, input, version) => patch(s, `${base(campId)}/routing/rules/${ruleId}`, input, etag(version)),
  deleteRoutingRule: (s, campId, ruleId, version) => delIfMatch(s, `${base(campId)}/routing/rules/${ruleId}`, version),
  reorderRoutingRules: (s, campId, ruleIds, version) => put(s, `${base(campId)}/routing/rules/order`, { ruleIds }, etag(version)),
  testRoutingMatch: (s, campId, input) => post(s, `${base(campId)}/routing/test-match`, input),
  sendRoutingTestEmail: (s, campId, ruleId) => post(s, `${base(campId)}/routing/rules/${ruleId}/test-email`),
  routingRecipients: (s, campId) => get(s, `${base(campId)}/routing/recipients`),
  createRoutingRecipient: (s, campId, input) => post(s, `${base(campId)}/routing/recipients`, input),
  updateRoutingRecipient: (s, campId, id, input, version) => patch(s, `${base(campId)}/routing/recipients/${id}`, input, etag(version)),
  deleteRoutingRecipient: (s, campId, id, version) => delIfMatch(s, `${base(campId)}/routing/recipients/${id}`, version),
  resendRecipientVerification: async (s, campId, id) => {
    await post(s, `${base(campId)}/routing/recipients/${id}/resend-verification`);
  },
  routingInboxes: (s, campId) => get(s, `${base(campId)}/routing/inboxes`),
  createRoutingInbox: (s, campId, input) => post(s, `${base(campId)}/routing/inboxes`, input),
  updateRoutingInbox: (s, campId, id, input, version) => patch(s, `${base(campId)}/routing/inboxes/${id}`, input, etag(version)),
  deleteRoutingInbox: (s, campId, id, version) => delIfMatch(s, `${base(campId)}/routing/inboxes/${id}`, version),
  resendInboxVerification: async (s, campId, id) => {
    await post(s, `${base(campId)}/routing/inboxes/${id}/resend-verification`);
  },
  routingDeliveries: (s, campId, query: DeliveryQuery = {}) => get(s, `${base(campId)}/routing/deliveries${qs(query)}`),
  retryRoutingDelivery: (s, campId, id) => post(s, `${base(campId)}/routing/deliveries/${id}/retry`),
  routingInbound: (s, campId) => get(s, `${base(campId)}/routing/inbound`),

  maintenanceLink: (s, token) => get(s, `/maintenance-links/${encodeURIComponent(token)}`),
  acknowledgeMaintenanceLink: (s, token) => post(s, `/maintenance-links/${encodeURIComponent(token)}/acknowledge`),
  confirmMaintenanceLink: (s, token) => post(s, `/maintenance-links/${encodeURIComponent(token)}/confirm`),
};
