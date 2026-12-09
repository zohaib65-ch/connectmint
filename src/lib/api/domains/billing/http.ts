import "server-only";
import type { Session } from "../../contract";
import { del, get, patch, post, request } from "../../http/core";
import type { BillingApi } from "./contract";

const c = (campId: string) => `/camps/${encodeURIComponent(campId)}/billing`;
const postIf = <T>(s: Session, path: string, body: unknown, version: number) => request<T>(s, "POST", path, body, String(version)).then((r) => r.data);
const delIf = <T>(s: Session, path: string, version: number) => request<T>(s, "DELETE", path, undefined, String(version)).then((r) => r.data);

export const billingHttp: BillingApi = {
  billingSummary: (s, campId) => get(s, c(campId)),
  billingPlans: (s, campId) => get(s, `${c(campId)}/plans`),
  previewPlanChange: (s, campId, input) => post(s, `${c(campId)}/preview`, input),
  changePlan: (s, campId, input, version) => postIf(s, `${c(campId)}/subscription`, input, version),
  cancelScheduledChange: (s, campId, version) => delIf(s, `${c(campId)}/subscription/scheduled-change`, version),
  setAutoRenew: (s, campId, autoRenew, version) => patch(s, `${c(campId)}/subscription`, { autoRenew }, String(version)),
  applyCoupon: (s, campId, code) => post(s, `${c(campId)}/coupon`, { code }),
  removeCoupon: (s, campId) => del(s, `${c(campId)}/coupon`),
  invoices: (s, campId, q) => {
    const p = new URLSearchParams();
    if (q.status) p.set("status", q.status);
    if (q.page) p.set("page", String(q.page));
    return get(s, `${c(campId)}/invoices${p.size ? `?${p}` : ""}`);
  },
  billingPortal: (s, campId, input) => post(s, `${c(campId)}/portal`, input),
  completePortal: (s, campId, sessionId, outcome) => post(s, `${c(campId)}/portal/complete`, { sessionId, outcome }),
  retryPayment: (s, campId) => post(s, `${c(campId)}/retry`),
};
