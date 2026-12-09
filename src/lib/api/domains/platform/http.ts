import "server-only";
import type { Session } from "../../contract";
import { get, patch, put, request } from "../../http/core";
import type { PlatformApi } from "./contract";

const e = encodeURIComponent;
const qs = (q: Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "") p.set(k, String(v));
  return p.size ? `?${p}` : "";
};
const postIf = <T>(s: Session, path: string, body: unknown, version: number) => request<T>(s, "POST", path, body, String(version)).then((r) => r.data);

export const platformHttp: PlatformApi = {
  platformOverview: (s) => get(s, "/platform/overview"),
  platformTenants: (s, q) => get(s, `/platform/tenants${qs(q)}`),
  platformTenant: (s, id) => get(s, `/platform/tenants/${e(id)}`),
  setTenantStatus: (s, id, input, version) => postIf(s, `/platform/tenants/${e(id)}/status`, input, version),
  setEntitlementOverride: (s, id, feature, input) =>
    input ? put(s, `/platform/tenants/${e(id)}/entitlements/${e(feature)}`, input) : request(s, "DELETE", `/platform/tenants/${e(id)}/entitlements/${e(feature)}`).then((r) => r.data as never),
  platformPlans: (s) => get(s, "/platform/plans"),
  platformInvoices: (s, q) => get(s, `/platform/invoices${qs(q)}`),
  supportTickets: (s, q) => get(s, `/platform/support/tickets${qs(q)}`),
  supportTicket: (s, id) => get(s, `/platform/support/tickets/${e(id)}`),
  updateSupportTicket: (s, id, input) => patch(s, `/platform/support/tickets/${e(id)}`, input),
  platformAudit: (s, q) => get(s, `/platform/audit${qs(q)}`),
};
