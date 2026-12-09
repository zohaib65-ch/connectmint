"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { MoreHorizontalIcon } from "lucide-react";
import { MentionPicker } from "@/components/shared/feeds/MentionPicker";
import type { FeedPerson } from "@/components/shared/feeds/types";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import { formatInZone } from "@/lib/format/date";
import type { CommentPage, SharedEvent, WallComment, WallPost } from "@/lib/api/domains/wall/types";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { MessageCircleIcon, SendHorizontalIcon } from "lucide-react";
import {
  answerAction,
  blockPersonAction,
  createCommentAction,
  deleteCommentAction,
  loadCommentsAction,
  loadPostAction,
  loadRepliesAction,
  mentionSearchAction,
  updateCommentAction,
} from "../actions";
import { newKey, retryAfter } from "../adapters";
import { messageHref, wallHref, type WallCtx } from "../context";
import { COMMENT_MAX, mentionsIn } from "../schemas";
import { ConfirmAction } from "./ConfirmAction";
import { PostBody } from "./PostBody";
import { ReactionBar } from "./ReactionBar";
import { ReportFlow } from "./ReportFlow";
import { WallPostCard } from "./WallPostCard";

type Props = { ctx: WallCtx; post: WallPost; comments: CommentPage; events: Record<string, SharedEvent> };

/** WAL-02: the post, its comment composer and the threaded comments. */
export function PostScreen({ ctx, post: initialPost, comments: initial, events }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [source, setSource] = useState({ initialPost, initial });
  const [post, setPost] = useState(initialPost);
  const [comments, setComments] = useState(initial.items);
  const [gone, setGone] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [newCount, setNewCount] = useState(0);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  if (source.initialPost !== initialPost || source.initial !== initial) {
    setSource({ initialPost, initial });
    setPost(initialPost);
    setComments(initial.items);
    setCursor(initial.nextCursor);
  }

  useRealtime("wall", (event) => {
    const data = (event.data ?? {}) as { postId?: string; commentId?: string };
    if (data.postId !== post.id) return;
    if (event.type === "post.deleted") return setGone(true);
    if (event.type === "comment.created") {
      if (comments.some((c) => c.id === data.commentId || c.replies?.some((r) => r.id === data.commentId))) return;
      const atBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 80;
      if (atBottom) router.refresh();
      else setNewCount((n) => n + 1);
      return;
    }
    if (event.type === "post.updated" || event.type === "poll.updated" || event.type === "reaction.changed") {
      void loadPostAction({ campId: ctx.campId, postId: post.id }).then(
        (r) => r.ok && r.data.post.version >= post.version && setPost(r.data.post),
      );
    }
    if (event.type === "comment.updated" || event.type === "comment.deleted") router.refresh();
  });

  if (gone)
    return (
      <PermissionDenied
        reason="This post isn't available. It may have been removed."
        backHref={wallHref(ctx)}
        backLabel="Back to the wall"
      />
    );

  const patchComment = (c: WallComment) =>
    setComments((all) =>
      all.map((x) =>
        x.id === c.id ? { ...x, ...c, replies: x.replies } : { ...x, replies: x.replies?.map((r) => (r.id === c.id ? c : r)) },
      ),
    );
  const added = (c: WallComment) => {
    setFresh(c.id);
    setTimeout(() => setFresh(null), 2000);
    if (c.parentId)
      setComments((all) =>
        all.map((x) => (x.id === c.parentId ? { ...x, replyCount: x.replyCount + 1, replies: [...(x.replies ?? []), c] } : x)),
      );
    else setComments((all) => [...all, c]);
    setPost((p) => ({ ...p, commentCount: p.commentCount + 1 }));
  };

  return (
    <div className="flex w-full flex-col gap-6">
      <WallPostCard
        ctx={ctx}
        post={post}
        event={post.eventId ? events[post.eventId] : undefined}
        detail
        onChange={setPost}
        onRemoved={() => router.push(wallHref(ctx))}
        onBlocked={() => router.push(wallHref(ctx))}
      />
      <section aria-labelledby="comments-heading" className="flex flex-col gap-4">
        <h2 id="comments-heading" className="flex items-center gap-2 font-heading text-lg font-semibold text-primary">
          Comments
          <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-accent px-2 py-0.5 text-sm text-primary tabular">
            {initial.total}
          </span>
        </h2>
        {!online ? (
          <p className="text-sm text-muted-foreground">You&apos;re offline. Connect to comment.</p>
        ) : ctx.verified ? (
          <div className="flex items-start gap-3 rounded-card border bg-card p-4 shadow-card">
            <Avatar className="mt-1 size-10 shrink-0">
              <AvatarFallback className="bg-muted">
                <PersonPlaceholder />
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <CommentComposer ctx={ctx} postId={post.id} onAdded={added} textRef={composerRef} label="Write a comment" />
            </div>
          </div>
        ) : (
          <Alert>
            <AlertDescription>Verify your household to comment on the wall.</AlertDescription>
          </Alert>
        )}
        {newCount > 0 ? (
          <Button variant="outline" className="h-11 self-center" onClick={() => (setNewCount(0), router.refresh())}>
            New comments
          </Button>
        ) : null}
        {comments.length === 0 ? (
          <div className="flex items-center gap-3 rounded-card border border-dashed bg-card/60 px-4 py-3">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
              <MessageCircleIcon className="size-5" />
            </span>
            <span className="flex flex-col">
              <span className="font-medium">No comments yet</span>
              <span className="text-sm text-muted-foreground">Be the first to reply to {post.author.name.split(" ")[0]}.</span>
            </span>
          </div>
        ) : (
          <ol className="flex flex-col gap-4" aria-label="Comments">
            {comments.map((c) => (
              <li key={c.id}>
                <CommentItem ctx={ctx} post={post} comment={c} fresh={fresh} onChange={patchComment} onAdded={added} onPost={setPost} />
              </li>
            ))}
          </ol>
        )}
        {cursor ? (
          <Button
            variant="outline"
            className="h-11 self-center"
            disabled={loadingMore || !online}
            aria-busy={loadingMore}
            onClick={async () => {
              setLoadingMore(true);
              const r = await loadCommentsAction({ campId: ctx.campId, postId: post.id, cursor });
              setLoadingMore(false);
              if (!r.ok) return toast.add({ title: "Comments didn't load", description: "Try again.", type: "error" });
              setComments((all) => [...all, ...r.data.items.filter((c) => !all.some((x) => x.id === c.id))]);
              setCursor(r.data.nextCursor);
            }}
          >
            {loadingMore ? <Spinner aria-hidden /> : null}
            Load more comments
          </Button>
        ) : null}
      </section>
    </div>
  );
}

