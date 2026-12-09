import "server-only";
import { del, get, patch, post, put, request } from "../../http/core";
import type { GroupsApi } from "./contract";

function qs(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) sp.set(key, value);
  const s = sp.toString();
  return s ? `?${s}` : "";
}

const e = encodeURIComponent;
const etag = (v: string) => `W/"${v}"`;
const g = (campId: string, id: string) => `/camps/${campId}/groups/${e(id)}`;
const withKey = <T>(s: Parameters<typeof get>[0], method: "POST" | "PATCH", path: string, body: unknown, key?: string) =>
  request<T>(s, method, path, body, undefined, key).then((r) => r.data);

export const groupsHttp: GroupsApi = {
  groups: (s, campId, q) => get(s, `/camps/${campId}/groups${qs({ ...q })}`),
  groupCategories: (s, campId) => get(s, `/camps/${campId}/groups/categories`),
  createGroup: (s, campId, input, key) => withKey(s, "POST", `/camps/${campId}/groups`, input, key),
  group: (s, campId, id) => get(s, g(campId, id)),
  updateGroup: (s, campId, id, input, ifMatch) => patch(s, g(campId, id), input, etag(ifMatch)),
  groupPreview: (s, campId, id) => get(s, `${g(campId, id)}/preview`),
  joinGroup: (s, campId, id, message) => post(s, `${g(campId, id)}/join`, { message }),
  cancelJoinRequest: (s, campId, id) => del(s, `${g(campId, id)}/join-requests/mine`),
  leaveGroup: (s, campId, id) => post(s, `${g(campId, id)}/leave`),

  groupMessages: (s, campId, id, q) => get(s, `${g(campId, id)}/messages${qs(q)}`),
  sendGroupMessage: (s, campId, id, input, key) => withKey(s, "POST", `${g(campId, id)}/messages`, input, key),
  editGroupMessage: (s, campId, id, mid, body, ifMatch) => patch(s, `${g(campId, id)}/messages/${e(mid)}`, { body }, etag(ifMatch)),
  deleteGroupMessage: (s, campId, id, mid) => del(s, `${g(campId, id)}/messages/${e(mid)}`),
  toggleGroupReaction: (s, campId, id, mid, emoji, on) =>
    on ? post(s, `${g(campId, id)}/messages/${e(mid)}/reactions`, { emoji }) : del(s, `${g(campId, id)}/messages/${e(mid)}/reactions/${e(emoji)}`),
  searchGroup: (s, campId, id, q) => get(s, `${g(campId, id)}/messages/search${qs({ q })}`),
  markGroupRead: (s, campId, id) => post(s, `${g(campId, id)}/read`),
  setPin: (s, campId, id, mid, pinned) => (pinned ? post(s, `${g(campId, id)}/pins`, { messageId: mid }) : del(s, `${g(campId, id)}/pins/${e(mid)}`)),
  groupMembers: (s, campId, id, q) => get(s, `${g(campId, id)}/members${qs({ ...q })}`),
  setGroupNotifications: (s, campId, id, level, mutedUntil) => put(s, `${g(campId, id)}/notification-settings`, { level, mutedUntil }),
  scheduledMessages: (s, campId, id) => get(s, `${g(campId, id)}/scheduled-messages`),
  scheduleMessage: (s, campId, id, input) => post(s, `${g(campId, id)}/scheduled-messages`, input),
  updateScheduledMessage: (s, campId, id, sid, input) => patch(s, `${g(campId, id)}/scheduled-messages/${e(sid)}`, input),
  cancelScheduledMessage: (s, campId, id, sid) => del(s, `${g(campId, id)}/scheduled-messages/${e(sid)}`),
  stickers: (s, campId) => get(s, `/camps/${campId}/stickers`),

  createPoll: (s, campId, id, input) => post(s, `${g(campId, id)}/polls`, input),
  votePoll: (s, campId, id, pid, optionIds) => put(s, `${g(campId, id)}/polls/${e(pid)}/vote`, { optionIds }),
  retractVote: (s, campId, id, pid) => del(s, `${g(campId, id)}/polls/${e(pid)}/vote`),
  closePoll: (s, campId, id, pid) => post(s, `${g(campId, id)}/polls/${e(pid)}/close`),

  groupEvents: (s, campId, id) => get(s, `${g(campId, id)}/events`),
  createGroupEvent: (s, campId, id, input) => post(s, `${g(campId, id)}/events`, input),
  updateGroupEvent: (s, campId, id, eid, input, ifMatch) => patch(s, `${g(campId, id)}/events/${e(eid)}`, input, etag(ifMatch)),
  cancelGroupEvent: (s, campId, id, eid) => del(s, `${g(campId, id)}/events/${e(eid)}`),
  rsvp: (s, campId, id, eid, input) => put(s, `${g(campId, id)}/events/${e(eid)}/rsvp`, input),
  signups: (s, campId, id) => get(s, `${g(campId, id)}/signups`),
  createSignup: (s, campId, id, input) => post(s, `${g(campId, id)}/signups`, input),
  claimSlot: (s, campId, id, sid, slot, claim) =>
    claim
      ? post(s, `${g(campId, id)}/signups/${e(sid)}/slots/${e(slot)}/claims`)
      : del(s, `${g(campId, id)}/signups/${e(sid)}/slots/${e(slot)}/claims/mine`),
  todos: (s, campId, id) => get(s, `${g(campId, id)}/todos`),
  createTodo: (s, campId, id, input) => post(s, `${g(campId, id)}/todos`, input),
  updateTodo: (s, campId, id, tid, input, key) => withKey(s, "PATCH", `${g(campId, id)}/todos/${e(tid)}`, input, key),
  deleteTodo: (s, campId, id, tid) => del(s, `${g(campId, id)}/todos/${e(tid)}`),
  lists: (s, campId, id) => get(s, `${g(campId, id)}/lists`),
  createList: (s, campId, id, input) => post(s, `${g(campId, id)}/lists`, input),
  deleteList: (s, campId, id, lid) => del(s, `${g(campId, id)}/lists/${e(lid)}`),
  addListItem: (s, campId, id, lid, input) => post(s, `${g(campId, id)}/lists/${e(lid)}/items`, input),
  tickListItem: (s, campId, id, lid, iid, checked, key) => withKey(s, "PATCH", `${g(campId, id)}/lists/${e(lid)}/items/${e(iid)}`, { checked }, key),
  removeListItem: (s, campId, id, lid, iid) => del(s, `${g(campId, id)}/lists/${e(lid)}/items/${e(iid)}`),

  groupMedia: (s, campId, id, kind) => get(s, `${g(campId, id)}/media${qs({ kind })}`),
  removeGroupMedia: (s, campId, id, mid) => del(s, `${g(campId, id)}/media/${e(mid)}`),

  setMemberRole: (s, campId, id, uid, role) => patch(s, `${g(campId, id)}/members/${e(uid)}`, { role }),
  removeGroupMember: (s, campId, id, uid, ban) => request<void>(s, "DELETE", `${g(campId, id)}/members/${e(uid)}`, { ban }).then(() => undefined),
  joinRequests: (s, campId, id) => get(s, `${g(campId, id)}/join-requests`),
  decideJoinRequest: (s, campId, id, rid, decision) => post(s, `${g(campId, id)}/join-requests/${e(rid)}/decision`, { decision }),
  inviteLink: (s, campId, id) => get(s, `${g(campId, id)}/invite-link`),
  updateInviteLink: (s, campId, id, input) => patch(s, `${g(campId, id)}/invite-link`, input),
  resetInviteLink: (s, campId, id) => post(s, `${g(campId, id)}/invite-link/reset`),
  inviteToGroup: (s, campId, id, userIds) => post(s, `${g(campId, id)}/invites`, { userIds }),
  cancelInvite: (s, campId, id, iid) => del(s, `${g(campId, id)}/invites/${e(iid)}`),
  groupReports: (s, campId, id) => get(s, `${g(campId, id)}/reports`),
  actOnReport: (s, campId, id, rid, action, note) => post(s, `${g(campId, id)}/reports/${e(rid)}/actions`, { action, note }),
  reportGroupContent: (s, campId, id, input) =>
    post(s, `/camps/${campId}/reports`, {
      targetType: input.messageId ? "group_message" : "group",
      targetId: input.messageId ?? id,
      category: input.category,
      details: input.details,
      includeContext: input.includeContext,
    }),
  setGroupAi: (s, campId, id, enabled) => put(s, `${g(campId, id)}/ai`, { enabled }),
  setAiConsent: (s, campId, id, consent) => put(s, `${g(campId, id)}/ai/consent`, { consent }),
  aiSummary: (s, campId, id) => post(s, `${g(campId, id)}/ai/summary`),
  aiSuggestion: (s, campId, id, kind) => post(s, `${g(campId, id)}/ai/suggestions`, { kind }),
  archiveGroup: (s, campId, id, archived) => post(s, `${g(campId, id)}/${archived ? "archive" : "unarchive"}`),
  deleteGroup: (s, campId, id) => del(s, g(campId, id)),

  invitePreview: (s, campId, code) => get(s, `/camps/${campId}/groups/invites/${e(code)}`),
  acceptInvite: (s, campId, code, key) => withKey(s, "POST", `/camps/${campId}/groups/invites/${e(code)}/accept`, {}, key),
  declineInvite: (s, campId, code) => del(s, `/camps/${campId}/groups/invites/${e(code)}`),
};
