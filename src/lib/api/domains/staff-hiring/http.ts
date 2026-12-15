import "server-only";
import { get, post, put, request } from "../../http/core";
import type { StaffHiringApi } from "./contract";

const h = (id: string) => `/households/${encodeURIComponent(id)}/hiring`;
const e = encodeURIComponent;
const a = (id: string, appId: string) => `${h(id)}/applications/${e(appId)}`;
/** POST with If-Match (stage moves carry the version the screen loaded). */
const postV = (s: Parameters<typeof get>[0], path: string, body: unknown, version: number) => request(s, "POST", path, body, String(version)).then((r) => r.data as never);

export const staffHiringHttp: StaffHiringApi = {
  hiringDirectory: (s, id, q) => {
    const p = new URLSearchParams();
    if (q.q) p.set("q", q.q);
    if (q.role) p.set("role", q.role);
    if (q.availability) p.set("availability", q.availability);
    if (q.providerId) p.set("provider", q.providerId);
    const qs = p.toString();
    return get(s, `${h(id)}/directory${qs ? `?${qs}` : ""}`);
  },
  hiringListing: (s, id, listingId) => get(s, `${h(id)}/listings/${e(listingId)}`),
  hiringApplications: (s, id) => get(s, `${h(id)}/applications`),
  hiringApplication: (s, id, appId) => get(s, a(id, appId)),
  requestContact: (s, id, listingId, input) => post(s, `${h(id)}/listings/${e(listingId)}/contact`, input),
  recordConsent: (s, id, appId, decision, version) => postV(s, `${a(id, appId)}/consent`, { decision }, version),
  scheduleInterview: (s, id, appId, input, version) => put(s, `${a(id, appId)}/interview`, input, String(version)),
  recordInterview: (s, id, appId, input, version) => postV(s, `${a(id, appId)}/interview/result`, input, version),
  recordCheck: (s, id, appId, checkId, input, version) => postV(s, `${a(id, appId)}/checks/${e(checkId)}`, input, version),
  sendOffer: (s, id, appId, input, version) => postV(s, `${a(id, appId)}/offer`, input, version),
  recordOfferAnswer: (s, id, appId, decision, version) => postV(s, `${a(id, appId)}/offer/answer`, { decision }, version),
  assignCandidate: (s, id, appId, version) => postV(s, `${a(id, appId)}/assign`, {}, version),
  addHiringNote: (s, id, appId, body) => post(s, `${a(id, appId)}/notes`, { body }),
  closeApplication: (s, id, appId, version) => postV(s, `${a(id, appId)}/close`, {}, version),
};