function CommentItem({
  ctx,
  post,
  comment,
  fresh,
  onChange,
  onAdded,
  onPost,
}: {
  ctx: WallCtx;
  post: WallPost;
  comment: WallComment;
  fresh: string | null;
  onChange: (c: WallComment) => void;
  onAdded: (c: WallComment) => void;
  onPost: (p: WallPost) => void;
}) {
  const router = useRouter();
  const online = useOnline();
  const [replying, setReplying] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [editError, setEditError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "delete" | "block" | "report">(null);
  const [allReplies, setAllReplies] = useState<WallComment[] | null>(null);
  const mine = comment.author.id === ctx.me.id;
  const first = comment.author.name.split(" ")[0] ?? comment.author.name;
  const isAnswer = post.answerCommentId === comment.id;
  const replies = allReplies ?? comment.replies ?? [];
  const hiddenReplies = comment.replyCount - replies.length;

  const saveEdit = async () => {
    const body = draft.trim();
    if (!body) return setEditError("Write a comment first.");
    if (body.length > COMMENT_MAX) return setEditError("Keep comments under 2,000 characters.");
    const r = await updateCommentAction({ campId: ctx.campId, commentId: comment.id, version: comment.version, body });
    if (!r.ok)
      return setEditError(
        r.problem.status === 412
          ? "This comment changed while you were editing. Try again."
          : (r.problem.detail ?? "Not saved. Try again."),
      );
    toast.add({ title: "Comment updated", type: "success" });
    onChange(r.data);
    setEditing(false);
  };

  return (
    <div className={comment.parentId ? "border-s-2 border-border ps-4 lg:ps-10" : ""}>
      <article
        aria-label={`Comment by ${comment.author.name}`}
        className={`flex gap-3 rounded-card p-2 transition-colors motion-reduce:transition-none ${fresh === comment.id ? "bg-highlight-soft" : ""}`}
      >
        <Avatar className="size-8">
          <AvatarFallback className="bg-muted">
            <PersonPlaceholder />
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-medium text-sm">{comment.author.name}</span>
            <time dateTime={comment.createdAt} className="tabular text-muted-foreground">
              {formatInZone(comment.createdAt, "datetime", ctx.timeZone)}
            </time>
            {comment.edited && !comment.deleted ? <span className="text-muted-foreground">Edited</span> : null}
            {isAnswer ? <StatusBadge status="completed" label="Answer" size="sm" /> : null}
          </div>
          {comment.deleted ? (
            <p className="text-sm text-muted-foreground italic">Comment deleted</p>
          ) : editing ? (
            <Field data-invalid={Boolean(editError)}>
              <FieldLabel htmlFor={`edit-${comment.id}`}>Edit comment</FieldLabel>
              <Textarea
                placeholder="Edit your comment"
                id={`edit-${comment.id}`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                aria-invalid={Boolean(editError)}
              />
              {editError ? <FieldError>{editError}</FieldError> : null}
              <div className="flex gap-2">
                <Button className="h-11" onClick={saveEdit}>
                  Save
                </Button>
                <Button variant="ghost" className="h-11" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </Field>
          ) : (
            <PostBody ctx={ctx} body={comment.body} mentions={comment.mentions} />
          )}
          {!comment.deleted ? (
            <div className="flex flex-wrap items-center gap-1">
              <ReactionBar
                ctx={ctx}
                target="comment"
                targetId={comment.id}
                reactions={comment.reactions}
                disabledReason={
                  !online ? "You're offline. Connect to react." : ctx.verified ? undefined : "Verify your household to react."
                }
                onChange={(reactions) => onChange({ ...comment, reactions })}
              />
              {ctx.verified && online ? (
                <Button variant="ghost" className="h-11" onClick={() => setReplying(replying ? null : `@${comment.author.name} `)}>
                  Reply
                </Button>
              ) : null}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="ghost" size="icon" className="size-11" aria-label="Comment options" disabled={!online} />}
                >
                  <MoreHorizontalIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {mine ? (
                    <DropdownMenuItem onClick={() => (setDraft(comment.body), setEditError(null), setEditing(true))}>
                      Edit comment
                    </DropdownMenuItem>
                  ) : null}
                  {post.author.id === ctx.me.id && post.kind === "question" && !comment.parentId ? (
                    <DropdownMenuItem
                      onClick={async () => {
                        const r = await answerAction({ campId: ctx.campId, postId: post.id, commentId: isAnswer ? undefined : comment.id });
                        if (!r.ok) return toast.add({ title: "Not saved", description: r.problem.detail ?? "Try again.", type: "error" });
                        toast.add({ title: isAnswer ? "Answer unmarked" : "Answer marked", type: "success" });
                        onPost(r.data);
                      }}
                    >
                      {isAnswer ? "Unmark answer" : "Mark as answer"}
                    </DropdownMenuItem>
                  ) : null}
                  {!mine && comment.viewer.canMessageAuthor ? (
                    <DropdownMenuItem onClick={() => router.push(messageHref(ctx, comment.author.id))}>Message {first}</DropdownMenuItem>
                  ) : null}
                  {!mine ? <DropdownMenuItem onClick={() => setDialog("report")}>Report comment</DropdownMenuItem> : null}
                  {!mine ? (
                    <DropdownMenuItem variant="destructive" onClick={() => setDialog("block")}>
                      Block {first}
                    </DropdownMenuItem>
                  ) : null}
                  {comment.viewer.canDelete ? (
                    <DropdownMenuItem variant="destructive" onClick={() => setDialog("delete")}>
                      {mine ? "Delete comment" : "Remove comment"}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null}
        </div>
      </article>

      {replies.length > 0 ? (
        <ol className="mt-2 flex flex-col gap-2 border-s-2 border-border ps-4 lg:ps-10" aria-label={`Replies to ${comment.author.name}`}>
          {replies.map((r) => (
            <li key={r.id}>
              <CommentItem ctx={ctx} post={post} comment={r} fresh={fresh} onChange={onChange} onAdded={onAdded} onPost={onPost} />
            </li>
          ))}
        </ol>
      ) : null}
      {hiddenReplies > 0 && !comment.parentId ? (
        <Button
          variant="ghost"
          className="ms-4 h-11 lg:ms-10"
          onClick={async () => {
            const r = await loadRepliesAction({ campId: ctx.campId, commentId: comment.id });
            if (r.ok) setAllReplies(r.data.items);
            else toast.add({ title: "Replies didn't load", description: "Try again.", type: "error" });
          }}
        >
          Show {hiddenReplies} more {hiddenReplies === 1 ? "reply" : "replies"}
        </Button>
      ) : null}
      {replying !== null ? (
        <div className="mt-2 ps-4 lg:ps-10">
          <CommentComposer
            ctx={ctx}
            postId={post.id}
            parent={{ id: comment.parentId ?? comment.id, author: comment.author }}
            prefill={replying}
            label={`Reply to ${comment.author.name}`}
            onAdded={(c) => {
              setReplying(null);
              if (allReplies && c.parentId === comment.id) setAllReplies([...allReplies, c]);
              onAdded(c);
            }}
          />
        </div>
      ) : null}

      <ConfirmAction
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={mine ? "Delete this comment?" : "Remove this comment?"}
        description={comment.replyCount > 0 ? "Replies stay, and the comment shows as deleted." : "This can't be undone."}
        confirmLabel={mine ? "Delete comment" : "Remove comment"}
        destructive
        askReason={!mine}
        onConfirm={async (reason) => {
          const r = await deleteCommentAction({ campId: ctx.campId, commentId: comment.id, version: comment.version, reason });
          if (!r.ok) {
            toast.add({
              title: "Comment not removed",
              description: r.problem.detail ?? r.problem.errors?.[0]?.message ?? "Try again.",
              type: "error",
            });
            return false;
          }
          toast.add({ title: mine ? "Comment deleted" : "Comment removed", type: "success" });
          onChange({ ...comment, deleted: true, body: "", reactions: [] });
          router.refresh();
        }}
      />
      <ConfirmAction
        open={dialog === "block"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Block ${comment.author.name}?`}
        description="You won't see their posts or comments, and they can't mention you."
        confirmLabel={`Block ${first}`}
        destructive
        onConfirm={async () => {
          const r = await blockPersonAction({ campId: ctx.campId, personId: comment.author.id });
          if (!r.ok && r.problem.code !== "duplicate") {
            toast.add({ title: "Not blocked", description: r.problem.detail ?? "Try again.", type: "error" });
            return false;
          }
          toast.add({ title: `${comment.author.name} blocked`, type: "success" });
          router.refresh();
        }}
      />
      <ReportFlow
        campId={ctx.campId}
        target={{ type: "wall_comment", id: comment.id }}
        open={dialog === "report"}
        onOpenChange={(o) => !o && setDialog(null)}
        emergencyContacts={ctx.emergencyContacts}
      />
    </div>
  );
}

function CommentComposer({
  ctx,
  postId,
  parent,
  prefill = "",
  label,
  onAdded,
  textRef,
}: {
  ctx: WallCtx;
  postId: string;
  parent?: { id: string; author: { id: string; name: string } };
  prefill?: string;
  label: string;
  onAdded: (c: WallComment) => void;
  textRef?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [body, setBody] = useState(prefill);
  const [picked, setPicked] = useState<FeedPerson[]>(parent ? [{ id: parent.author.id, name: parent.author.name }] : []);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const id = `comment-${parent?.id ?? "top"}`;
  const search = useCallback(
    async (q: string) => (await mentionSearchAction({ campId: ctx.campId, q })).data.map((p) => ({ id: p.id, name: p.name })),
    [ctx.campId],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) return setError("Write a comment first.");
    if (text.length > COMMENT_MAX) return setError("Keep comments under 2,000 characters.");
    setError(null);
    setAlert(null);
    setPending(true);
    const r = await createCommentAction({
      campId: ctx.campId,
      postId,
      idempotencyKey: newKey(),
      body: text,
      parentId: parent?.id,
      mentions: mentionsIn(text, picked),
    });
    setPending(false);
    if (!r.ok) {
      if (r.problem.code === "post_removed") setAlert("This post was removed, so you can't comment.");
      else if (r.problem.status === 429) setAlert(`You're posting a lot right now. Try again in ${retryAfter(r.problem) ?? 30} seconds.`);
      else if (r.problem.status === 422) setError(r.problem.errors?.[0]?.message ?? "Write a comment first.");
      else setAlert("Your comment wasn't sent. Try again.");
      return;
    }
    setBody("");
    onAdded(r.data);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2">
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor={id} className={parent ? undefined : "sr-only"}>
          {label}
        </FieldLabel>
        <Textarea
          placeholder="Write a comment"
          id={id}
          ref={textRef}
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-invalid={Boolean(error)}
        />
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      {alert ? (
        <Alert variant="destructive">
          <AlertDescription>{alert}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex items-center gap-1">
        <MentionPicker
          people={[]}
          search={search}
          onPick={(p) => {
            setPicked((all) => [...all.filter((x) => x.id !== p.id), p]);
            setBody((b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${p.name} `);
          }}
        />
        <Button type="submit" className="ms-auto h-11" disabled={pending} aria-busy={pending}>
          {pending ? <Spinner aria-hidden /> : <SendHorizontalIcon aria-hidden />}
          {parent ? "Reply" : "Comment"}
        </Button>
      </div>
    </form>
  );
}
