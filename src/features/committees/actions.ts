"use server";

// Thin Server Actions over the committees service layer. Each returns the server's answer; clients refresh after.

import { api, ApiError } from "@/lib/api";
import type { CommitteeInput, CommitteePatch, CommitteeRole, ProjectInput, ProjectPatch, TaskInput } from "@/lib/api/domains/committees/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

async function call<T>(fn: (s: Awaited<ReturnType<typeof getSession>>) => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const id = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 80;
function bad(): ActionResult<never> {
  return { ok: false, problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", detail: "Something in the form isn't valid." } };
}

export async function createCommitteeAction(campId: string, input: CommitteeInput) {
  if (!id(campId)) return bad();
  return call((s) => api.createCommittee(s, campId, input));
}

export async function updateCommitteeAction(campId: string, committeeId: string, input: CommitteePatch, version: number) {
  if (!id(campId) || !id(committeeId)) return bad();
  return call((s) => api.updateCommittee(s, campId, committeeId, input, version));
}

export async function candidatesAction(campId: string, q: string, committeeId?: string) {
  if (!id(campId)) return bad();
  return call((s) => api.committeeCandidates(s, campId, { q: q.slice(0, 80), committeeId, limit: 20 }));
}

export async function joinCommitteeAction(campId: string, committeeId: string) {
  return call((s) => api.joinCommittee(s, campId, committeeId));
}

export async function leaveCommitteeAction(campId: string, committeeId: string) {
  return call((s) => api.leaveCommittee(s, campId, committeeId));
}

export async function requestMembershipAction(campId: string, committeeId: string, message?: string) {
  if (message && message.length > 500) return bad();
  return call((s) => api.requestCommitteeMembership(s, campId, committeeId, message || undefined));
}

export async function cancelRequestAction(campId: string, committeeId: string) {
  return call((s) => api.cancelCommitteeRequest(s, campId, committeeId));
}

export async function respondInvitationAction(campId: string, committeeId: string, invitationId: string, accept: boolean) {
  return call((s) => api.respondCommitteeInvitation(s, campId, committeeId, invitationId, accept));
}

export async function decideRequestAction(campId: string, committeeId: string, requestId: string, decision: "approve" | "decline", reason?: string) {
  if (decision !== "approve" && decision !== "decline") return bad();
  return call((s) => api.decideCommitteeRequest(s, campId, committeeId, requestId, { decision, reason: reason || undefined }));
}

export async function inviteMembersAction(campId: string, committeeId: string, personIds: string[], message?: string) {
  if (!Array.isArray(personIds) || !personIds.every(id)) return bad();
  return call((s) => api.inviteCommitteeMembers(s, campId, committeeId, { personIds, message: message || undefined }));
}

export async function cancelInvitationAction(campId: string, committeeId: string, invitationId: string) {
  return call((s) => api.cancelCommitteeInvitation(s, campId, committeeId, invitationId));
}

export async function assignRoleAction(
  campId: string,
  committeeId: string,
  membershipId: string,
  role: CommitteeRole,
  version: number,
  replaceExisting = false,
) {
  return call((s) => api.assignCommitteeRole(s, campId, committeeId, membershipId, { role, replaceExisting }, version));
}

export async function removeMemberAction(campId: string, committeeId: string, membershipId: string, reason: string) {
  return call((s) => api.removeCommitteeMember(s, campId, committeeId, membershipId, reason));
}

export async function createProjectAction(campId: string, committeeId: string, input: ProjectInput) {
  return call((s) => api.createCommitteeProject(s, campId, committeeId, input));
}

export async function updateProjectAction(campId: string, committeeId: string, projectId: string, input: ProjectPatch, version: number) {
  return call((s) => api.updateCommitteeProject(s, campId, committeeId, projectId, input, version));
}

export async function transitionProjectAction(
  campId: string,
  committeeId: string,
  projectId: string,
  action: "complete" | "archive" | "restore",
  version: number,
) {
  if (!["complete", "archive", "restore"].includes(action)) return bad();
  return call((s) => api.transitionCommitteeProject(s, campId, committeeId, projectId, action, version));
}

export async function createTaskAction(campId: string, committeeId: string, projectId: string, input: TaskInput) {
  return call((s) => api.createCommitteeTask(s, campId, committeeId, projectId, input));
}

export async function updateTaskAction(campId: string, committeeId: string, projectId: string, taskId: string, input: TaskInput, version: number) {
  return call((s) => api.updateCommitteeTask(s, campId, committeeId, projectId, taskId, input, version));
}

export async function deleteTaskAction(campId: string, committeeId: string, projectId: string, taskId: string) {
  return call((s) => api.deleteCommitteeTask(s, campId, committeeId, projectId, taskId));
}

export async function tickTaskAction(campId: string, committeeId: string, projectId: string, taskId: string, done: boolean, clientTimestamp: string) {
  return call((s) => api.setCommitteeTaskDone(s, campId, committeeId, projectId, taskId, { done, clientTimestamp }));
}

export async function activityPageAction(campId: string, committeeId: string, cursor: string) {
  return call((s) => api.committeeActivity(s, campId, committeeId, cursor));
}
