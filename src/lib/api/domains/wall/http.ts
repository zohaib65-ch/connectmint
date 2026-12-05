import "server-only";
import { get, post, put, patch, del, request } from "../../http/core";
import type { WallApi } from "./contract";
import type { WallComment, WallPost } from "./types";

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") sp.set(key, String(value));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

const e = encodeURIComponent;
const etag = (v: string) => `W/"${v}"`;
const posts = (campId: string) => `/camps/${campId}/wall/posts`;
const comments = (campId: string) => `/camps/${campId}/wall/comments`;

// The Idempotency-Key header is generated per request by http/core, except for posts and comments, which pass the
// caller's key so an offline outbox replay never creates a duplicate.
export const wallHttp: WallApi = {
  wallPosts: (s, campId, q) => get(s, `${posts(campId)}${qs({ ...q })}`),
  createWallPost: (s, campId, input, key) => request<WallPost>(s, "POST", posts(campId), input, undefined, key).then((r) => r.data),
  wallPost: (s, campId, id) => get(s, `${posts(campId)}/${e(id)}`),
  updateWallPost: (s, campId, id, input, ifMatch) => patch(s, `${posts(campId)}/${e(id)}`, input, etag(ifMatch)),
  deleteWallPost: (s, campId, id, input, ifMatch) =>
    request<void>(s, "DELETE", `${posts(campId)}/${e(id)}`, input, etag(ifMatch)).then(() => undefined),
  pinWallPost: (s, campId, id) => post(s, `${posts(campId)}/${e(id)}/pin`),
  unpinWallPost: (s, campId, id) => del(s, `${posts(campId)}/${e(id)}/pin`),
  reactToWallPost: (s, campId, id, r) => put(s, `${posts(campId)}/${e(id)}/reactions/${r}`, {}),
  unreactWallPost: (s, campId, id, r) => del(s, `${posts(campId)}/${e(id)}/reactions/${r}`),
  voteWallPoll: (s, campId, id, optionIds) => put(s, `${posts(campId)}/${e(id)}/poll/vote`, { optionIds }),
  closeWallPoll: (s, campId, id) => post(s, `${posts(campId)}/${e(id)}/poll/close`),
  markWallAnswer: (s, campId, id, commentId) => post(s, `${posts(campId)}/${e(id)}/answer`, { commentId }),
  unmarkWallAnswer: (s, campId, id) => del(s, `${posts(campId)}/${e(id)}/answer`),
  wallComments: (s, campId, id, q) => get(s, `${posts(campId)}/${e(id)}/comments${qs({ ...q })}`),
  wallCommentReplies: (s, campId, id, q) => get(s, `${comments(campId)}/${e(id)}/replies${qs({ ...q })}`),
  createWallComment: (s, campId, id, input, key) =>
    request<WallComment>(s, "POST", `${posts(campId)}/${e(id)}/comments`, input, undefined, key).then((r) => r.data),
  updateWallComment: (s, campId, id, input, ifMatch) => patch(s, `${comments(campId)}/${e(id)}`, input, etag(ifMatch)),
  deleteWallComment: (s, campId, id, input, ifMatch) =>
    request<void>(s, "DELETE", `${comments(campId)}/${e(id)}`, input, etag(ifMatch)).then(() => undefined),
  reactToWallComment: (s, campId, id, r) => put(s, `${comments(campId)}/${e(id)}/reactions/${r}`, {}),
  unreactWallComment: (s, campId, id, r) => del(s, `${comments(campId)}/${e(id)}/reactions/${r}`),
  wallMentionCandidates: (s, campId, q) => get(s, `/camps/${campId}/wall/mention-candidates${qs({ q })}`),
  wallSharedEvent: (s, campId, id) => get(s, `/camps/${campId}/events/${e(id)}`),

  reportContent: (s, campId, input) => post(s, `/camps/${campId}/reports`, input),
  myBlocks: (s, campId) => get(s, `/camps/${campId}/me/blocks`),
  blockPerson: (s, campId, personId) => post<void>(s, `/camps/${campId}/me/blocks`, { personId }).then(() => undefined),
  unblockPerson: (s, campId, personId) => del(s, `/camps/${campId}/me/blocks/${e(personId)}`),

  moderationItems: (s, campId, q) => get(s, `/camps/${campId}/moderation/items${qs({ ...q })}`),
  moderationItem: (s, campId, id) => get(s, `/camps/${campId}/moderation/items/${e(id)}`),
  decideModerationItem: (s, campId, id, input, ifMatch) =>
    request<Awaited<ReturnType<WallApi["decideModerationItem"]>>>(
      s,
      "POST",
      `/camps/${campId}/moderation/items/${e(id)}/decision`,
      input,
      etag(ifMatch),
    ).then((r) => r.data),
  reopenModerationItem: (s, campId, id, reason) => post(s, `/camps/${campId}/moderation/items/${e(id)}/reopen`, { reason }),
};
