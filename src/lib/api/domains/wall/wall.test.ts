import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const err = (p: Promise<unknown>) =>
  p.then(
    () => ({ status: 200, code: "" }),
    (e: unknown) => (e instanceof ApiError ? { status: e.status, code: e.problem.code } : { status: 500, code: String(e) }),
  );
const A = "camp_alder";
const B = "camp_birch";

beforeEach(() => mockControls.reset());

describe("feed", () => {
  it("shows pinned posts above a chronological feed and hides blocked authors", async () => {
    const feed = await mockApi.wallPosts(await as("resident"), A, {});
    expect(feed.pinned.map((p) => p.id)).toEqual(["wp_announce", "wp_rules"]);
    expect(feed.items).toHaveLength(20);
    expect(feed.nextCursor).toBe("20");
    const times = feed.items.map((p) => p.createdAt);
    expect([...times].sort().reverse()).toEqual(times);
    const all = [...feed.items, ...(await mockApi.wallPosts(await as("resident"), A, { cursor: "20", limit: 50 })).items];
    expect(all.map((p) => p.id)).not.toContain("wp_oliver");
    // Priya didn't block Oliver, so she sees his post.
    const priya = await mockApi.wallPosts(await as("residentNoBus"), A, { limit: 50 });
    expect(priya.items.map((p) => p.id)).toContain("wp_oliver");
  });

  it("searches posts and comments and filters by kind", async () => {
    const s = await as("resident");
    const quickfix = await mockApi.wallPosts(s, A, { q: "quickfix" });
    expect(quickfix.items.map((p) => p.id)).toEqual(["wp_ladder"]);
    expect(quickfix.pinned).toEqual([]);
    const polls = await mockApi.wallPosts(s, A, { kind: "poll" });
    expect(polls.items.every((p) => p.kind === "poll")).toBe(true);
  });

  it("hides poll counts until the viewer votes", async () => {
    const s = await as("resident");
    const post = await mockApi.wallPost(s, A, "wp_poll_open");
    expect(post.poll?.totalVotes).toBeUndefined();
    expect(post.poll?.options[0]?.votes).toBeUndefined();
    const voted = await mockApi.voteWallPoll(s, A, "wp_poll_open", ["wp_poll_open_o2"]);
    expect(voted.myVote).toEqual(["wp_poll_open_o2"]);
    expect(voted.totalVotes).toBe(7);
    expect(await err(mockApi.voteWallPoll(s, A, "wp_poll_open", ["wp_poll_open_o1", "wp_poll_open_o2"]))).toEqual({
      status: 422,
      code: "too_many_options",
    });
    expect(await err(mockApi.voteWallPoll(s, A, "wp_poll_closed", ["wp_poll_closed_o1"]))).toEqual({ status: 409, code: "poll_closed" });
  });

  it("keeps staff and crew off the wall and other camps' posts invisible", async () => {
    expect(await err(mockApi.wallPosts(await as("staff"), A, {}))).toMatchObject({ status: 403 });
    expect(await err(mockApi.wallPosts(await as("crew"), A, {}))).toMatchObject({ status: 403 });
    expect(await err(mockApi.wallPost(await as("resident"), A, "wp_b1"))).toEqual({ status: 404, code: "not_found" });
    expect(await err(mockApi.wallPosts(await as("resident"), B, {}))).toEqual({ status: 404, code: "not_found" });
  });
});

