import "server-only";
import { del, get, patch, post, put, request } from "../../http/core";
import type { BusApi } from "./contract";

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "" && value !== false) sp.set(key, String(value));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

const e = encodeURIComponent;
const etag = (v: string) => `W/"${v}"`;
const b = (campId: string) => `/camps/${campId}/bus`;
const send = <T>(s: Parameters<typeof get>[0], method: string, path: string, body?: unknown, ifMatch?: string, key?: string) =>
  request<T>(s, method, path, body ?? {}, ifMatch ? etag(ifMatch) : undefined, key).then((r) => r.data);
const run = (campId: string, busId: string, date: string, dir: string) => `${b(campId)}/manifests/${e(busId)}/${date}/${dir}`;

export const busHttp: BusApi = {
  busContext: (s, c) => get(s, `${b(c)}/me`),

  busDashboard: (s, c) => get(s, `${b(c)}/dashboard`),
  busRides: (s, c, q) => get(s, `${b(c)}/rides${qs(q)}`),
  setAttendance: (s, c, id, input, key) => send(s, "PUT", `${b(c)}/rides/${e(id)}/attendance`, input, undefined, key),
  rideHistory: (s, c, id) => get(s, `${b(c)}/rides/${e(id)}/history`),

  enrollmentOptions: (s, c) => get(s, `${b(c)}/enrollment/options`),
  enrollment: (s, c) => get(s, `${b(c)}/enrollment`),
  saveEnrollmentDraft: (s, c, draft, ifMatch) => put(s, `${b(c)}/enrollment/draft`, draft, ifMatch ? etag(ifMatch) : undefined),
  submitEnrollment: (s, c, input, key) => send(s, "POST", `${b(c)}/enrollment/submit`, input, undefined, key),
  declineBus: (s, c, input) => post(s, `${b(c)}/enrollment/decline`, input),
  changeRequests: (s, c, status) => get(s, `${b(c)}/enrollment/change-requests${qs({ status })}`),
  createChangeRequest: (s, c, input, key) => send(s, "POST", `${b(c)}/enrollment/change-requests`, input, undefined, key),
  withdrawChangeRequest: (s, c, id) => del(s, `${b(c)}/enrollment/change-requests/${e(id)}`),

  duty: (s, c, q) => get(s, `${b(c)}/duty${qs(q)}`),
  dutySummary: (s, c) => get(s, `${b(c)}/duty/summary`),
  shift: async (s, c, id) => {
    const [shift, history] = await Promise.all([get<Omit<import("./types").ShiftDetail, "history">>(s, `${b(c)}/shifts/${e(id)}`), get<{ items: import("./types").ShiftAudit[] }>(s, `${b(c)}/shifts/${e(id)}/history`)]);
    return { ...shift, history: history.items };
  },
  claimShift: (s, c, id, shiftVersion, key) => send(s, "POST", `${b(c)}/shifts/${e(id)}/claims`, { shiftVersion }, undefined, key),
  releaseShift: (s, c, id, reason, key) => send(s, "POST", `${b(c)}/shifts/${e(id)}/release`, { reason }, undefined, key),
  swapCandidates: (s, c, id) => get(s, `${b(c)}/shifts/${e(id)}/swap-candidates`),
  requestSwap: (s, c, id, input, key) => send(s, "POST", `${b(c)}/shifts/${e(id)}/swaps`, input, undefined, key),
  swaps: async (s, c) => {
    const [incoming, outgoing] = await Promise.all([
      get<{ items: import("./types").Swap[] }>(s, `${b(c)}/swaps?direction=incoming`),
      get<{ items: import("./types").Swap[] }>(s, `${b(c)}/swaps?direction=outgoing`),
    ]);
    return { items: [...incoming.items, ...outgoing.items] };
  },
  respondSwap: (s, c, id, action, reason, key) => send(s, "POST", `${b(c)}/swaps/${e(id)}/${action}`, { reason }, undefined, key),
  checkIn: (s, c, id, key) => send(s, "POST", `${b(c)}/shifts/${e(id)}/check-in`, {}, undefined, key),
  completeShift: (s, c, id, key) => send(s, "POST", `${b(c)}/shifts/${e(id)}/complete`, {}, undefined, key),
  reportIssue: (s, c, id, input) => post(s, `${b(c)}/shifts/${e(id)}/issues`, input),
  decideCredit: (s, c, id, input, ifMatch) => send(s, "POST", `${b(c)}/shifts/${e(id)}/credit`, input, ifMatch),
  assignVolunteer: (s, c, id, input, key) => send(s, "POST", `${b(c)}/shifts/${e(id)}/assignments`, input, undefined, key),
  removeAssignment: (s, c, id, assignmentId, input) => send(s, "DELETE", `${b(c)}/shifts/${e(id)}/assignments/${e(assignmentId)}`, input),

  manifest: (s, c, bus, date, dir) => get(s, run(c, bus, date, dir)),
  setManifestStatus: (s, c, bus, date, dir, entry, input, key) => send(s, "POST", `${run(c, bus, date, dir)}/entries/${e(entry)}/status`, input, undefined, key),
  manifestEntryHistory: (s, c, bus, date, dir, entry) => get(s, `${run(c, bus, date, dir)}/entries/${e(entry)}/history`),
  emergencyContact: (s, c, bus, date, dir, entry) => get(s, `${run(c, bus, date, dir)}/entries/${e(entry)}/emergency-contact`),
  reportDiscrepancy: (s, c, bus, date, dir, input, key) => send(s, "POST", `${run(c, bus, date, dir)}/discrepancies`, input, undefined, key),
  closeManifest: (s, c, bus, date, dir, rosterVersion) => post(s, `${run(c, bus, date, dir)}/close`, { rosterVersion }),
  resolveDiscrepancy: (s, c, id, note) => post(s, `${b(c)}/discrepancies/${e(id)}/resolve`, { note }),

  liveBoard: (s, c, bus, q) => get(s, `${b(c)}/buses/${e(bus)}/status${qs(q)}`),
  postLiveStatus: (s, c, bus, input, key) => send(s, "POST", `${b(c)}/buses/${e(bus)}/status`, input, undefined, key),
  correctLiveStatus: (s, c, bus, id, input, ifMatch) => send(s, "POST", `${b(c)}/buses/${e(bus)}/status/${e(id)}/correction`, input, ifMatch),
  retractLiveStatus: (s, c, bus, id, reason) => post(s, `${b(c)}/buses/${e(bus)}/status/${e(id)}/retraction`, { reason }),
  setEtaConsent: (s, c, granted) => put(s, `/camps/${c}/me/consents/bus_eta`, { granted }),
  busProgramSettings: (s, c) => get(s, `${b(c)}/settings`),
  saveBusProgramSettings: (s, c, input, version) => put(s, `${b(c)}/settings`, input, String(version)),
  setEtaSharing: (s, c, bus, input) => post(s, `${b(c)}/buses/${e(bus)}/eta-sharing`, input),
  sendEtaSample: (s, c, bus, sample) => post(s, `${b(c)}/buses/${e(bus)}/eta-sharing/samples`, sample),

  busChannel: (s, c, bus) => get(s, `${b(c)}/buses/${e(bus)}/channel/posts`),
  postChannel: (s, c, bus, input, key) => send(s, "POST", `${b(c)}/buses/${e(bus)}/channel/posts`, input, undefined, key),
  deleteChannelPost: (s, c, bus, id) => del(s, `${b(c)}/buses/${e(bus)}/channel/posts/${e(id)}`),

  coordinatorDashboard: (s, c, q) => get(s, `${b(c)}/coordinator/dashboard${qs(q)}`),

  terms: (s, c) => get(s, `${b(c)}/terms`),
  createTerm: (s, c, input) => post(s, `${b(c)}/terms`, input),
  term: (s, c, id) => get(s, `${b(c)}/terms/${e(id)}`),
  updateTerm: (s, c, id, input, ifMatch) => patch(s, `${b(c)}/terms/${e(id)}`, input, etag(ifMatch)),
  termPlanning: (s, c, id) => get(s, `${b(c)}/terms/${e(id)}/planning`),
  publishTerm: (s, c, id, ifMatch, key) => send(s, "POST", `${b(c)}/terms/${e(id)}/publish`, {}, ifMatch, key),
  closeTerm: (s, c, id, ifMatch) => send(s, "POST", `${b(c)}/terms/${e(id)}/close`, {}, ifMatch),

  rules: (s, c, id) => get(s, `${b(c)}/terms/${e(id)}/rules`),
  previewRules: (s, c, id, rules) => post(s, `${b(c)}/terms/${e(id)}/rules/preview`, rules),
  saveRules: (s, c, id, rules, ifMatch) => put(s, `${b(c)}/terms/${e(id)}/rules`, rules, etag(ifMatch)),
  exemptions: (s, c, q) => get(s, `${b(c)}/exemptions${qs(q)}`),
  grantExemption: (s, c, input) => post(s, `${b(c)}/exemptions`, input),
  updateExemption: (s, c, id, input, ifMatch) => patch(s, `${b(c)}/exemptions/${e(id)}`, input, etag(ifMatch)),
  revokeExemption: (s, c, id, reason) => post(s, `${b(c)}/exemptions/${e(id)}/revoke`, { reason }),
  reasonCodes: (s, c) => get(s, `${b(c)}/reason-codes`),
  saveReasonCode: (s, c, input, id, ifMatch) => (id ? patch(s, `${b(c)}/reason-codes/${e(id)}`, input, ifMatch ? etag(ifMatch) : undefined) : post(s, `${b(c)}/reason-codes`, input)),
  busAudit: (s, c, subject) => get(s, `${b(c)}/audit${qs({ subject: subject === "all" ? undefined : subject })}`),

  routes: (s, c) => get(s, `${b(c)}/routes`),
  saveRoute: (s, c, input, id, ifMatch) => (id ? patch(s, `${b(c)}/routes/${e(id)}`, input, ifMatch ? etag(ifMatch) : undefined) : post(s, `${b(c)}/routes`, input)),
  deleteRoute: (s, c, id) => del(s, `${b(c)}/routes/${e(id)}`),
  saveStop: (s, c, routeId, input, stopId) => (stopId ? patch(s, `${b(c)}/stops/${e(stopId)}`, input) : post(s, `${b(c)}/routes/${e(routeId)}/stops`, input)),
  deleteStop: (s, c, id) => del(s, `${b(c)}/stops/${e(id)}`),
  reorderStops: (s, c, routeId, stopIds, ifMatch) => put(s, `${b(c)}/routes/${e(routeId)}/stops/order`, { stopIds }, etag(ifMatch)),
  saveSupervision: (s, c, rules) => put(s, `${b(c)}/supervision-rules`, { rules }),
  vehicles: (s, c) => get(s, `${b(c)}/vehicles`),
  saveVehicle: (s, c, input, id, ifMatch) => (id ? patch(s, `${b(c)}/vehicles/${e(id)}`, input, ifMatch ? etag(ifMatch) : undefined) : post(s, `${b(c)}/vehicles`, input)),
  termBuses: (s, c, termId) => get(s, `${b(c)}/terms/${e(termId)}/buses`),
  saveTermBus: (s, c, termId, input, id, ifMatch) => (id ? patch(s, `${b(c)}/buses/${e(id)}`, input, ifMatch ? etag(ifMatch) : undefined) : post(s, `${b(c)}/terms/${e(termId)}/buses`, input)),
  proposal: (s, c, termId) => get(s, `${b(c)}/terms/${e(termId)}/assignments/proposal`),
  generateProposal: (s, c, termId) => post(s, `${b(c)}/terms/${e(termId)}/assignments/proposal`, {}),
  moveInProposal: (s, c, termId, moves, ifMatch) => patch(s, `${b(c)}/terms/${e(termId)}/assignments/proposal`, { moves }, etag(ifMatch)),
  confirmProposal: (s, c, termId, ifMatch, key) => send(s, "POST", `${b(c)}/terms/${e(termId)}/assignments/proposal/confirm`, {}, ifMatch, key),

  releaseSettings: (s, c, termId) => get(s, `${b(c)}/terms/${e(termId)}/release-settings`),
  saveReleaseSettings: (s, c, termId, input, ifMatch) => put(s, `${b(c)}/terms/${e(termId)}/release-settings`, input, etag(ifMatch)),
  previewRelease: (s, c, termId, input) => post(s, `${b(c)}/terms/${e(termId)}/release-settings/preview`, input),
  closeReleaseWindow: (s, c, termId, windowId) => post(s, `${b(c)}/terms/${e(termId)}/release-windows/${e(windowId)}/close`),

  shiftTemplates: (s, c, termId) => get(s, `${b(c)}/terms/${e(termId)}/shift-templates`),
  saveShiftTemplate: (s, c, termId, input, id) =>
    id ? patch(s, `${b(c)}/terms/${e(termId)}/shift-templates/${e(id)}`, input) : post(s, `${b(c)}/terms/${e(termId)}/shift-templates`, input),
  deleteShiftTemplate: (s, c, termId, id) => del(s, `${b(c)}/terms/${e(termId)}/shift-templates/${e(id)}`),
  blackouts: async (s, c, termId) => {
    const [list, holidays] = await Promise.all([
      get<{ items: import("./types").Blackout[] }>(s, `${b(c)}/terms/${e(termId)}/blackouts`),
      get<{ items: { date: string; name: string }[] }>(s, `${b(c)}/terms/${e(termId)}/holidays`),
    ]);
    return { items: list.items, holidays: holidays.items };
  },
  addBlackout: (s, c, termId, input) => post(s, `${b(c)}/terms/${e(termId)}/blackouts`, input),
  removeBlackout: (s, c, termId, id) => del(s, `${b(c)}/terms/${e(termId)}/blackouts/${e(id)}`),
  previewRoster: (s, c, termId, input) => post(s, `${b(c)}/terms/${e(termId)}/rosters/preview`, input),
  generateRoster: (s, c, termId, previewId, key) => send(s, "POST", `${b(c)}/terms/${e(termId)}/rosters`, { previewId }, undefined, key),
  rosterVersions: (s, c, termId) => get(s, `${b(c)}/terms/${e(termId)}/rosters`),
  rosterShifts: (s, c, q) => get(s, `${b(c)}/shifts${qs(q)}`),
  rosterSuggestions: (s, c, termId) => get(s, `/camps/${c}/ai/agents/bus_duty/suggestions${qs({ termId })}`),
  decideSuggestion: (s, c, termId, id, decision) => post(s, `/camps/${c}/ai/agents/bus_duty/suggestions/${e(id)}/${decision}`, { termId }),

  approvals: (s, c, q) => get(s, `${b(c)}/approvals${qs(q)}`),
  approval: (s, c, id) => get(s, `${b(c)}/approvals/${e(id)}`),
  decideApproval: (s, c, id, input, ifMatch, key) => send(s, "POST", `${b(c)}/approvals/${e(id)}/decision`, input, ifMatch, key),

  noticeOptions: (s, c) => get(s, `${b(c)}/notices/options`),
  audiencePreview: (s, c, audience) => post(s, `${b(c)}/notices/audience-preview`, { audience }),
  busNotices: (s, c, page) => get(s, `${b(c)}/notices${qs({ page })}`),
  sendNotice: (s, c, input, key) => send(s, "POST", `${b(c)}/notices`, input, undefined, key),
  statusTemplates: (s, c) => get(s, `${b(c)}/status-templates`),
  saveStatusTemplate: (s, c, input, id) => (id ? patch(s, `${b(c)}/status-templates/${e(id)}`, { message: input.message }) : post(s, `${b(c)}/status-templates`, input)),
  deleteStatusTemplate: (s, c, id) => del(s, `${b(c)}/status-templates/${e(id)}`),
};
