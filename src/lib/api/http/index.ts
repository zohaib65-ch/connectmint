// HTTP adapter: the same contract against the external backend at NEXT_PUBLIC_API_URL (built by the backend team;
// docs/api-contract.md lists what the UI needs). Used when NEXT_PUBLIC_API_MODE=real. No business logic here.
// Runs on the server only and forwards the session cookie; no token is ever exposed to the browser.

import "server-only";
import type { ConnectMintApi, CoreApi } from "../contract";
import { domainHttp } from "../domains/http";
import { ApiError } from "../errors";
import { SESSION_COOKIE, get, post, put, request } from "./core";

const coreHttp: CoreApi = {
  async signIn(input) {
    const { data, response } = await request<{ requiresVerification?: boolean } | undefined>(null, "POST", "/auth/sessions", {
      ...input,
      remember: input.remember ?? false,
    });
    const token = response.headers
      .getSetCookie()
      .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
      ?.split(";")[0]
      ?.split("=")[1];
    if (!token)
      throw new ApiError({
        status: 502,
        code: "no_session",
        title: "Sign-in failed",
        detail: "The server didn't start a session. Try again.",
      });
    return { token, requiresVerification: Boolean(data?.requiresVerification) };
  },
  signOut: (s) => request<void>(s, "DELETE", "/auth/sessions/current").then(() => undefined),
  me: (s) => get(s, "/me"),
  memberships: (s) => get<{ items: Awaited<ReturnType<CoreApi["memberships"]>> }>(s, "/me/memberships").then((r) => r.items),
  async campBySlug(s, slug) {
    const memberships = await coreHttp.memberships(s);
    const m = memberships.find((x) => x.slug === slug);
    if (!m) throw new ApiError({ status: 404, code: "not_found", title: "Not found" });
    return get(s, `/camps/${m.campId}`);
  },
  access: (s, campId) => get(s, `/camps/${campId}/me/access`),
  homeSummary: (s, campId) => get(s, `/camps/${campId}/home/summary`),
  notifications: (s, campId, filter = "all", cursor) =>
    get(s, `/camps/${campId}/notifications?filter=${filter}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  markNotificationsRead: (s, campId, ids) => post(s, `/camps/${campId}/notifications/read`, ids === "all" ? { all: true } : { ids }),
  realtimeEvents: () => Promise.reject(new Error("Real mode uses the WebSocket transport (src/lib/realtime), not polling.")),
  realtimeTicket: (s, campId) => post(s, `/camps/${campId}/realtime/tickets`),
  createUpload: (s, campId, input) => post(s, `/camps/${campId}/uploads`, input),
  completeUpload: (s, campId, uploadId) => post(s, `/camps/${campId}/uploads/${uploadId}/complete`),

  // ---- Home, notices and notification mutes (HOME-01, HOME-02, NTF-01) ----
  notices: (s, campId, query) => get(s, `/camps/${campId}/notices${query?.placement ? `?placement=${query.placement}` : ""}`),
  noticeById: (s, campId, noticeId) => get(s, `/camps/${campId}/notices/${encodeURIComponent(noticeId)}`),
  markNoticeRead: (s, campId, noticeId) => post(s, `/camps/${campId}/notices/${encodeURIComponent(noticeId)}/read`),
  // The transport adds a fresh Idempotency-Key to every write.
  rsvpNotice: (s, campId, noticeId, response) => put(s, `/camps/${campId}/notices/${encodeURIComponent(noticeId)}/rsvp`, { response }),
  upcoming: (s, campId, days = 14) => get(s, `/camps/${campId}/me/upcoming?days=${days}`),
  muteNotifications: (s, campId, input) => post(s, `/camps/${campId}/me/mutes`, input),
};

export const httpApi: ConnectMintApi = { ...coreHttp, ...domainHttp };
