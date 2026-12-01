import "server-only";
import { api, ApiError } from "@/lib/api";
import type {
  CommentPage,
  ModerationDetail,
  ModerationPage,
  ModerationQuery,
  SharedEvent,
  WallFeed,
  WallFeedQuery,
  WallPost,
} from "@/lib/api/domains/wall/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export type EventMap = Record<string, SharedEvent>;

/** Shared event cards: GET …/events/{eventId} once per event. Events the viewer can't see are left out. */
export async function loadEvents(campId: string, posts: WallPost[]): Promise<EventMap> {
  const session = await getSession();
  const ids = [...new Set(posts.map((p) => p.eventId).filter((id): id is string => Boolean(id)))];
  const found = await Promise.all(ids.map((id) => api.wallSharedEvent(session, campId, id).catch(() => null)));
  return Object.fromEntries(found.filter((e): e is SharedEvent => Boolean(e)).map((e) => [e.id, e]));
}

/** WAL-01 and HOME-01: GET /camps/{campId}/wall/posts plus the shared events the page shows. */
export async function getWallFeed(campId: string, query: WallFeedQuery): Promise<Result<{ feed: WallFeed; events: EventMap }>> {
  const session = await getSession();
  return result(async () => {
    const feed = await api.wallPosts(session, campId, query);
    const events = await loadEvents(campId, [...feed.pinned, ...feed.items]);
    return { feed, events };
  });
}

/** `?shareEvent=`: the event to attach in the composer, or a problem when it can't be shared. */
export async function getShareableEvent(campId: string, eventId: string): Promise<Result<SharedEvent>> {
  const session = await getSession();
  return result(() => api.wallSharedEvent(session, campId, eventId));
}

/** WAL-02: the post, the first page of comments and its shared event. */
export async function getWallPost(
  campId: string,
  postId: string,
  cursor?: string,
): Promise<Result<{ post: WallPost; comments: CommentPage; events: EventMap }>> {
  const session = await getSession();
  return result(async () => {
    const [post, comments] = await Promise.all([
      api.wallPost(session, campId, postId),
      api.wallComments(session, campId, postId, { cursor, limit: 20 }),
    ]);
    return { post, comments, events: await loadEvents(campId, [post]) };
  });
}

/** WAL-03 queue. */
export async function getModerationQueue(campId: string, query: ModerationQuery): Promise<Result<ModerationPage>> {
  const session = await getSession();
  return result(() => api.moderationItems(session, campId, query));
}

/** WAL-03 detail (?item=). */
export async function getModerationItem(campId: string, itemId: string): Promise<Result<ModerationDetail>> {
  const session = await getSession();
  return result(() => api.moderationItem(session, campId, itemId));
}
