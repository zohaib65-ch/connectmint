import "server-only";
import { del, get, patch, post, put, request } from "../../http/core";
import type { CommitteesApi } from "./contract";

const enc = encodeURIComponent;
const base = (campId: string) => `/camps/${enc(campId)}/committees`;
const c = (campId: string, committeeId: string) => `${base(campId)}/${enc(committeeId)}`;
const pj = (campId: string, committeeId: string, projectId: string) => `${c(campId, committeeId)}/projects/${enc(projectId)}`;

function qs(params: Record<string, string | number | boolean | string[] | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === "" || v === false) continue;
    if (Array.isArray(v)) {
      if (v.length) sp.set(k, v.join(","));
    } else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const committeesHttp: CommitteesApi = {
  committees: (s, campId, q) =>
    get(
      s,
      `${base(campId)}${qs({
        q: q.q,
        type: q.type,
        visibility: q.visibility,
        status: q.status,
        membership: q.membership,
        parentless: q.parentless,
        cursor: q.cursor,
        limit: q.limit,
      })}`,
    ),
  committeeFormOptions: (s, campId, committeeId) => get(s, `${base(campId)}/form-options${qs({ committeeId })}`),
  committeeCandidates: (s, campId, q) =>
    get<{ items: never[] }>(s, `${base(campId)}/member-candidates${qs({ q: q.q, committeeId: q.committeeId, limit: q.limit })}`).then((r) => r.items),
  createCommittee: (s, campId, input) => post(s, base(campId), input),
  committee: (s, campId, id) => get(s, c(campId, id)),
  updateCommittee: (s, campId, id, input, version) => patch(s, c(campId, id), input, String(version)),
  committeeDashboard: (s, campId, id) => get(s, `${c(campId, id)}/dashboard`),
  committeeActivity: (s, campId, id, cursor) => get(s, `${c(campId, id)}/activity${qs({ cursor })}`),
  joinCommittee: (s, campId, id) => post(s, `${c(campId, id)}/join`),
  leaveCommittee: (s, campId, id) => post(s, `${c(campId, id)}/leave`),
  requestCommitteeMembership: (s, campId, id, message) => post(s, `${c(campId, id)}/membership-requests`, { message }),
  cancelCommitteeRequest: (s, campId, id) => del(s, `${c(campId, id)}/membership-requests/mine`),
  committeeMembershipRequests: (s, campId, id, status) => get(s, `${c(campId, id)}/membership-requests${qs({ status })}`),
  decideCommitteeRequest: (s, campId, id, requestId, input) => post(s, `${c(campId, id)}/membership-requests/${enc(requestId)}/decision`, input),
  inviteCommitteeMembers: (s, campId, id, input) => post(s, `${c(campId, id)}/invitations`, input),
  cancelCommitteeInvitation: (s, campId, id, invitationId) => del(s, `${c(campId, id)}/invitations/${enc(invitationId)}`),
  respondCommitteeInvitation: (s, campId, id, invitationId, accept) => post(s, `${c(campId, id)}/invitations/${enc(invitationId)}/response`, { accept }),
  committeeMembers: (s, campId, id, q) => get(s, `${c(campId, id)}/members${qs({ q: q.q, role: q.role })}`),
  assignCommitteeRole: (s, campId, id, membershipId, input, version) => patch(s, `${c(campId, id)}/members/${enc(membershipId)}`, input, String(version)),
  removeCommitteeMember: (s, campId, id, membershipId, reason) =>
    request<void>(s, "DELETE", `${c(campId, id)}/members/${enc(membershipId)}`, { reason }).then((r) => r.data),
  committeeAudit: (s, campId, id, category) => get(s, `${c(campId, id)}/audit${qs({ category })}`),
  committeeProjects: (s, campId, id, q) =>
    get(s, `${c(campId, id)}/projects${qs({ q: q.q, priority: q.priority, ownerId: q.ownerId, deadline: q.deadline, archived: q.archived })}`),
  createCommitteeProject: (s, campId, id, input) => post(s, `${c(campId, id)}/projects`, input),
  committeeProject: (s, campId, id, projectId) => get(s, pj(campId, id, projectId)),
  updateCommitteeProject: (s, campId, id, projectId, input, version) => patch(s, pj(campId, id, projectId), input, String(version)),
  transitionCommitteeProject: (s, campId, id, projectId, action, version) =>
    request<never>(s, "POST", `${pj(campId, id, projectId)}/${action}`, {}, String(version)).then((r) => r.data),
  committeeProjectActivity: (s, campId, id, projectId) => get(s, `${pj(campId, id, projectId)}/activity`),
  createCommitteeTask: (s, campId, id, projectId, input) => post(s, `${pj(campId, id, projectId)}/tasks`, input),
  updateCommitteeTask: (s, campId, id, projectId, taskId, input, version) =>
    patch(s, `${pj(campId, id, projectId)}/tasks/${enc(taskId)}`, input, String(version)),
  deleteCommitteeTask: (s, campId, id, projectId, taskId) => del(s, `${pj(campId, id, projectId)}/tasks/${enc(taskId)}`),
  setCommitteeTaskDone: (s, campId, id, projectId, taskId, input) => put(s, `${pj(campId, id, projectId)}/tasks/${enc(taskId)}/completion`, input),
};
