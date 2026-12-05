import "server-only";
import { del, get, patch, post, request } from "../../http/core";
import type { EventsApi } from "./contract";
import type { EventPage, Facility, HostOption } from "./types";

type S = Parameters<typeof get>[0];
const etag = (version: number) => `"${version}"`;
const base = (campId: string) => `/camps/${campId}/events`;
const evt = (campId: string, id: string) => `${base(campId)}/${encodeURIComponent(id)}`;
const postIfMatch = <T>(s: S, path: string, body: unknown, version: number) => request<T>(s, "POST", path, body, etag(version)).then((r) => r.data);

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const eventsHttp: EventsApi = {
  events: async (s, campId, query) => {
    const [page, committees] = await Promise.all([
      get<Omit<EventPage, "committees">>(s, `${base(campId)}${qs(query)}`),
      get<{ items: { id: string; name: string }[] }>(s, `/camps/${campId}/committees`),
    ]);
    return { ...page, committees: committees.items.map((c) => ({ id: c.id, name: c.name })) };
  },
  eventHostOptions: async (s, campId) => (await get<{ items: HostOption[] }>(s, `${base(campId)}/host-options`)).items,
  eventFacilities: async (s, campId) => (await get<{ items: Facility[] }>(s, `/camps/${campId}/facilities`)).items,
  createEvent: (s, campId, input) => post(s, base(campId), input),
  event: (s, campId, id) => get(s, evt(campId, id)),
  updateEvent: (s, campId, id, input, version) => patch(s, evt(campId, id), input, etag(version)),
  deleteEvent: (s, campId, id, version) => request<void>(s, "DELETE", evt(campId, id), undefined, etag(version)).then(() => undefined),
  eventVenueCheck: (s, campId, input) => post(s, `${base(campId)}/venue-check`, input),
  submitEvent: (s, campId, id, version) => postIfMatch(s, `${evt(campId, id)}/submit`, {}, version),
  publishEvent: (s, campId, id, mode, version) => postIfMatch(s, `${evt(campId, id)}/publish`, { mode }, version),
  decideEventStage: (s, campId, id, stage, input, version) =>
    postIfMatch(s, `${evt(campId, id)}/reviews/${stage}/decision`, input, version),
  eventApproval: (s, campId, id, historyCursor) => get(s, `${evt(campId, id)}/approval${qs({ historyCursor })}`),
  eventLifecycle: (s, campId, id, action, version) => postIfMatch(s, `${evt(campId, id)}/${action}`, {}, version),
  cancelEvent: (s, campId, id, reason, version) => postIfMatch(s, `${evt(campId, id)}/cancel`, { reason }, version),
  myEventRegistration: (s, campId, id) => get(s, `${evt(campId, id)}/registrations/me`),
  // The shared request helper sets a fresh Idempotency-Key per call; the key from the client is used by the mock only.
  registerForEvent: (s, campId, id, input) => post(s, `${evt(campId, id)}/registrations`, input),
  updateEventRegistration: (s, campId, id, regId, attendeePersonIds, version) =>
    patch(s, `${evt(campId, id)}/registrations/${encodeURIComponent(regId)}`, { attendeePersonIds }, etag(version)),
  cancelEventRegistration: (s, campId, id, regId, reason) =>
    post(s, `${evt(campId, id)}/registrations/${encodeURIComponent(regId)}/cancel`, reason ? { reason } : {}),
  eventRegistrations: (s, campId, id, query) => get(s, `${evt(campId, id)}/registrations${qs(query)}`),
  eventParticipants: (s, campId, id, regId) => get(s, `${evt(campId, id)}/registrations/${encodeURIComponent(regId)}/participants`),
  eventCheckIn: (s, campId, id, input) => post(s, `${evt(campId, id)}/check-ins`, input),
  undoEventCheckIn: (s, campId, id, checkInId) => del(s, `${evt(campId, id)}/check-ins/${encodeURIComponent(checkInId)}`),
  eventVolunteerSignUp: (s, campId, id, roleId) => post(s, `${evt(campId, id)}/volunteer-roles/${encodeURIComponent(roleId)}/signups`, {}),
  eventVolunteerWithdraw: (s, campId, id, roleId) => del(s, `${evt(campId, id)}/volunteer-roles/${encodeURIComponent(roleId)}/signups/me`),
  eventTicket: (s, campId, regId) => get(s, `/camps/${campId}/tickets/${encodeURIComponent(regId)}`),
};
