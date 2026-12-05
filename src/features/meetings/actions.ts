"use server";

// Thin Server Actions over the meetings service layer. Each returns the server's answer; the UI decides what to show.

import { api, ApiError } from "@/lib/api";
import type { AgendaInput, MeetingInput, MeetingPatch, OpportunityInput } from "@/lib/api/domains/meetings/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

type S = Awaited<ReturnType<typeof getSession>>;

async function call<T>(fn: (s: S) => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const id = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 80;
const bad = (): ActionResult<never> => ({
  ok: false,
  problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", detail: "Something in the form isn't valid." },
});

export async function scheduleMeetingAction(campId: string, committeeId: string, input: MeetingInput) {
  if (!id(campId) || !id(committeeId)) return bad();
  return call((s) => api.scheduleCommitteeMeeting(s, campId, committeeId, input));
}

export async function rescheduleMeetingAction(campId: string, committeeId: string, meetingId: string, input: MeetingPatch, version: number) {
  if (!id(meetingId)) return bad();
  return call((s) => api.rescheduleCommitteeMeeting(s, campId, committeeId, meetingId, input, version));
}

export async function cancelMeetingAction(campId: string, committeeId: string, meetingId: string, reason: string) {
  if (!id(meetingId)) return bad();
  return call((s) => api.cancelCommitteeMeeting(s, campId, committeeId, meetingId, reason));
}

export async function saveAgendaAction(campId: string, committeeId: string, meetingId: string, items: AgendaInput[], version: number) {
  return call((s) => api.saveMeetingAgenda(s, campId, committeeId, meetingId, items, version));
}

export async function saveAttendanceAction(
  campId: string,
  committeeId: string,
  meetingId: string,
  entries: { membershipId: string; status: "present" | "apologies" | "absent" }[],
  version: number,
) {
  return call((s) => api.saveMeetingAttendance(s, campId, committeeId, meetingId, entries, version));
}

export async function saveMinutesAction(campId: string, committeeId: string, meetingId: string, body: string, version: number) {
  if (typeof body !== "string") return bad();
  return call((s) => api.saveMeetingMinutes(s, campId, committeeId, meetingId, body, version));
}

export async function approveMinutesAction(campId: string, committeeId: string, meetingId: string, version: number, key: string) {
  if (!id(key)) return bad();
  return call((s) => api.approveMeetingMinutes(s, campId, committeeId, meetingId, version, key));
}

export async function addAddendumAction(campId: string, committeeId: string, meetingId: string, body: string) {
  return call((s) => api.addMinutesAddendum(s, campId, committeeId, meetingId, body));
}

export async function addActionItemAction(
  campId: string,
  committeeId: string,
  meetingId: string,
  input: { title: string; assigneeId: string; dueDate?: string },
) {
  return call((s) => api.addMeetingActionItem(s, campId, committeeId, meetingId, input));
}

export async function completeActionItemAction(campId: string, committeeId: string, itemId: string, done: boolean, key: string) {
  if (!id(itemId) || !id(key)) return bad();
  return call((s) => api.completeActionItem(s, campId, committeeId, itemId, done, key));
}

export async function createOpportunityAction(campId: string, committeeId: string, input: OpportunityInput) {
  return call((s) => api.createVolunteerOpportunity(s, campId, committeeId, input));
}

export async function updateOpportunityAction(campId: string, committeeId: string, oppId: string, input: Partial<OpportunityInput>, version: number) {
  return call((s) => api.updateVolunteerOpportunity(s, campId, committeeId, oppId, input, version));
}

export async function cancelOpportunityAction(campId: string, committeeId: string, oppId: string, reason: string) {
  return call((s) => api.cancelVolunteerOpportunity(s, campId, committeeId, oppId, reason));
}

export async function signUpAction(campId: string, committeeId: string, oppId: string, personId: string | undefined, key: string) {
  if (!id(key)) return bad();
  return call((s) => api.signUpVolunteer(s, campId, committeeId, oppId, personId, key));
}

export async function withdrawAction(campId: string, committeeId: string, oppId: string) {
  return call((s) => api.withdrawVolunteer(s, campId, committeeId, oppId));
}

export async function recordHoursAction(
  campId: string,
  committeeId: string,
  oppId: string,
  entries: { personId: string; attended: boolean; hoursQuarter: number }[],
  version: number,
) {
  return call((s) => api.recordVolunteerHours(s, campId, committeeId, oppId, entries, version));
}

export async function memberCandidatesAction(campId: string, q: string) {
  return call((s) => api.committeeMemberCandidates(s, campId, q));
}

export async function exportReportAction(campId: string, committeeId: string, fiscalYear: string) {
  return call((s) => api.exportCommitteeReport(s, campId, committeeId, fiscalYear));
}

export async function uploadDocumentAction(
  campId: string,
  committeeId: string,
  input: { folderId: string; uploadId: string; name: string; contentType: string; size: number },
) {
  return call((s) => api.uploadCommitteeDocument(s, campId, committeeId, input));
}

export async function createFolderAction(campId: string, committeeId: string, input: { parentId: string; name: string }) {
  return call((s) => api.createCommitteeFolder(s, campId, committeeId, input));
}

export async function deleteDocumentAction(campId: string, committeeId: string, documentId: string) {
  return call((s) => api.deleteCommitteeDocument(s, campId, committeeId, documentId));
}
