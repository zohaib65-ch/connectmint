"use server";

// Thin Server Actions over the events service layer. Never optimistic: each returns the server's answer.

import { revalidatePath } from "next/cache";
import { api, ApiError } from "@/lib/api";
import type { EventInput, LifecycleAction, RegistrationsQuery, StageKey } from "@/lib/api/domains/events/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

async function call<T>(fn: (s: Awaited<ReturnType<typeof getSession>>) => Promise<T>, revalidate = true): Promise<ActionResult<T>> {
  try {
    const data = await fn(await getSession());
    if (revalidate) revalidatePath("/c/[camp]", "layout");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const ok = (v: unknown, max = 80) => typeof v === "string" && v.length > 0 && v.length <= max;
const bad = (): ActionResult<never> => ({
  ok: false,
  problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", detail: "Something in the form isn't valid." },
});

export async function createEventAction(campId: string, input: EventInput) {
  if (!ok(campId)) return bad();
  return call((s) => api.createEvent(s, campId, input));
}

export async function updateEventAction(campId: string, eventId: string, input: Partial<EventInput>, version: number) {
  if (!ok(campId) || !ok(eventId)) return bad();
  return call((s) => api.updateEvent(s, campId, eventId, input, version));
}

export async function deleteEventAction(campId: string, eventId: string, version: number) {
  return call((s) => api.deleteEvent(s, campId, eventId, version));
}

export async function venueCheckAction(campId: string, input: { facilityId: string; startsAt: string; endsAt: string; excludeEventId?: string }) {
  if (!ok(campId) || !ok(input.facilityId)) return bad();
  return call((s) => api.eventVenueCheck(s, campId, input), false);
}

export async function submitEventAction(campId: string, eventId: string, version: number) {
  return call((s) => api.submitEvent(s, campId, eventId, version));
}

export async function publishEventAction(campId: string, eventId: string, mode: "approved" | "direct", version: number) {
  if (mode !== "approved" && mode !== "direct") return bad();
  return call((s) => api.publishEvent(s, campId, eventId, mode, version));
}

export async function decideStageAction(
  campId: string,
  eventId: string,
  stage: StageKey,
  input: { decision: "approve" | "return"; comment?: string },
  version: number,
) {
  if (!["committee", "finance", "facility"].includes(stage)) return bad();
  return call((s) => api.decideEventStage(s, campId, eventId, stage, input, version));
}

export async function lifecycleAction(campId: string, eventId: string, action: LifecycleAction, version: number) {
  if (!["complete", "closeout/start", "closeout/finish", "archive", "withdraw"].includes(action)) return bad();
  return call((s) => api.eventLifecycle(s, campId, eventId, action, version));
}

export async function cancelEventAction(campId: string, eventId: string, reason: string, version: number) {
  return call((s) => api.cancelEvent(s, campId, eventId, reason, version));
}

export async function registerAction(
  campId: string,
  eventId: string,
  input: { attendeePersonIds: string[]; joinWaitlist: boolean; consent?: { accepted: true; consentVersion: number } },
  key: string,
) {
  if (!ok(key)) return bad();
  return call((s) => api.registerForEvent(s, campId, eventId, input, key));
}

export async function updateRegistrationAction(campId: string, eventId: string, registrationId: string, attendeePersonIds: string[], version: number) {
  return call((s) => api.updateEventRegistration(s, campId, eventId, registrationId, attendeePersonIds, version));
}

export async function cancelRegistrationAction(campId: string, eventId: string, registrationId: string, reason?: string) {
  return call((s) => api.cancelEventRegistration(s, campId, eventId, registrationId, reason));
}

export async function searchRegistrationsAction(campId: string, eventId: string, query: RegistrationsQuery) {
  return call((s) => api.eventRegistrations(s, campId, eventId, query), false);
}

export async function participantsAction(campId: string, eventId: string, registrationId: string) {
  return call((s) => api.eventParticipants(s, campId, eventId, registrationId), false);
}

export async function checkInAction(
  campId: string,
  eventId: string,
  input: { ticketToken: string } | { registrationId: string; attendeeIds: string[] },
) {
  if ("ticketToken" in input && (input.ticketToken.length < 6 || input.ticketToken.length > 64)) return bad();
  return call((s) => api.eventCheckIn(s, campId, eventId, input));
}

export async function undoCheckInAction(campId: string, eventId: string, checkInId: string) {
  return call((s) => api.undoEventCheckIn(s, campId, eventId, checkInId));
}

export async function volunteerSignUpAction(campId: string, eventId: string, roleId: string) {
  return call((s) => api.eventVolunteerSignUp(s, campId, eventId, roleId));
}

export async function volunteerWithdrawAction(campId: string, eventId: string, roleId: string) {
  return call((s) => api.eventVolunteerWithdraw(s, campId, eventId, roleId));
}
