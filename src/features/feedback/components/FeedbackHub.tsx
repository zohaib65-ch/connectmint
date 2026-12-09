"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardListIcon, LightbulbIcon, PlusIcon, SearchXIcon, VoteIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { Pager } from "@/components/shared/data/Pager";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { PollCard } from "@/components/shared/feeds/PollCard";
import type { Poll } from "@/components/shared/feeds/types";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Field, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PlainSelect } from "@/features/bus/components/BusClient";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import type { EffectiveSettings, FeedbackPoll, IdeaSummary, SurveySummary } from "@/lib/api/domains/feedback/types";
import { draftKey, draftKeys, getDraft } from "@/lib/offline/survey-drafts";
import { FocusRefresh, OnlineOnlyPage, newKey } from "../../common/client";
import { votePollAction } from "../actions";
import { ideaStatusOptions, votingRulesText } from "../labels";
import { IdeaComposerDialog, IdeaRow } from "./FeedbackParts";

type Tab = "ideas" | "polls" | "surveys";
type Ctx = { campId: string; base: string; timeZone: string; viewerId: string };

/** Maps an API poll to the shared PollCard shape (counts hidden until the API returns them). */
export function toCardPoll(p: FeedbackPoll): Poll {
  return {
    id: p.id,
    question: p.question,
    options: p.options.map((o) => ({ id: o.id, label: o.label, votes: o.count ?? 0 })),
    multiple: p.multiple,
    maxChoices: p.maxChoices,
    anonymous: p.anonymous,
    allowChange: p.allowVoteChange,
    closesAt: p.closesAt,
    closed: p.status === "closed",
    myVotes: p.myVotes,
    totalVoters: p.totalVotes ?? 0,
  };
}

/** FBK-01: ideas, polls and surveys. */
export function FeedbackHub({
  ctx,
  tab,
  settings,
  ideas,
  polls,
  surveys,
  openPolls,
  todoSurveys,
  query,
}: {
  ctx: Ctx;
  tab: Tab;
  settings: EffectiveSettings;
  ideas: { items: IdeaSummary[]; total: number } | null;
  polls: { items: FeedbackPoll[] } | null;
  surveys: { items: SurveySummary[] } | null;
  openPolls: number;
  todoSurveys: number;
  query: { sort: "top" | "new"; page: number; pageSize: number; filtered: boolean };
}) {
  const [compose, setCompose] = useState(false);
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const href = (t: Tab) => `${ctx.base}/feedback${t === "ideas" ? "" : `?tab=${t}`}`;
  const submitButton = (
    <Button className="h-11" onClick={() => setCompose(true)}>
      <PlusIcon aria-hidden />
      Submit idea
    </Button>
  );
  return (
    <OnlineOnlyPage title="Feedback needs a connection" description="You're offline. Connect to see ideas, polls and surveys.">
      <FocusRefresh />
      <OfflineBanner message="You're offline. Connect to see ideas, polls and surveys." />
      <div className="flex flex-col gap-4">
        <div className="flex items-end gap-3">
          <NavTabs
            label="Feedback"
            active={tab}
            className="min-w-0 flex-1"
            tabs={[
              { id: "ideas", label: "Ideas", href: href("ideas") },
              { id: "polls", label: "Polls", href: href("polls"), count: openPolls || undefined },
              { id: "surveys", label: "Surveys", href: href("surveys"), count: todoSurveys || undefined },
            ]}
          />
          <div className="mb-1 hidden md:block">{submitButton}</div>
        </div>
        {tab === "ideas" && ideas ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <ToggleGroup
                className="gap-1 rounded-full border bg-card p-1 shadow-card"
                value={[query.sort]}
                onValueChange={(v) =>
                  v[0] && router.push(hrefWith(pathname, params, { sort: v[0] === "top" ? null : String(v[0]), page: null }))
                }
                aria-label="Sort ideas"
              >
                <ToggleGroupItem
                  value="top"
                  className="h-9 rounded-full px-5 font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary aria-pressed:hover:text-primary-foreground"
                >
                  Top
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="new"
                  className="h-9 rounded-full px-5 font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary aria-pressed:hover:text-primary-foreground"
                >
                  Newest
                </ToggleGroupItem>
              </ToggleGroup>
              <p className="text-sm text-muted-foreground">{votingRulesText(settings)}</p>
            </div>
            <DirectorySearch placeholder="Search ideas" label="Search ideas">
              <FilterSheet keys={["status", "category", "mine"]} title="Filter ideas">
                {(d, set) => (
                  <>
                    <PlainSelect
                      id="fi-status"
                      label="Status"
                      value={d.status ?? ""}
                      onChange={(v) => set("status", v)}
                      options={ideaStatusOptions}
                      placeholder="Any status"
                    />
                    {settings.categories.length ? (
                      <PlainSelect
                        id="fi-cat"
                        label="Category"
                        value={d.category ?? ""}
                        onChange={(v) => set("category", v)}
                        options={settings.categories.map((x) => ({ value: x, label: x }))}
                        placeholder="Any category"
                      />
                    ) : null}
                    <Field orientation="horizontal">
                      <Switch id="fi-mine" checked={d.mine === "1"} onCheckedChange={(on) => set("mine", on ? "1" : "")} />
                      <FieldLabel htmlFor="fi-mine">My ideas</FieldLabel>
                    </Field>
                  </>
                )}
              </FilterSheet>
            </DirectorySearch>
            {ideas.items.length ? (
              <>
                <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {ideas.items.map((i) => (
                    <IdeaRow key={i.id} i={i} campId={ctx.campId} base={ctx.base} timeZone={ctx.timeZone} voteType={settings.voteType} />
                  ))}
                </ul>
                <Pager page={query.page} pageSize={query.pageSize} total={ideas.total} />
              </>
            ) : query.filtered ? (
              <EmptyState
                icon={SearchXIcon}
                title="No ideas match these filters"
                description="Try a different search or fewer filters."
                action={
                  <ButtonLink href={`${ctx.base}/feedback`} variant="outline">
                    Clear filters
                  </ButtonLink>
                }
              />
            ) : (
              <EmptyState
                icon={LightbulbIcon}
                title="Ideas from residents show here"
                description="No one has posted an idea yet. Share the first one."
                action={submitButton}
              />
            )}
            <div className="sticky bottom-20 z-10 md:hidden [&>button]:w-full">{submitButton}</div>
          </>
        ) : null}
        {tab === "polls" && polls ? <Polls ctx={ctx} items={polls.items} /> : null}
        {tab === "surveys" && surveys ? <Surveys ctx={ctx} items={surveys.items} /> : null}
      </div>
      {compose ? <IdeaComposerDialog campId={ctx.campId} base={ctx.base} settings={settings} onClose={() => setCompose(false)} /> : null}
    </OnlineOnlyPage>
  );
}

