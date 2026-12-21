import "server-only";
import { get, post, put, request } from "../../http/core";
import type { ConnectApi } from "./contract";
import type { ConnectSide } from "./types";

const c = (s: ConnectSide) => `/connect/${s.suite}/${encodeURIComponent(s.tenantId)}`;
const qs = (q: Record<string, string | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "" && v !== false) p.set(k, String(v));
  const t = p.toString();
  return t ? `?${t}` : "";
};
const send = <T>(s: Parameters<typeof get>[0], path: string, body: unknown, key?: string, ifMatch?: string) => request<T>(s, "POST", path, body, ifMatch, key).then((r) => r.data);
const b = (id: string) => `/businesses/${encodeURIComponent(id)}`;

export const connectHttp: ConnectApi = {
  connectMarketplace: (s, side, q) => get(s, `${c(side)}/marketplace${qs(q)}`),
  connectProvider: (s, side, slug) => get(s, `${c(side)}/marketplace/${encodeURIComponent(slug)}`),
  reportConnectProvider: (s, side, slug, reason) => post(s, `${c(side)}/marketplace/${encodeURIComponent(slug)}/reports`, { reason }),
  connectRequests: (s, side, q) => get(s, `${c(side)}/requests${qs(q)}`),
  connectRequest: (s, side, id) => get(s, `${c(side)}/requests/${encodeURIComponent(id)}`),
  createConnectRequest: (s, side, input, key) => send(s, `${c(side)}/requests`, input, key),
  connectRequestStep: (s, side, id, action, input, version, key) => send(s, `${c(side)}/requests/${encodeURIComponent(id)}/${action}`, input, key, String(version)),
  connectGrants: (s, side) => get(s, `${c(side)}/grants`),
  revokeConnectGrant: (s, side, id, reason, version) => send(s, `${c(side)}/grants/${encodeURIComponent(id)}/revoke`, { reason }, undefined, String(version)),
  connectModeration: (s, side) => get(s, `${c(side)}/moderation`),
  moderateConnectListing: (s, side, providerId, audience, action, version) => send(s, `${c(side)}/moderation/${encodeURIComponent(providerId)}/${action}`, { audience }, undefined, String(version)),
  connectProfile: (s, id) => get(s, `${b(id)}/marketplace-profile`),
  updateConnectProfile: (s, id, input, version) => put(s, `${b(id)}/marketplace-profile`, input, String(version)),
  requestConnectVerification: (s, id) => post(s, `${b(id)}/marketplace-profile/verification`, {}),
  connectTransport: (s, side) => get(s, `${c(side)}/transport`),
  linkConnectTransport: (s, campId, input, key) => send(s, `/camps/${encodeURIComponent(campId)}/transport-links`, input, key),
  assignConnectTransport: (s, id, linkId, input, version) => put(s, `${b(id)}/transport-links/${encodeURIComponent(linkId)}/assignment`, input, String(version)),
  logConnectMaintenance: (s, id, vehicleId, input, version) => send(s, `${b(id)}/vehicles/${encodeURIComponent(vehicleId)}/maintenance`, input, undefined, String(version)),
};