describe("posting", () => {
  it("publishes straight away, rejects announcements without notices.send, and validates", async () => {
    const s = await as("resident");
    const post = await mockApi.createWallPost(s, A, { kind: "post", body: "Anyone up for a walk at 18:00?" }, "key-1");
    expect(post.viewer.canEdit).toBe(true);
    const again = await mockApi.createWallPost(s, A, { kind: "post", body: "Anyone up for a walk at 18:00?" }, "key-1");
    expect(again.id).toBe(post.id);
    expect((await mockApi.wallPosts(s, A, {})).items[0]?.id).toBe(post.id);
    expect(await err(mockApi.createWallPost(s, A, { kind: "announcement", body: "Hello" }))).toMatchObject({ status: 403 });
    expect(await err(mockApi.createWallPost(s, A, { kind: "post", body: " " }))).toEqual({ status: 422, code: "validation_failed" });
    expect(
      await err(
        mockApi.createWallPost(s, A, { kind: "poll", poll: { question: "Q?", options: ["A", "a"], multiple: false, anonymous: false } }),
      ),
    ).toEqual({ status: 422, code: "validation_failed" });
    expect(await err(mockApi.createWallPost(s, A, { kind: "post", body: "Fair", eventId: "evt_movie" }))).toEqual({
      status: 409,
      code: "event_not_shareable",
    });
    const admin = await mockApi.createWallPost(await as("admin"), A, { kind: "announcement", body: "Pool closed on Monday." });
    expect(admin.kind).toBe("announcement");
  });

  it("throttles fast posting with 429", async () => {
    const s = await as("residentNoBus");
    for (let i = 0; i < 5; i++) await mockApi.createWallPost(s, A, { kind: "post", body: `Note ${i}` });
    expect(await err(mockApi.createWallPost(s, A, { kind: "post", body: "One more" }))).toEqual({ status: 429, code: "rate_limited" });
  });

  it("enforces the pin limit", async () => {
    const admin = await as("adminB");
    expect(await err(mockApi.pinWallPost(admin, B, "wp_b4"))).toEqual({ status: 409, code: "pin_limit" });
    expect(await err(mockApi.pinWallPost(await as("residentB"), B, "wp_b4"))).toMatchObject({ status: 403 });
  });

  it("rejects unknown reactions and counts distinct reactions", async () => {
    const s = await as("resident");
    expect(await err(mockApi.reactToWallPost(s, A, "wp_ladder", "rocket" as never))).toEqual({ status: 422, code: "unknown_reaction" });
    await mockApi.reactToWallPost(s, A, "wp_ladder", "heart");
    const { reactions } = await mockApi.reactToWallPost(s, A, "wp_ladder", "thumbs_up");
    expect(reactions.find((r) => r.reaction === "thumbs_up")).toEqual({ reaction: "thumbs_up", count: 3, mine: true });
    expect(reactions.find((r) => r.reaction === "heart")?.mine).toBe(true);
  });
});

describe("comments", () => {
  it("pages top-level comments, hides blocked authors and keeps tombstones with replies", async () => {
    const s = await as("resident");
    const first = await mockApi.wallComments(s, A, "wp_ladder", {});
    expect(first.items).toHaveLength(20);
    expect(first.total).toBe(24);
    const second = await mockApi.wallComments(s, A, "wp_ladder", { cursor: first.nextCursor! });
    const ids = [...first.items, ...second.items].map((c) => c.id);
    expect(ids).not.toContain("wc_oliver");
    const tomb = second.items.find((c) => c.id === "wc_deleted")!;
    expect(tomb.deleted).toBe(true);
    expect(tomb.body).toBe("");
    const withReplies = first.items.find((c) => c.id === "wc_01")!;
    expect(withReplies.replyCount).toBe(6);
    expect(withReplies.replies).toHaveLength(3);
    expect((await mockApi.wallCommentReplies(s, A, "wc_01", {})).items).toHaveLength(6);
  });

  it("attaches a reply to a reply to the top-level comment", async () => {
    const s = await as("resident");
    const reply = await mockApi.createWallComment(s, A, "wp_ladder", { body: "Thanks", parentId: "wr_2" });
    expect(reply.parentId).toBe("wc_01");
  });
});

