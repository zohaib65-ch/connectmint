import "server-only";
import { del, get, patch, post, put, request } from "../../http/core";
import type { MessagingApi } from "./contract";
import type { ThreadMessage } from "./types";

function qs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") sp.set(key, String(value));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

const e = encodeURIComponent;
const etag = (v: string) => `W/"${v}"`;
const conv = (campId: string, id: string) => `/camps/${campId}/conversations/${e(id)}`;

export const messagingHttp: MessagingApi = {
  inbox: (s, campId, q) => get(s, `/camps/${campId}/inbox${qs({ ...q })}`),
  markConversationRead: (s, campId, id, input) => post(s, `${conv(campId, id)}/read`, input),
  setConversationPreferences: (s, campId, id, input) => put(s, `${conv(campId, id)}/preferences`, input),
  conversation: (s, campId, id) => get(s, conv(campId, id)),
  renameConversation: (s, campId, id, title, ifMatch) => patch(s, conv(campId, id), { title }, etag(ifMatch)),
  conversationMessages: (s, campId, id, q) => get(s, `${conv(campId, id)}/messages${qs({ ...q })}`),
  sendMessage: (s, campId, id, input, key) =>
    request<ThreadMessage>(s, "POST", `${conv(campId, id)}/messages`, input, undefined, key).then((r) => r.data),
  editMessage: (s, campId, id, messageId, body, ifMatch) => patch(s, `${conv(campId, id)}/messages/${e(messageId)}`, { body }, etag(ifMatch)),
  deleteMessage: (s, campId, id, messageId) => del(s, `${conv(campId, id)}/messages/${e(messageId)}`),
  toggleReaction: (s, campId, id, messageId, emoji, on) =>
    on
      ? post(s, `${conv(campId, id)}/messages/${e(messageId)}/reactions`, { emoji })
      : del(s, `${conv(campId, id)}/messages/${e(messageId)}/reactions/${e(emoji)}`),
  searchConversation: (s, campId, id, q) => get(s, `${conv(campId, id)}/search${qs({ q })}`),
  conversationFiles: (s, campId, id) => get(s, `${conv(campId, id)}/attachments`),
  addConversationMembers: (s, campId, id, userIds) => post(s, `${conv(campId, id)}/members`, { userIds }),
  removeConversationMember: (s, campId, id, userId) => del(s, `${conv(campId, id)}/members/${e(userId)}`),
  leaveConversation: (s, campId, id) => post(s, `${conv(campId, id)}/leave`),
  recipients: (s, campId, q) => get(s, `/camps/${campId}/messaging/recipients${qs({ q })}`),
  createConversation: (s, campId, input, key) =>
    request<{ conversationId: string }>(s, "POST", `/camps/${campId}/conversations`, input, undefined, key).then((r) => r.data),
  channels: (s, campId) => get(s, `/camps/${campId}/channels`),
  announcements: (s, campId, limit) => get(s, `/camps/${campId}/announcements${qs({ limit })}`),
  createChannel: (s, campId, input) => post(s, `/camps/${campId}/channels`, input),
  updateChannel: (s, campId, id, input, ifMatch) => patch(s, `/camps/${campId}/channels/${e(id)}`, input, etag(ifMatch)),
  setChannelMembership: (s, campId, id, joined) =>
    joined ? post(s, `/camps/${campId}/channels/${e(id)}/membership`) : del(s, `/camps/${campId}/channels/${e(id)}/membership`),
};
