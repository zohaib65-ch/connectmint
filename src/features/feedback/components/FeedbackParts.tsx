"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { ChevronDownIcon, ChevronUpIcon, MessageSquareIcon } from "lucide-react";
import { z } from "zod";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { EffectiveSettings, Idea, IdeaSummary, VoteValue } from "@/lib/api/domains/feedback/types";

import { DialogShell, Unmapped, newKey, useAction, useDialogForm } from "../../common/client";
import { createIdeaAction, similarIdeasAction, updateIdeaAction, voteIdeaAction } from "../actions";
import { ideaStatus } from "../labels";

type VoteState = { count: number; mine: VoteValue | null };

/** Up (and down when enabled) with the count. Optimistic; a 409 rolls back and toasts the server's reason. */
export function VoteControl({
  campId,
  ideaId,
  count,
  mine,
  blockedReason,
  voteType,
  title,
}: {
  campId: string;
  ideaId: string;
  count: number;
  mine: VoteValue | null;
  blockedReason?: string;
  voteType: EffectiveSettings["voteType"];
  title: string;
}) {
  const router = useRouter();
  const [base, setBase] = useState<VoteState & { from: VoteState }>({ count, mine, from: { count, mine } });
  if (base.from.count !== count || base.from.mine !== mine) setBase({ count, mine, from: { count, mine } });
  const [state, apply] = useOptimistic<VoteState, VoteValue | null>(base, (s: VoteState, next: VoteValue | null) => {
    const delta = (v: VoteValue | null) => (v === "up" ? 1 : v === "down" ? -1 : 0);
    return { count: s.count - delta(s.mine) + delta(next), mine: next };
  });
  const [pending, start] = useTransition();
  // A blocked control still lets the voter remove their own vote when the reason is the vote limit.
  const disabled = Boolean(blockedReason) && !(state.mine && blockedReason?.startsWith("You've used"));
  const press = (value: VoteValue) => {
    const next = state.mine === value ? null : value;
    start(async () => {
      apply(next);
      const r = await voteIdeaAction({ campId, ideaId, value: next, key: newKey() });
      if (r.ok) {
        setBase({ count: r.data.voteCount, mine: r.data.myVote, from: base.from });
        router.refresh();
      } else toast.add({ title: r.problem.detail ?? "Your vote wasn't saved. Try again.", type: "error" });
    });
  };
  const button = (value: VoteValue) => {
    const on = state.mine === value;
    const Icon = value === "up" ? ChevronUpIcon : ChevronDownIcon;
    const label = on
      ? `Remove ${value === "up" ? "upvote" : "downvote"} from ${title}`
      : `${value === "up" ? "Upvote" : "Downvote"} ${title}`;
    const big = value === "up";
    const b = (
      <Button
        variant={on ? "default" : "outline"}
        className={big ? "h-16 w-14 flex-col gap-0 rounded-card px-0" : "size-11 rounded-card"}
        aria-pressed={on}
        aria-label={label}
        disabled={disabled || pending}
        onClick={() => press(value)}
      >
        <Icon aria-hidden className="size-5" />
        {big ? (
          <span className="text-base font-semibold tabular-nums" aria-live="polite">
            {state.count}
          </span>
        ) : null}
      </Button>
    );
    return blockedReason ? (
      <Tooltip>
        <TooltipTrigger render={<span tabIndex={0} />}>{b}</TooltipTrigger>
        <TooltipContent>{blockedReason}</TooltipContent>
      </Tooltip>
    ) : (
      b
    );
  };
  return (
    <div className="flex w-14 shrink-0 flex-col items-center gap-1.5">
      {button("up")}
      <span className="sr-only" aria-live="polite">{`${state.count} votes`}</span>
      {voteType === "up_down" ? button("down") : null}
    </div>
  );
}

