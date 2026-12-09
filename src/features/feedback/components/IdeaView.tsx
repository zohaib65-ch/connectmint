"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FlagIcon, MessageSquareIcon, MoreVerticalIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ReportFlow } from "@/features/wall/components/ReportFlow";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import type { EffectiveSettings, Idea, IdeaComment } from "@/lib/api/domains/feedback/types";
import type { ReportTargetType } from "@/lib/api/domains/wall/types";
import { FocusRefresh, OnlineOnlyPage, newKey, useAction } from "../../common/client";
import { createCommentAction, deleteCommentAction, updateCommentAction, withdrawIdeaAction } from "../actions";
import { ideaStatus, votingRulesText } from "../labels";
import { IdeaComposerDialog, VoteControl } from "./FeedbackParts";

type Ctx = { campId: string; base: string; timeZone: string; viewerId: string };

/** FBK-02: the idea, official updates, votes and comments. */
export function IdeaView({
  ctx,
  idea,
  comments,
  settings,
  emergencyContacts,
}: {
  ctx: Ctx;
  idea: Idea;
  comments: IdeaComment[];
  settings: EffectiveSettings;
  emergencyContacts: EmergencyContact[];
}) {
  const router = useRouter();
  const { exec } = useAction();
  const [edit, setEdit] = useState(false);
  const [withdraw, setWithdraw] = useState(false);
  const [report, setReport] = useState<{ type: ReportTargetType; id: string } | null>(null);
  const own = idea.author.id === ctx.viewerId;
  const s = ideaStatus[idea.status];
  const top = comments.filter((c) => !c.parentId);
  const replies = (id: string) => comments.filter((c) => c.parentId === id);
  const merged = idea.status === "merged";

  return (
    <OnlineOnlyPage title="This idea needs a connection" description="You're offline. Connect to read and comment on ideas.">
      <FocusRefresh />
      <OfflineBanner message="You're offline. Connect to read and comment on ideas." />
      <div className="flex max-w-3xl flex-col gap-6">
        <article className="flex flex-col gap-5 rounded-card border bg-card p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={s.status} label={s.label} />
            {idea.editedAt ? <Badge variant="outline">Edited</Badge> : null}
            <div className="ms-auto flex gap-2">
              {idea.permissions.canEdit ? (
                <Button variant="outline" className="min-h-11" onClick={() => setEdit(true)}>
                  <PencilIcon aria-hidden />
                  Edit idea
                </Button>
              ) : null}
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label="More actions" />}>
                  <MoreVerticalIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {idea.permissions.canWithdraw ? (
                    <DropdownMenuItem variant="destructive" onClick={() => setWithdraw(true)}>
                      <Trash2Icon aria-hidden />
                      Withdraw idea
                    </DropdownMenuItem>
                  ) : null}
                  {!own ? (
                    <DropdownMenuItem onClick={() => setReport({ type: "feedback_idea", id: idea.id })}>
                      <FlagIcon aria-hidden />
                      Report idea
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {merged && idea.mergedInto ? (
            <Alert className="bg-info-soft">
              <AlertDescription className="text-foreground">
                This idea was merged into{" "}
                <Link href={`${ctx.base}/feedback/ideas/${idea.mergedInto.id}`} className="font-medium underline underline-offset-4">
                  {idea.mergedInto.title}
                </Link>
                . Votes moved there.
              </AlertDescription>
            </Alert>
          ) : null}
          {idea.moderation === "pending_review" ? (
            <Alert className="bg-attention-soft">
              <AlertDescription className="text-foreground">
                Waiting for review. Only you can see this idea until a moderator approves it.
              </AlertDescription>
            </Alert>
          ) : null}
          {idea.moderation === "hidden" ? (
            <Alert variant="destructive" className="bg-destructive-soft">
              <AlertDescription className="text-foreground">
                Hidden by a moderator: {idea.hiddenReason ?? "it breaks the community rules."}
              </AlertDescription>
            </Alert>
          ) : null}
          <div className="flex items-center gap-3">
            <InitialsAvatar name={idea.author.name} size={44} />
            <div className="flex min-w-0 flex-col">
              <span className="font-semibold">{idea.author.name}</span>
              <span className="text-sm text-muted-foreground">
                Posted <DateText value={idea.createdAt} format="date" timeZone={ctx.timeZone} />
              </span>
            </div>
            {idea.category ? (
              <Badge variant="secondary" className="ms-auto">
                {idea.category}
              </Badge>
            ) : null}
          </div>
          <div className="flex items-start gap-4 border-t pt-5">
            {!merged ? (
              <VoteControl
                campId={ctx.campId}
                ideaId={idea.id}
                count={idea.voteCount}
                mine={idea.myVote}
                blockedReason={idea.permissions.voteBlockedReason}
                voteType={settings.voteType}
                title={idea.title}
              />
            ) : null}
            <div className="flex min-w-0 flex-col gap-2">
              <p className="whitespace-pre-line">{idea.description}</p>
              {!merged ? (
                <p className="text-sm text-muted-foreground">{idea.permissions.voteBlockedReason ?? votingRulesText(settings)}</p>
              ) : null}
            </div>
          </div>
        </article>

        {idea.updates.length ? (
          <section aria-labelledby="updates" className="flex flex-col gap-3">
            <h2 id="updates" className="text-base font-semibold text-primary">
              Updates from the camp
            </h2>
            <ol className="flex flex-col gap-3">
              {idea.updates.map((u, i) => (
                <li key={i} className="rounded-card border bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge status={ideaStatus[u.status].status} label={ideaStatus[u.status].label} size="sm" />
                    <span className="font-medium">{u.actor.name}</span>
                    <span className="text-muted-foreground">{u.actor.roleLabel}</span>
                    <DateText value={u.at} format="date" timeZone={ctx.timeZone} className="text-muted-foreground" />
                  </div>
                  <p className="mt-2 text-sm">{u.comment}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {!merged ? (
          <section aria-labelledby="comments" className="flex flex-col gap-3">
            <h2 id="comments" className="flex items-center gap-2 text-base font-semibold text-primary">
              Comments
              <Badge variant="secondary">{top.length + comments.filter((c) => c.parentId).length}</Badge>
            </h2>
            {top.length ? (
              <ol className="flex flex-col gap-3">
                {top.map((c) => (
                  <li key={c.id} className="flex flex-col gap-2">
                    <CommentItem
                      ctx={ctx}
                      c={c}
                      canReply={idea.permissions.canComment}
                      ideaId={idea.id}
                      onReport={() => setReport({ type: "feedback_comment", id: c.id })}
                    />
                    {replies(c.id).length ? (
                      <ol className="ms-6 flex flex-col gap-2 border-s ps-4">
                        {replies(c.id).map((r) => (
                          <li key={r.id}>
                            <CommentItem
                              ctx={ctx}
                              c={r}
                              ideaId={idea.id}
                              onReport={() => setReport({ type: "feedback_comment", id: r.id })}
                            />
                          </li>
                        ))}
                      </ol>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="flex items-center gap-3 rounded-card border border-dashed bg-card/60 p-4 text-sm text-muted-foreground">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <MessageSquareIcon aria-hidden className="size-5" />
                </span>
                <span>
                  <span className="block font-medium text-foreground">Comments show here</span>
                  No one has commented yet. Start the conversation.
                </span>
              </div>
            )}
            {idea.permissions.canComment ? (
              <CommentForm ctx={ctx} ideaId={idea.id} />
            ) : idea.moderation === "published" ? (
              <p className="text-sm text-muted-foreground">Comments are closed on this idea.</p>
            ) : null}
          </section>
        ) : null}
      </div>
      {edit ? (
        <IdeaComposerDialog campId={ctx.campId} base={ctx.base} settings={settings} idea={idea} onClose={() => setEdit(false)} />
      ) : null}
      <ConfirmDialog
        open={withdraw}
        onOpenChange={setWithdraw}
        title="Withdraw your idea?"
        description="It's removed from the list and votes are cleared."
        confirmLabel="Withdraw idea"
        tone="destructive"
        onConfirm={async () => {
          const r = await exec("withdraw", () => withdrawIdeaAction({ campId: ctx.campId, ideaId: idea.id, version: idea.version }), {
            success: "Idea withdrawn",
            refresh: false,
          });
          if (r.ok) router.push(`${ctx.base}/feedback`);
        }}
      />
      <ReportFlow
        campId={ctx.campId}
        target={report}
        open={Boolean(report)}
        onOpenChange={(o) => !o && setReport(null)}
        emergencyContacts={emergencyContacts}
      />
    </OnlineOnlyPage>
  );
}

function CommentForm({ ctx, ideaId, parentId, onDone }: { ctx: Ctx; ideaId: string; parentId?: string; onDone?: () => void }) {
  const { exec, pending } = useAction();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(newKey);
  const id = `comment-${parentId ?? "new"}`;
  const submit = async () => {
    const b = body.trim();
    if (b.length < 2 || b.length > 1000) return setError("Write a comment of 2 to 1000 characters.");
    setError(null);
    await exec("comment", () => createCommentAction({ campId: ctx.campId, ideaId, body: b, parentId, key }), {
      success: (c) => (c.moderation === "pending_review" ? "Comment sent for review" : "Comment posted"),
      onOk: () => {
        setBody("");
        setKey(newKey());
        onDone?.();
      },
      onProblem: (p) => {
        setError(
          p.status === 429
            ? "You've posted several comments in a short time. Try again in 10 minutes."
            : (p.errors?.[0]?.message ?? p.detail ?? "Your comment wasn't posted. Try again."),
        );
        return true;
      },
    });
  };
  return (
    <Field
      data-invalid={Boolean(error)}
      className={parentId ? undefined : "sticky bottom-20 z-10 gap-3 rounded-card border bg-card p-4 shadow-card md:static"}
    >
      <FieldLabel htmlFor={id} className={parentId ? undefined : "font-semibold"}>
        {parentId ? "Your reply" : "Add a comment"}
      </FieldLabel>
      <Textarea
        id={id}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        placeholder={parentId ? "Write a reply" : "Share your thoughts on this idea"}
        aria-invalid={Boolean(error)}
        className="bg-background"
      />
      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button className="min-h-11" onClick={submit} disabled={pending}>
          {parentId ? "Post reply" : "Post comment"}
        </Button>
        {onDone ? (
          <Button variant="ghost" className="min-h-11" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </Field>
  );
}

function CommentItem({
  ctx,
  c,
  ideaId,
  canReply,
  onReport,
}: {
  ctx: Ctx;
  c: IdeaComment;
  ideaId: string;
  canReply?: boolean;
  onReport: () => void;
}) {
  const { exec, pending } = useAction();
  const [mode, setMode] = useState<"view" | "edit" | "reply">("view");
  const [body, setBody] = useState(c.body);
  const [error, setError] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const own = c.author.id === ctx.viewerId;
  if (c.deleted) return <p className="rounded-card border border-dashed p-3 text-sm text-muted-foreground">Comment deleted</p>;
  const save = async () => {
    const b = body.trim();
    if (b.length < 2 || b.length > 1000) return setError("Write a comment of 2 to 1000 characters.");
    await exec("edit", () => updateCommentAction({ campId: ctx.campId, commentId: c.id, body: b, version: c.version }), {
      success: "Comment updated",
      onOk: () => setMode("view"),
      onProblem: (p) => {
        setError(p.errors?.[0]?.message ?? p.detail ?? "Your change wasn't saved.");
        return true;
      },
    });
  };
  return (
    <div className="flex gap-3 rounded-card border bg-card p-4">
      <InitialsAvatar name={c.author.name} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-semibold">{c.author.name}</span>
          <DateText value={c.createdAt} format="relative" timeZone={ctx.timeZone} className="text-muted-foreground" />
          {c.editedAt ? <span className="text-muted-foreground">Edited</span> : null}
          {c.moderation === "pending_review" ? <Badge variant="outline">Waiting for review</Badge> : null}
          {c.moderation === "hidden" ? <Badge variant="outline">Hidden by a moderator</Badge> : null}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="-my-2 ms-auto size-11"
                  aria-label={`Actions for ${c.author.name}'s comment`}
                />
              }
            >
              <MoreVerticalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {c.permissions.canEdit ? <DropdownMenuItem onClick={() => setMode("edit")}>Edit</DropdownMenuItem> : null}
              {c.permissions.canDelete ? (
                <DropdownMenuItem variant="destructive" onClick={() => setDel(true)}>
                  Delete
                </DropdownMenuItem>
              ) : null}
              {!own ? <DropdownMenuItem onClick={onReport}>Report</DropdownMenuItem> : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {mode === "edit" ? (
          <Field data-invalid={Boolean(error)} className="mt-2">
            <FieldLabel htmlFor={`edit-${c.id}`}>Edit comment</FieldLabel>
            <Textarea id={`edit-${c.id}`} value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Your comment" />
            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex gap-2">
              <Button className="min-h-11" onClick={save} disabled={pending}>
                Save comment
              </Button>
              <Button variant="ghost" className="min-h-11" onClick={() => setMode("view")}>
                Cancel
              </Button>
            </div>
          </Field>
        ) : (
          <p className="mt-1 whitespace-pre-line text-sm">{c.body}</p>
        )}
        {canReply && mode === "view" ? (
          <Button variant="link" className="min-h-11 px-0" onClick={() => setMode("reply")}>
            Reply
          </Button>
        ) : null}
        {mode === "reply" ? (
          <div className="mt-2">
            <CommentForm ctx={ctx} ideaId={ideaId} parentId={c.id} onDone={() => setMode("view")} />
          </div>
        ) : null}
        <ConfirmDialog
          open={del}
          onOpenChange={setDel}
          title="Delete your comment?"
          description="It shows as “Comment deleted” so the thread stays readable."
          confirmLabel="Delete comment"
          tone="destructive"
          onConfirm={async () => {
            await exec("delete", () => deleteCommentAction({ campId: ctx.campId, commentId: c.id }), { success: "Comment deleted" });
          }}
        />
      </div>
    </div>
  );
}
