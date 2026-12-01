import "server-only";
import { del, get, patch, post, put, request } from "../../http/core";
import type { AccountApi } from "./contract";
import type { Mute, NotificationPreferences } from "./types";

export const accountHttp: AccountApi = {
  profile: (s) => get(s, `/me`),
  updateProfile: (s, _campId, input) => patch(s, `/me`, input),
  async notificationPreferences(s, campId) {
    const { data, response } = await request<Omit<NotificationPreferences, "etag">>(
      s,
      "GET",
      `/camps/${campId}/me/notification-preferences`,
    );
    return { ...data, etag: response.headers.get("etag") ?? "" };
  },
  async updateNotificationPreferences(s, campId, input, ifMatch) {
    const { data, response } = await request<Omit<NotificationPreferences, "etag">>(
      s,
      "PUT",
      `/camps/${campId}/me/notification-preferences`,
      input,
      ifMatch,
    );
    return { ...data, etag: response.headers.get("etag") ?? "" };
  },
  addPushSubscription: (s, input) => post(s, `/me/push-subscriptions`, input),
  removePushSubscription: (s, endpoint) => request<void>(s, "DELETE", `/me/push-subscriptions`, { endpoint }).then(() => undefined),
  mutes: (s, campId) => get<{ items: Mute[] }>(s, `/camps/${campId}/me/mutes`).then((r) => r.items),
  unmute: (s, campId, muteId) => del(s, `/camps/${campId}/me/mutes/${encodeURIComponent(muteId)}`),
  myHousehold: (s, campId) => get(s, `/camps/${campId}/me/household`),
  householdCorrections: (s, campId) =>
    get<{ items: Awaited<ReturnType<AccountApi["householdCorrections"]>> }>(s, `/camps/${campId}/me/household/corrections`).then(
      (r) => r.items,
    ),
  // The shared request helper sends a fresh Idempotency-Key on every non-GET call.
  requestCorrection: (s, campId, input) => post(s, `/camps/${campId}/me/household/corrections`, input),
  withdrawCorrection: (s, campId, id) => del(s, `/camps/${campId}/me/household/corrections/${encodeURIComponent(id)}`),
  changePassword: (s, input) => put(s, `/me/password`, input),
  authSessions: (s) => get<{ items: Awaited<ReturnType<AccountApi["authSessions"]>> }>(s, `/auth/sessions`).then((r) => r.items),
  revokeSession: (s, id) => del(s, `/auth/sessions/${encodeURIComponent(id)}`),
  revokeOtherSessions: (s) => del(s, `/auth/sessions/others`),
  leaveCommunity: (s, campId) => del(s, `/camps/${campId}/me/membership`),
};