/** FBK-01 card: big vote button left, title, excerpt, status, comments and author. */
export function IdeaRow({
  i,
  campId,
  base,
  timeZone,
  voteType,
}: {
  i: IdeaSummary;
  campId: string;
  base: string;
  timeZone: string;
  voteType: EffectiveSettings["voteType"];
}) {
  const s = ideaStatus[i.status];
  return (
    <li className="flex items-start gap-4 rounded-card border bg-card p-4 shadow-card">
      {i.status !== "merged" ? (
        <VoteControl
          campId={campId}
          ideaId={i.id}
          count={i.voteCount}
          mine={i.myVote}
          blockedReason={i.voteBlockedReason}
          voteType={voteType}
          title={i.title}
        />
      ) : (
        <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-card bg-muted text-sm font-semibold tabular-nums">
          {i.voteCount}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <Link href={`${base}/feedback/ideas/${i.id}`} className="block font-semibold underline-offset-4 hover:underline">
          {i.title}
        </Link>
        <p className="line-clamp-2 text-sm text-muted-foreground">{i.excerpt}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
          <StatusBadge status={s.status} label={s.label} size="sm" />
          {i.moderation === "pending_review" ? <Badge variant="outline">Waiting for review</Badge> : null}
          {i.moderation === "hidden" ? <Badge variant="outline">Hidden by a moderator</Badge> : null}
          {i.category ? <Badge variant="secondary">{i.category}</Badge> : null}
          <span className="inline-flex items-center gap-1 tabular-nums">
            <MessageSquareIcon aria-hidden className="size-4" />
            {i.commentCount} <span className="sr-only">comments</span>
          </span>
          <span>
            {i.author.name} · <DateText value={i.createdAt} format="date" timeZone={timeZone} />
          </span>
        </div>
      </div>
    </li>
  );
}

type Similar = { id: string; title: string; status: IdeaSummary["status"]; voteCount: number };

function SimilarIdeas({ items, base, heading }: { items: Similar[]; base: string; heading: string }) {
  if (!items.length) return null;
  return (
    <section aria-label={heading} className="flex flex-col gap-2">
      <p className="text-sm font-medium">{heading}</p>
      <ItemGroup className="gap-2">
        {items.map((s) => (
          <Item key={s.id} variant="outline" size="sm">
            <ItemContent className="min-w-0">
              <ItemTitle className="flex-wrap">
                {s.title}
                <StatusBadge status={ideaStatus[s.status].status} label={ideaStatus[s.status].label} size="sm" />
              </ItemTitle>
              <ItemDescription className="tabular-nums">{s.voteCount} votes</ItemDescription>
            </ItemContent>
            <Link href={`${base}/feedback/ideas/${s.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Open and vote
            </Link>
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
}

/** Submit or edit an idea, with live similar ideas and the 409 duplicate step. */
export function IdeaComposerDialog({
  campId,
  base,
  settings,
  idea,
  onClose,
}: {
  campId: string;
  base: string;
  settings: EffectiveSettings;
  idea?: Idea;
  onClose: () => void;
}) {
  const router = useRouter();
  const { exec, pending } = useAction();
  const [key] = useState(newKey);
  const [similar, setSimilar] = useState<Similar[]>([]);
  const [duplicates, setDuplicates] = useState<Similar[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const cats = settings.categories;
  const schema = z.object({
    title: z
      .string()
      .trim()
      .min(8, "Give your idea a title of 8 to 120 characters.")
      .max(120, "Give your idea a title of 8 to 120 characters."),
    description: z
      .string()
      .trim()
      .min(20, "Describe your idea in 20 to 2000 characters.")
      .max(2000, "Describe your idea in 20 to 2000 characters."),
    category: cats.length ? z.string().min(1, "Pick a category.") : z.string(),
  });
  type V = z.infer<typeof schema>;
  const { formId, form, alert, fail, c } = useDialogForm<V>(schema, {
    title: idea?.title ?? "",
    description: idea?.description ?? "",
    category: idea?.category ?? "",
  });
  const title = form.watch("title");
  useEffect(() => {
    const t = setTimeout(async () => {
      if (idea || title.trim().length < 3) return setSimilar([]);
      const r = await similarIdeasAction({ campId, q: title.trim() });
      if (r.ok) setSimilar(r.data.items);
    }, 400);
    return () => clearTimeout(t);
  }, [title, campId, idea]);

  const send = async (v: V, notDuplicateOf?: string[]) => {
    setNotice(null);
    if (idea) {
      await exec(
        "edit",
        () => updateIdeaAction({ campId, ideaId: idea.id, version: idea.version, ...v, category: v.category || undefined }),
        {
          success: "Idea updated",
          onOk: onClose,
          onProblem: (p) => {
            if (p.code === "not_editable" || p.status === 412) {
              setNotice(p.detail ?? "This idea changed. Reload and try again.");
              return true;
            }
            fail(p);
            return true;
          },
        },
      );
      return;
    }
    await exec(
      "create",
      () => createIdeaAction({ campId, key: notDuplicateOf ? newKey() : key, ...v, category: v.category || undefined, notDuplicateOf }),
      {
        success: (d) => (d.moderation === "pending_review" ? "Idea sent for review" : "Idea posted"),
        onOk: (d) => {
          onClose();
          router.push(`${base}/feedback/ideas/${d.id}`);
        },
        onProblem: (p) => {
          if (p.code === "duplicate") {
            setDuplicates((p.current as { candidates?: Similar[] } | undefined)?.candidates ?? []);
            return true;
          }
          if (p.status === 429) {
            setNotice("You've posted several ideas in a short time. Try again in 10 minutes.");
            return true;
          }
          fail(p);
          return true;
        },
      },
    );
  };
  const submit = form.handleSubmit((v) => send(v));

  return (
    <DialogShell
      title={idea ? "Edit idea" : "Submit an idea"}
      description={idea ? undefined : "Ideas are shared with everyone in camp."}
      onClose={onClose}
      formId={formId}
      pending={pending}
      submitLabel={idea ? "Save idea" : "Post idea"}
    >
      <form id={formId} onSubmit={submit} noValidate>
        <FieldGroup>
          {notice ? (
            <Alert className="bg-attention-soft">
              <AlertDescription className="text-foreground">{notice}</AlertDescription>
            </Alert>
          ) : null}
          <Unmapped text={alert} />
          {duplicates ? (
            <Alert className="bg-info-soft">
              <AlertTitle>This looks like an idea that&apos;s already posted.</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 text-foreground">
                <SimilarIdeas items={duplicates} base={base} heading="Vote for one of these instead, or post yours if it's different." />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 self-start"
                  disabled={pending}
                  onClick={form.handleSubmit((v) =>
                    send(
                      v,
                      duplicates.map((d) => d.id),
                    ),
                  )}
                >
                  My idea is different
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}
          <TextField name="title" control={c} label="Title" placeholder="For example: Shade over the bus stop" />
          {!duplicates ? <SimilarIdeas items={similar} base={base} heading="Similar ideas already posted" /> : null}
          <TextareaField
            name="description"
            control={c}
            label="Description"
            rows={5}
            placeholder="What's the problem, and what would you like to change?"
          />
          {cats.length ? (
            <SelectField
              name="category"
              control={c}
              label="Category"
              options={cats.map((x) => ({ value: x, label: x }))}
              placeholder="Choose a category"
            />
          ) : null}
        </FieldGroup>
      </form>
    </DialogShell>
  );
}

export const voteHint = (s: EffectiveSettings) =>
  s.maxOpenVotes === null ? null : `You have ${s.votesRemaining ?? 0} of ${s.maxOpenVotes} votes left.`;
