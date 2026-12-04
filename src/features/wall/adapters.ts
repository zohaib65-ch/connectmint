import type { FeedEvent, FeedPost, Poll } from "@/components/shared/feeds/types";
import type { SharedEvent, WallPoll, WallPost, WallPostKind } from "@/lib/api/domains/wall/types";

export const kindLabels: Record<WallPostKind, string> = {
  post: "Post",
  question: "Question",
  poll: "Poll",
  announcement: "Announcement",
};

export function toPoll(postId: string, poll: WallPoll): Poll {
  return {
    id: postId,
    question: poll.question,
    options: poll.options.map((o) => ({ id: o.id, label: o.label, votes: o.votes ?? 0 })),
    multiple: poll.multiple,
    anonymous: poll.anonymous,
    allowChange: true,
    closesAt: poll.closesAt,
    closed: poll.closed,
    myVotes: poll.myVote,
    totalVoters: poll.totalVotes ?? 0,
  };
}

/** WallPost → the shared PostCard's shape. Announcements use the official variant (rule 4). */
export function toFeedPost(post: WallPost, meId: string): FeedPost {
  return {
    id: post.id,
    author: { id: post.author.id, name: post.author.name, avatarUrl: post.author.avatarUrl },
    houseNumber: post.author.houseNumber,
    createdAt: post.createdAt,
    body: post.body,
    media: post.attachments
      .filter((a) => a.type === "image" || a.type === "video")
      .map((a) => ({ id: a.id, kind: a.type === "video" ? "video" : "image", src: a.url, alt: a.name })),
    variant: post.kind === "announcement" ? "official" : "default",
    reactions: [],
    commentCount: post.commentCount,
    mine: post.author.id === meId,
    poll: post.poll ? toPoll(post.id, post.poll) : undefined,
  };
}

export function toFeedEvent(e: SharedEvent): FeedEvent {
  return {
    id: e.id,
    title: e.title,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    venue: e.venue,
    capacity: e.capacity,
    going: e.going,
    status: "published",
    official: e.official,
  };
}

export const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** "Try again in n seconds" from a 429 problem. */
export function retryAfter(problem: { current?: unknown; detail?: string }): number | null {
  const current = problem.current as { retryAfter?: number } | undefined;
  return typeof current?.retryAfter === "number" ? current.retryAfter : null;
}
