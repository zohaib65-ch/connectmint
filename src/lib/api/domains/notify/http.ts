import "server-only";
import { get, put, request } from "../../http/core";
import type { NotifyApi } from "./contract";
import type { NotifySide } from "./types";

const n = (s: NotifySide) => `/notify/${s.suite}/${encodeURIComponent(s.tenantId)}`;

export const notifyHttp: NotifyApi = {
  notifyInbox: (s, side, filter) => get(s, `${n(side)}/inbox?filter=${filter}`),
  notifyMarkRead: (s, side, ids) => request<{ unreadCount: number }>(s, "POST", `${n(side)}/inbox/read`, { ids }).then((r) => r.data),
  notifyMuteCategory: (s, side, category, muted) => put(s, `${n(side)}/mutes/${encodeURIComponent(category)}`, { muted }),
  notifyPrefs: (s, side) => get(s, `${n(side)}/preferences`),
  updateNotifyPrefs: (s, side, input, version) => put(s, `${n(side)}/preferences`, input, String(version)),
  notifyDevices: (s) => get(s, `/me/devices`),
  revokeNotifyDevice: (s, id) => request<never>(s, "DELETE", `/me/devices/${encodeURIComponent(id)}`, undefined).then(() => get(s, `/me/devices`)),
  notifyAdmin: (s, side) => get(s, `${n(side)}/admin`),
  notifyAutomations: (s, side) => get(s, `${n(side)}/automations`),
  updateNotifyAutomation: (s, side, id, input, version) => put(s, `${n(side)}/automations/${encodeURIComponent(id)}`, input, String(version)),
  updateNotifyTemplate: (s, side, id, input, version) => put(s, `${n(side)}/admin/templates/${encodeURIComponent(id)}`, input, String(version)),
};
