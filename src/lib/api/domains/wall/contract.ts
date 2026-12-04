// Social wall domain contract (docs/api-contract.md § Social wall). Reports, blocks and the moderation queue are
// shared by every module (WALL-10). `ifMatch` is the record's `version` as a string (the ETag value).
import type { Session } from "../../contract";
import type {
  BlockedPerson,
  CommentPage,
  CreateCommentInput,
  CreatePostInput,
  ModerationDecisionInput,
  ModerationDecisionResult,
  ModerationDetail,
  ModerationPage,
  ModerationQuery,
  PageQuery,
  PersonRef,
  ReactionCount,
  ReplyPage,
  ReportInput,
  SharedEvent,
  UpdatePostInput,
  WallComment,
  WallFeed,
  WallFeedQuery,
  WallPoll,
  WallPost,
  WallReaction,
} from "./types";

export interface WallApi {
  // GET /camps/{campId}/wall/posts?q&kind&cursor&limit (403 forbidden)
  wallPosts(session: Session, campId: string, query: WallFeedQuery): Promise<WallFeed>;
  // POST /camps/{campId}/wall/posts + Idempotency-Key (403 not_verified, forbidden; 409 event_not_shareable; 422; 429 rate_limited)
  createWallPost(session: Session, campId: string, input: CreatePostInput, idempotencyKey?: string): Promise<WallPost>;
  // GET /camps/{campId}/wall/posts/{postId} (404 missing, removed or another camp)
  wallPost(session: Session, campId: string, postId: string): Promise<WallPost>;
  // PATCH /camps/{campId}/wall/posts/{postId} + If-Match (403; 412)
  updateWallPost(session: Session, campId: string, postId: string, input: UpdatePostInput, ifMatch: string): Promise<WallPost>;
  // DELETE /camps/{campId}/wall/posts/{postId} { reason? } + If-Match (403)
  deleteWallPost(session: Session, campId: string, postId: string, input: { reason?: string }, ifMatch: string): Promise<void>;
  // POST /camps/{campId}/wall/posts/{postId}/pin (403; 409 pin_limit)
  pinWallPost(session: Session, campId: string, postId: string): Promise<WallPost>;
  // DELETE /camps/{campId}/wall/posts/{postId}/pin (403)
  unpinWallPost(session: Session, campId: string, postId: string): Promise<WallPost>;
  // PUT /camps/{campId}/wall/posts/{postId}/reactions/{reaction} (422 unknown_reaction)
  reactToWallPost(session: Session, campId: string, postId: string, reaction: WallReaction): Promise<{ reactions: ReactionCount[] }>;
  // DELETE /camps/{campId}/wall/posts/{postId}/reactions/{reaction}
  unreactWallPost(session: Session, campId: string, postId: string, reaction: WallReaction): Promise<{ reactions: ReactionCount[] }>;
  // PUT /camps/{campId}/wall/posts/{postId}/poll/vote { optionIds } (409 poll_closed; 422 too_many_options)
  voteWallPoll(session: Session, campId: string, postId: string, optionIds: string[]): Promise<WallPoll>;
  // POST /camps/{campId}/wall/posts/{postId}/poll/close (403; 409 already_closed)
  closeWallPoll(session: Session, campId: string, postId: string): Promise<WallPoll>;
  // POST /camps/{campId}/wall/posts/{postId}/answer { commentId } (403; 409 not_a_question)
  markWallAnswer(session: Session, campId: string, postId: string, commentId: string): Promise<WallPost>;
  // DELETE /camps/{campId}/wall/posts/{postId}/answer (403)
  unmarkWallAnswer(session: Session, campId: string, postId: string): Promise<WallPost>;
  // GET /camps/{campId}/wall/posts/{postId}/comments?cursor&limit (404)
  wallComments(session: Session, campId: string, postId: string, query: PageQuery): Promise<CommentPage>;
  // GET /camps/{campId}/wall/comments/{commentId}/replies?cursor&limit (404)
  wallCommentReplies(session: Session, campId: string, commentId: string, query: PageQuery): Promise<ReplyPage>;
  // POST /camps/{campId}/wall/posts/{postId}/comments + Idempotency-Key (403 not_verified; 409 post_removed; 422; 429)
  createWallComment(
    session: Session,
    campId: string,
    postId: string,
    input: CreateCommentInput,
    idempotencyKey?: string,
  ): Promise<WallComment>;
  // PATCH /camps/{campId}/wall/comments/{commentId} { body, mentions? } + If-Match (403; 412)
  updateWallComment(
    session: Session,
    campId: string,
    commentId: string,
    input: { body: string; mentions?: string[] },
    ifMatch: string,
  ): Promise<WallComment>;
  // DELETE /camps/{campId}/wall/comments/{commentId} { reason? } + If-Match (403)
  deleteWallComment(session: Session, campId: string, commentId: string, input: { reason?: string }, ifMatch: string): Promise<void>;
  // PUT /camps/{campId}/wall/comments/{commentId}/reactions/{reaction} (422)
  reactToWallComment(session: Session, campId: string, commentId: string, reaction: WallReaction): Promise<{ reactions: ReactionCount[] }>;
  // DELETE /camps/{campId}/wall/comments/{commentId}/reactions/{reaction}
  unreactWallComment(session: Session, campId: string, commentId: string, reaction: WallReaction): Promise<{ reactions: ReactionCount[] }>;
  // GET /camps/{campId}/wall/mention-candidates?q (adults with wall access only; never minors or people who blocked the caller)
  wallMentionCandidates(session: Session, campId: string, q: string): Promise<{ items: PersonRef[] }>;
  // GET /camps/{campId}/events/{eventId} (events module; used for shared event cards and ?shareEvent=). 404 when not published or not visible
  wallSharedEvent(session: Session, campId: string, eventId: string): Promise<SharedEvent>;

  // POST /camps/{campId}/reports { targetType, targetId, category, details? } + Idempotency-Key (409 duplicate; 429)
  reportContent(session: Session, campId: string, input: ReportInput): Promise<{ id: string }>;
  // GET /camps/{campId}/me/blocks
  myBlocks(session: Session, campId: string): Promise<{ items: BlockedPerson[] }>;
  // POST /camps/{campId}/me/blocks { personId } (409 duplicate; 422 cannot_block_self)
  blockPerson(session: Session, campId: string, personId: string): Promise<void>;
  // DELETE /camps/{campId}/me/blocks/{personId}
  unblockPerson(session: Session, campId: string, personId: string): Promise<void>;

  // GET /camps/{campId}/moderation/items?status&source&category&safety&sort&page&limit (403 forbidden)
  moderationItems(session: Session, campId: string, query: ModerationQuery): Promise<ModerationPage>;
  // GET /camps/{campId}/moderation/items/{itemId} (403; 404)
  moderationItem(session: Session, campId: string, itemId: string): Promise<ModerationDetail>;
  // POST /camps/{campId}/moderation/items/{itemId}/decision + If-Match (403 forbidden, delegation_revoked; 409 already_decided; 412)
  decideModerationItem(
    session: Session,
    campId: string,
    itemId: string,
    input: ModerationDecisionInput,
    ifMatch: string,
  ): Promise<ModerationDecisionResult>;
  // POST /camps/{campId}/moderation/items/{itemId}/reopen { reason } (403 ADM only; 409 already_open)
  reopenModerationItem(session: Session, campId: string, itemId: string, reason: string): Promise<ModerationDecisionResult>;
}