describe("mentions, reports and blocks", () => {
  it("never offers minors or people who blocked the caller", async () => {
    const s = await as("resident");
    const chen = (await mockApi.wallMentionCandidates(s, A, "chen")).items.map((p) => p.id);
    expect(chen).toContain("x_wei");
    expect(chen).not.toContain("x_jun");
    expect((await mockApi.wallMentionCandidates(s, A, "jun chen")).items).toEqual([]);
    expect((await mockApi.wallMentionCandidates(s, A, "viktor")).items).toEqual([]);
  });

  it("reports once per person and routes to moderation; blocks hide content", async () => {
    const s = await as("residentNoBus");
    await mockApi.reportContent(s, A, { targetType: "wall_post", targetId: "wp_oliver", category: "spam" });
    expect(await err(mockApi.reportContent(s, A, { targetType: "wall_post", targetId: "wp_oliver", category: "spam" }))).toEqual({
      status: 409,
      code: "duplicate",
    });
    await mockApi.reportContent(s, A, { targetType: "profile", targetId: "x_viktor", category: "safety" });
    const queue = await mockApi.moderationItems(await as("admin"), A, { limit: 100 });
    expect(queue.items.some((i) => i.targetId === "wp_oliver")).toBe(true);
    expect(queue.items.find((i) => i.targetId === "x_viktor")?.safety).toBe(true);

    expect(await err(mockApi.blockPerson(s, A, "u_priya"))).toEqual({ status: 422, code: "cannot_block_self" });
    await mockApi.blockPerson(s, A, "x_oliver");
    expect(await err(mockApi.blockPerson(s, A, "x_oliver"))).toEqual({ status: 409, code: "duplicate" });
    expect((await mockApi.wallPosts(s, A, { limit: 50 })).items.map((p) => p.id)).not.toContain("wp_oliver");
    expect((await mockApi.myBlocks(s, A)).items.map((b) => b.person.id)).toEqual(["x_oliver"]);
    await mockApi.unblockPerson(s, A, "x_oliver");
    expect((await mockApi.myBlocks(s, A)).items).toEqual([]);
  });
});

describe("moderation", () => {
  it("is for moderation.manage holders only", async () => {
    expect(await err(mockApi.moderationItems(await as("resident"), A, {}))).toMatchObject({ status: 403 });
    expect(await err(mockApi.moderationItems(await as("socialCoord"), A, {}))).toMatchObject({ status: 403 });
  });

  it("lists 12 open reports, most reported first, and removes content with a reason", async () => {
    const admin = await as("admin");
    const open = await mockApi.moderationItems(admin, A, {});
    expect(open.counts).toEqual({ open: 12, resolved: 2 });
    expect(open.items[0]?.reportCount).toBe(4);
    const detail = await mockApi.moderationItem(admin, A, "mod_01");
    expect(detail.reports).toHaveLength(4);
    expect(await err(mockApi.decideModerationItem(admin, A, "mod_01", { action: "remove", reason: "no" }, "1"))).toEqual({
      status: 422,
      code: "validation_failed",
    });
    expect(await err(mockApi.decideModerationItem(admin, A, "mod_01", { action: "remove", reason: "Advertising" }, "9"))).toEqual({
      status: 412,
      code: "version_mismatch",
    });
    const result = await mockApi.decideModerationItem(admin, A, "mod_01", { action: "remove", reason: "Advertising a business." }, "1");
    expect(result.item.status).toBe("removed");
    expect(await err(mockApi.wallPost(await as("resident"), A, "wp_e06"))).toEqual({ status: 404, code: "not_found" });
    const reopened = await mockApi.reopenModerationItem(admin, A, "mod_01", "Removed by mistake.");
    expect(reopened.history.map((h) => h.action)).toEqual(["removed", "reopened"]);
  });

  it("returns 409 when another moderator decided first", async () => {
    const admin = await as("admin");
    expect(await err(mockApi.decideModerationItem(admin, A, "mod_09", { action: "keep", reason: "Looks fine." }, "1"))).toEqual({
      status: 409,
      code: "already_decided",
    });
  });
});
