"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileIcon } from "lucide-react";
import { EventCard } from "@/components/shared/feeds/EventCard";
import { PostCard, type PostMenuItem } from "@/components/shared/feeds/PostCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { SharedEvent, WallPost } from "@/lib/api/domains/wall/types";
import { blockPersonAction, closePollAction, deletePostAction, pinPostAction, updatePostAction, votePollAction } from "../actions";
import { kindLabels, toFeedEvent, toFeedPost } from "../adapters";
import { eventHref, messageHref, wallHref, type WallCtx } from "../context";
import { POST_MAX } from "../schemas";
import { ConfirmAction } from "./ConfirmAction";
import { PostBody } from "./PostBody";
import { ReactionBar } from "./ReactionBar";
import { ReportFlow } from "./ReportFlow";

type Props = {
  ctx: WallCtx;
  post: WallPost;
  event?: SharedEvent;
  /** On WAL-02 the comment count is not a link. */
  detail?: boolean;
  status?: React.ReactNode;
  onChange: (post: WallPost) => void;
  onRemoved: (postId: string) => void;
  onBlocked: (personId: string) => void;
};

type Dialog = null | "edit" | "delete" | "close" | "report" | "block";

/** One wall post with every WAL-01 action. Wraps the shared PostCard. */
export function WallPostCard({ ctx, post, event, detail, status, onChange, onRemoved, onBlocked }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [draft, setDraft] = useState(post.body);
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mine = post.author.id === ctx.me.id;
  const first = post.author.name.split(" ")[0] ?? post.author.name;
  const offlineReason = online ? undefined : "You're offline. Connect to react.";
  const reactReason = offlineReason ?? (ctx.verified ? undefined : "Verify your household to react.");

  const items: PostMenuItem[] = [];
  const off = !online;
  if (mine) items.push({ label: "Edit post", onSelect: () => (setDraft(post.body), setEditError(null), setDialog("edit")), disabled: off });
  if (post.viewer.canModerate) {
    items.push({
      label: post.pinned ? "Unpin post" : "Pin post",
      disabled: off,
      onSelect: async () => {
        const r = await pinPostAction({ campId: ctx.campId, postId: post.id, pin: !post.pinned });
        if (!r.ok) {
          toast.add({
            title: post.pinned ? "Post not unpinned" : "Post not pinned",
            description:
              r.problem.code === "pin_limit" ? "Three posts are already pinned. Unpin one first." : (r.problem.detail ?? "Try again."),
            type: "error",
          });
          return;
        }
        toast.add({ title: post.pinned ? "Post unpinned" : "Post pinned", type: "success" });
        onChange(r.data);
        router.refresh();
      },
    });
  }
  if (post.poll && !post.poll.closed && (mine || post.viewer.canModerate))
    items.push({ label: "Close poll", onSelect: () => setDialog("close"), disabled: off });
  if (!mine && post.viewer.canMessageAuthor)
    items.push({ label: `Message ${first}`, onSelect: () => router.push(messageHref(ctx, post.author.id)) });
  if (!mine) items.push({ label: "Report post", onSelect: () => setDialog("report"), disabled: off });
  if (!mine) items.push({ label: `Block ${first}`, onSelect: () => setDialog("block"), destructive: true, disabled: off });
  if (post.viewer.canDelete)
    items.push({ label: mine ? "Delete post" : "Remove post", onSelect: () => setDialog("delete"), destructive: true, disabled: off });

  const saveEdit = async () => {
    const body = draft.trim();
    if (!body && post.attachments.length === 0 && !post.poll) return setEditError("Write something or add a photo before posting.");
    if (body.length > POST_MAX) return setEditError("Keep posts under 5,000 characters.");
    setSaving(true);
    const r = await updatePostAction({
      campId: ctx.campId,
      postId: post.id,
      version: post.version,
      body,
      mentions: post.mentions.map((m) => m.id),
    });
    setSaving(false);
    if (!r.ok) {
      setEditError(
        r.problem.status === 412
          ? "This post changed while you were editing. Review the latest version and try again."
          : (r.problem.errors?.[0]?.message ?? r.problem.detail ?? "Your changes weren't saved. Try again."),
      );
      if (r.problem.status === 412) router.refresh();
      return;
    }
    toast.add({ title: "Post updated", type: "success" });
    onChange(r.data);
    setDialog(null);
  };

  const files = post.attachments.filter((a) => a.type === "file");

  return (
    <>
      <PostCard
        post={toFeedPost(post, ctx.me.id)}
        timeZone={ctx.timeZone}
        onReact={() => undefined}
        menuItems={items}
        menuLabel="Post options"
        kindLabel={post.kind === "post" ? undefined : kindLabels[post.kind]}
        pinned={post.pinned}
        status={status}
        body={<PostBody ctx={ctx} body={post.body} mentions={post.mentions} />}
        commentsHref={detail ? undefined : wallHref(ctx, `/${post.id}`)}
        onVote={async (_id, optionIds) => {
          const r = await votePollAction({ campId: ctx.campId, postId: post.id, optionIds });
          if (!r.ok) {
            if (r.problem.code === "poll_closed") {
              toast.add({ title: "Vote not counted", description: "This poll closed before your vote was counted.", type: "error" });
              router.refresh();
              return;
            }
            throw new Error(r.problem.detail);
          }
          onChange({ ...post, poll: r.data });
        }}
        reactionSlot={
          <ReactionBar
            ctx={ctx}
            target="post"
            targetId={post.id}
            reactions={post.reactions}
            disabledReason={reactReason}
            onChange={(reactions) => onChange({ ...post, reactions })}
          />
        }
      >
        {post.kind === "question" && post.answerCommentId ? (
          <StatusBadge status="completed" label="Answered" size="sm" className="self-start" />
        ) : null}
        {post.edited ? <p className="text-[13px] text-muted-foreground">Edited</p> : null}
        {files.length > 0 ? (
          <ul aria-label="Files" className="flex flex-col gap-2">
            {files.map((f) => (
              <li key={f.id} className="flex items-center gap-2 rounded-control border border-border p-3 text-sm">
                <FileIcon aria-hidden className="size-4 text-muted-foreground" />
                <span className="truncate">{f.name}</span>
                <span className="ms-auto tabular text-[13px] text-muted-foreground">{Math.max(1, Math.round(f.size / 1024))} KB</span>
              </li>
            ))}
          </ul>
        ) : null}
        {event ? <EventCard event={toFeedEvent(event)} timeZone={ctx.timeZone} href={eventHref(ctx, event.id)} variant="compact" /> : null}
      </PostCard>

      <ResponsiveDialog
        open={dialog === "edit"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Edit post"
        footer={
          <>
            <Button variant="outline" className="h-11" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button className="h-11" onClick={saveEdit} disabled={saving} aria-busy={saving}>
              Save changes
            </Button>
          </>
        }
      >
        <Field data-invalid={Boolean(editError)}>
          <FieldLabel htmlFor={`edit-${post.id}`}>Post text</FieldLabel>
          <Textarea placeholder="Edit your post"
            id={`edit-${post.id}`}
            rows={6}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-invalid={Boolean(editError)}
          />
          {editError ? <FieldError>{editError}</FieldError> : null}
        </Field>
      </ResponsiveDialog>

      <ConfirmAction
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={mine ? "Delete this post?" : "Remove this post?"}
        description="Comments on it will be removed too."
        confirmLabel={mine ? "Delete post" : "Remove post"}
        destructive
        askReason={!mine}
        onConfirm={async (reason) => {
          const r = await deletePostAction({ campId: ctx.campId, postId: post.id, version: post.version, reason });
          if (!r.ok) {
            toast.add({
              title: "Post not removed",
              description: r.problem.detail ?? r.problem.errors?.[0]?.message ?? "Try again.",
              type: "error",
            });
            return false;
          }
          toast.add({ title: mine ? "Post deleted" : "Post removed", type: "success" });
          onRemoved(post.id);
        }}
      />

      <ConfirmAction
        open={dialog === "close"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Close this poll?"
        description="No one can vote after this."
        confirmLabel="Close poll"
        onConfirm={async () => {
          const r = await closePollAction({ campId: ctx.campId, postId: post.id });
          if (!r.ok) {
            toast.add({ title: "Poll not closed", description: r.problem.detail ?? "Try again.", type: "error" });
            return false;
          }
          toast.add({ title: "Poll closed", type: "success" });
          onChange({ ...post, poll: r.data });
        }}
      />

      <ConfirmAction
        open={dialog === "block"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Block ${post.author.name}?`}
        description="You won't see their posts or comments, and they can't mention you."
        confirmLabel={`Block ${first}`}
        destructive
        onConfirm={async () => {
          const r = await blockPersonAction({ campId: ctx.campId, personId: post.author.id });
          if (!r.ok && r.problem.code !== "duplicate") {
            toast.add({ title: "Not blocked", description: r.problem.detail ?? "Try again.", type: "error" });
            return false;
          }
          toast.add({ title: `${post.author.name} blocked`, type: "success" });
          onBlocked(post.author.id);
        }}
      />

      <ReportFlow
        campId={ctx.campId}
        target={{ type: "wall_post", id: post.id }}
        open={dialog === "report"}
        onOpenChange={(o) => !o && setDialog(null)}
        emergencyContacts={ctx.emergencyContacts}
      />
    </>
  );
}