function Polls({ ctx, items }: { ctx: Ctx; items: FeedbackPoll[] }) {
  const router = useRouter();
  if (!items.length) return <EmptyState icon={VoteIcon} title="Camp polls show here" description="There are no polls for you right now." />;
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      {items.map((p) => (
        <PollCard
          key={`${p.id}-${p.version}`}
          poll={toCardPoll(p)}
          timeZone={ctx.timeZone}
          onVote={async (optionIds) => {
            const r = await votePollAction({ campId: ctx.campId, pollId: p.id, optionIds, key: newKey() });
            if (r.ok) toast.add({ title: p.myVotes.length ? "Vote changed" : "Vote recorded", type: "success" });
            else toast.add({ title: r.problem.detail ?? "Your vote wasn't saved. Try again.", type: "error" });
            router.refresh();
          }}
        />
      ))}
    </div>
  );
}

function Surveys({ ctx, items }: { ctx: Ctx; items: SurveySummary[] }) {
  const [answered, setAnswered] = useState<Record<string, number>>({});
  useEffect(() => {
    let live = true;
    draftKeys().then(async (keys) => {
      const next: Record<string, number> = {};
      for (const s of items) {
        const k = draftKey(ctx.viewerId, ctx.campId, s.id);
        if (keys.includes(k)) next[s.id] = Object.keys((await getDraft(k))?.answers ?? {}).length;
      }
      if (live) setAnswered(next);
    });
    return () => {
      live = false;
    };
  }, [items, ctx.viewerId, ctx.campId]);
  if (!items.length)
    return <EmptyState icon={ClipboardListIcon} title="Surveys show here" description="There are no surveys for you right now." />;
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((s) => {
        const done = s.myStatus === "submitted";
        const closed = s.status === "closed";
        const n = done ? s.questionCount : Math.min(answered[s.id] ?? 0, s.questionCount);
        const started = s.id in answered;
        const badge = done ? (
          <StatusBadge status="submitted" label="Submitted" size="sm" />
        ) : closed ? (
          <StatusBadge status="closed" label="Closed" size="sm" />
        ) : started ? (
          <StatusBadge status="draft" label="In progress" size="sm" />
        ) : (
          <StatusBadge status="not_started" label="Not started" size="sm" />
        );
        const href = `${ctx.base}/feedback/surveys/${s.id}`;
        return (
          <li key={s.id} className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                <ClipboardListIcon aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.title}</p>
                <p className="text-sm text-muted-foreground">
                  {closed ? "Closed " : "Closes "}
                  <DateText value={s.closesAt} format="date" timeZone={ctx.timeZone} /> · About {s.estimatedMinutes}{" "}
                  {s.estimatedMinutes === 1 ? "minute" : "minutes"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {badge}
              {s.anonymous ? <Badge variant="outline">Anonymous</Badge> : null}
            </div>
            <div className="space-y-1">
              <Progress
                value={s.questionCount ? (n / s.questionCount) * 100 : 0}
                aria-label={`${n} of ${s.questionCount} questions answered`}
              />
              <p className="text-xs text-muted-foreground tabular-nums">
                {n} of {s.questionCount} questions answered
              </p>
            </div>
            <ButtonLink href={href} variant={done || closed ? "outline" : "default"} className="mt-auto h-11 w-full">
              {done || closed ? "View survey" : started ? "Continue" : "Start"}
            </ButtonLink>
          </li>
        );
      })}
    </ul>
  );
}
