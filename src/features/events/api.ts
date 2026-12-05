import "server-only";
import { api, ApiError } from "@/lib/api";
import type { EventListQuery, RegistrationsQuery } from "@/lib/api/domains/events/types";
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

/** EVT-01: one list (or calendar range) for a scope. */
export async function getEvents(campId: string, query: EventListQuery) {
  const session = await getSession();
  return result(() => api.events(session, campId, query));
}

/** EVT-02 / EVT-04: "Hosted by" options and facilities (facilities are empty when the plan lacks them). */
export async function getBuilderOptions(campId: string, hasFacilities: boolean) {
  const session = await getSession();
  return result(async () => {
    const [hosts, facilities] = await Promise.all([
      api.eventHostOptions(session, campId),
      hasFacilities ? api.eventFacilities(session, campId) : Promise.resolve([]),
    ]);
    return { hosts, facilities };
  });
}

/** EVT-03 / EVT-04 / EVT-06 / EVT-07: the event. */
export async function getEvent(campId: string, eventId: string) {
  const session = await getSession();
  return result(() => api.event(session, campId, eventId));
}

/** EVT-03: the event, the household's registration and the household's children (names for the dialog only). */
export async function getEventDetail(campId: string, eventId: string) {
  const session = await getSession();
  return result(async () => {
    const event = await api.event(session, campId, eventId);
    const mine = event.registrationRequired ? await api.myEventRegistration(session, campId, eventId) : null;
    let children: { id: string; firstName: string; age?: number }[] = [];
    if (mine?.householdId && mine.eligibleAttendees.childIds.length) {
      try {
        children = (await api.directoryHouseholdChildren(session, campId, mine.householdId)).items;
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
      }
    }
    return { event, mine, children };
  });
}

/** EVT-05. */
export async function getApproval(campId: string, eventId: string, historyCursor?: string) {
  const session = await getSession();
  return result(async () => {
    const [event, approval] = await Promise.all([
      api.event(session, campId, eventId),
      api.eventApproval(session, campId, eventId, historyCursor),
    ]);
    return { event, approval };
  });
}

/** EVT-06 / EVT-07. */
export async function getRegistrations(campId: string, eventId: string, query: RegistrationsQuery) {
  const session = await getSession();
  return result(async () => {
    const [event, page] = await Promise.all([api.event(session, campId, eventId), api.eventRegistrations(session, campId, eventId, query)]);
    return { event, page };
  });
}

/** EVT-08. */
export async function getTicket(campId: string, registrationId: string) {
  const session = await getSession();
  return result(() => api.eventTicket(session, campId, registrationId));
}

/** Server clock reads for render-time decisions ("has the event ended?"). */
export function isPast(iso: string) {
  return new Date(iso).getTime() < Date.now();
}
