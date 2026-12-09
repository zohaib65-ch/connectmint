"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useWatch } from "react-hook-form";
import { z } from "zod";
import { LightbulbIcon, ListChecksIcon, MoreHorizontalIcon, PlusIcon, Trash2Icon, VoteIcon } from "lucide-react";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { ComboboxField, RadioCardField, ToggleGroupField } from "@/components/forms/fields-choice";
import { SelectField, SwitchField, TextField, TextareaField } from "@/components/forms/fields";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { DatePicker } from "@/components/forms/fields-advanced";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldError, FieldLegend, FieldSet } from "@/components/ui/field";
import { PlainSelect } from "@/features/bus/components/BusClient";
import type { AudienceOption, FeedbackManageSettings, ManagedIdea, ManagedPoll, ManagedSurvey } from "@/lib/api/domains/feedback/types";
import { zonedToUtc } from "@/lib/format/date";
import { FilterField } from "../../common/FilterField";
import { DialogShell, OnlineOnlyPage, Unmapped, newKey, useAction, useDialogForm } from "../../common/client";
import { ideaStatus } from "../labels";
import { changeIdeaStatusAction, closePollAction, createPollAction, mergeIdeaAction, saveFeedbackSettingsAction } from "../manage-actions";
import { SurveyManager } from "./SurveyManager";

export type ManageCtx = { campId: string; base: string; timeZone: string };
type Tab = "ideas" | "polls" | "surveys" | "settings";

const SETTABLE = ["open", "under_review", "planned", "in_progress", "done", "declined"] as const;
const pollStatus: Record<ManagedPoll["status"], { status: "scheduled" | "open" | "closed"; label: string }> = {
  scheduled: { status: "scheduled", label: "Scheduled" },
  open: { status: "open", label: "Open" },
  closed: { status: "closed", label: "Closed" },
};

/** FBK-04 Manage feedback: Ideas, Polls, Surveys (with the FBK-05 builder folded in) and Settings tabs. */
export function FeedbackManage({
  ctx,
  tab,
  settings,
  ideas,
  mergeTargets,
  polls,
  surveys,
  audiences,
  query,
}: {
  ctx: ManageCtx;
  tab: Tab;
  settings: FeedbackManageSettings;
  ideas: { items: ManagedIdea[]; total: number } | null;
  mergeTargets: { id: string; title: string }[];
  polls: { items: ManagedPoll[] } | null;
  surveys: { items: ManagedSurvey[] } | null;
  audiences: AudienceOption[];
  query: { page: number; pageSize: number; filtered: boolean };
}) {
  const href = (t: Tab) => `${ctx.base}/feedback/manage${t === "ideas" ? "" : `?tab=${t}`}`;
  return (
    <OnlineOnlyPage title="Managing feedback needs a connection" description="You're offline. Connect to manage feedback.">
      <OfflineBanner message="You're offline. Connect to manage feedback." />
      <div className="flex flex-col gap-4">
        <NavTabs
          label="Manage feedback"
          scroll
          active={tab}
          tabs={[
            { id: "ideas", label: "Ideas", href: href("ideas") },
            { id: "polls", label: "Polls", href: href("polls") },
            { id: "surveys", label: "Surveys", href: href("surveys") },
            { id: "settings", label: "Settings", href: href("settings") },
          ]}
        />
        {tab === "ideas" && ideas ? <IdeasTab ctx={ctx} ideas={ideas} categories={settings.categories} mergeTargets={mergeTargets} query={query} /> : null}
        {tab === "polls" && polls ? <PollsTab ctx={ctx} items={polls.items} audiences={audiences} /> : null}
        {tab === "surveys" && surveys ? <SurveyManager ctx={ctx} items={surveys.items} audiences={audiences} /> : null}
        {tab === "settings" ? <SettingsForm key={settings.version} ctx={ctx} settings={settings} /> : null}
      </div>
    </OnlineOnlyPage>
  );
}

// ---- Ideas ----

function IdeasTab({ ctx, ideas, categories, mergeTargets, query }: { ctx: ManageCtx; ideas: { items: ManagedIdea[]; total: number }; categories: string[]; mergeTargets: { id: string; title: string }[]; query: { page: number; pageSize: number; filtered: boolean } }) {
  const [status, setStatus] = useState<ManagedIdea | null>(null);
  const [merge, setMerge] = useState<ManagedIdea | null>(null);
  const menu = (i: ManagedIdea) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${i.title}`} />}>
        <MoreHorizontalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={i.status === "merged"} onClick={() => setStatus(i)}>
          Change status
        </DropdownMenuItem>
        <DropdownMenuItem disabled={i.status === "merged"} onClick={() => setMerge(i)}>
          Merge
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const title = (i: ManagedIdea) => (
    <Link href={`${ctx.base}/feedback/ideas/${i.id}`} className="font-medium underline-offset-4 hover:underline">
      {i.title}
    </Link>
  );
  const badge = (i: ManagedIdea) => <StatusBadge status={ideaStatus[i.status].status} label={ideaStatus[i.status].label} size="sm" />;
  const columns: DataColumn<ManagedIdea>[] = [
    { id: "title", header: "Title", cell: title },
    { id: "status", header: "Status", cell: badge },
    { id: "votes", header: "Votes", align: "end", cell: (i) => <span className="tabular-nums">{i.voteCount}</span> },
    { id: "comments", header: "Comments", align: "end", hideOnMobile: true, cell: (i) => <span className="tabular-nums">{i.commentCount}</span> },
    { id: "author", header: "Author", hideOnMobile: true, cell: (i) => i.author.name },
    { id: "posted", header: "Posted", hideOnMobile: true, cell: (i) => <DateText value={i.createdAt} format="date" timeZone={ctx.timeZone} /> },
    { id: "updated", header: "Last update", hideOnMobile: true, cell: (i) => <DateText value={i.updatedAt} format="date" timeZone={ctx.timeZone} /> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: menu },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <FilterSheet keys={["status", "category", "from", "to", "sort"]} title="Filter ideas" validate={(d) => (d.from && d.to && d.to < d.from ? { to: "Pick an end date on or after the start date." } : ({} as Record<string, string>))}>
          {(d, set, errors) => (
            <>
              <PlainSelect id="fm-sort" label="Sort by" value={d.sort ?? "votes"} onChange={(v) => set("sort", v === "votes" ? "" : v)} options={[{ value: "votes", label: "Most votes" }, { value: "new", label: "Newest" }]} />
              <PlainSelect id="fm-status" label="Status" value={d.status ?? ""} onChange={(v) => set("status", v)} options={Object.entries(ideaStatus).map(([value, s]) => ({ value, label: s.label }))} placeholder="Any status" />
              {categories.length ? <PlainSelect id="fm-cat" label="Category" value={d.category ?? ""} onChange={(v) => set("category", v)} options={categories.map((c) => ({ value: c, label: c }))} placeholder="Any category" /> : null}
              <FilterField id="fm-from" label="Posted from">
                <DatePicker id="fm-from" value={d.from} onChange={(v) => set("from", v)} clearable />
              </FilterField>
              <FilterField id="fm-to" label="Posted to" error={errors.to}>
                <DatePicker id="fm-to" value={d.to} onChange={(v) => set("to", v)} clearable />
              </FilterField>
            </>
          )}
        </FilterSheet>
      </div>
      <DataTable
        caption="Ideas"
        columns={columns}
        rows={ideas.items}
        getRowId={(i) => i.id}
        page={query.page}
        pageSize={query.pageSize}
        total={ideas.total}
        mobileRow={(i) => (
          <div className="flex w-full items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              {title(i)}
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {badge(i)}
                <span className="tabular-nums">{i.voteCount} votes</span>
                <span>· {i.author.name}</span>
              </div>
            </div>
            {menu(i)}
          </div>
        )}
        empty={
          query.filtered ? (
            <EmptyState icon={LightbulbIcon} title="No ideas match these filters" description="Change or clear the filters." />
          ) : (
            <EmptyState icon={LightbulbIcon} title="Ideas show here" description="Residents' ideas show here. None have been posted yet." />
          )
        }
      />
      {status ? <StatusChangeDialog ctx={ctx} idea={status} onClose={() => setStatus(null)} /> : null}
      {merge ? <MergeDialog ctx={ctx} idea={merge} targets={mergeTargets.filter((t) => t.id !== merge.id)} onClose={() => setMerge(null)} /> : null}
    </div>
  );
}

function StatusChangeDialog({ ctx, idea, onClose }: { ctx: ManageCtx; idea: ManagedIdea; onClose: () => void }) {
  const { exec, pending } = useAction();
  const schema = z.object({
    status: z.string().refine((v) => v && v !== idea.status, "Pick a new status."),
    comment: z.string().trim().min(10, "Explain the update to residents in 10 to 1000 characters.").max(1000, "Explain the update to residents in 10 to 1000 characters."),
  });
  type V = z.infer<typeof schema>;
  const { formId, form, alert, setAlert, fail, c } = useDialogForm<V>(schema, { status: "", comment: "" });
  const picked = useWatch({ control: form.control, name: "status" });
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    await exec("status", () => changeIdeaStatusAction({ campId: ctx.campId, ideaId: idea.id, status: v.status, comment: v.comment, version: idea.version }), {
      success: "Status updated",
      onOk: onClose,
      onProblem: (p) => {
        if (p.status === 412 || p.code === "already_merged") {
          setAlert(p.detail ?? "This idea changed. We loaded the latest version.");
          return true;
        }
        fail(p);
        return true;
      },
    });
  });
  return (
    <DialogShell title="Change status" description={idea.title} onClose={onClose} formId={formId} pending={pending} submitLabel="Update status">
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <SelectField name="status" control={c} label="Status" options={SETTABLE.filter((s) => s !== idea.status).map((s) => ({ value: s, label: ideaStatus[s].label }))} />
        <TextareaField name="comment" control={c} label={picked === "declined" ? "Reason (shown to residents)" : "Public comment"} rows={4} description="Residents see this on the idea." />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

function MergeDialog({ ctx, idea, targets, onClose }: { ctx: ManageCtx; idea: ManagedIdea; targets: { id: string; title: string }[]; onClose: () => void }) {
  const { exec, pending } = useAction();
  const [confirm, setConfirm] = useState<{ targetIdeaId: string; comment: string } | null>(null);
  const schema = z.object({
    targetIdeaId: z.string().min(1, "Pick the idea to merge into."),
    comment: z.string().trim().min(10, "Explain the update to residents in 10 to 1000 characters.").max(1000, "Explain the update to residents in 10 to 1000 characters."),
  });
  type V = z.infer<typeof schema>;
  const { formId, form, alert, setAlert, fail, c } = useDialogForm<V>(schema, { targetIdeaId: "", comment: "" });
  const target = targets.find((t) => t.id === confirm?.targetIdeaId);
  return (
    <>
      <DialogShell title="Merge idea" description={idea.title} onClose={onClose} formId={formId} pending={pending} submitLabel="Merge ideas">
        <form id={formId} onSubmit={form.handleSubmit((v) => setConfirm(v))} className="flex flex-col gap-4" noValidate>
          <ComboboxField name="targetIdeaId" control={c} label="Merge into" options={targets.map((t) => ({ value: t.id, label: t.title }))} placeholder="Search open ideas" emptyText="No open ideas match" />
          <TextareaField name="comment" control={c} label="Public comment" rows={3} description="Residents see this on both ideas." />
          <Unmapped text={alert} />
        </form>
      </DialogShell>
      {confirm ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirm(null)}
          title={`Merge ${idea.title} into ${target?.title ?? "the other idea"}?`}
          description={`Votes move to ${target?.title ?? "the other idea"} and ${idea.title} stops taking votes.`}
          confirmLabel="Merge ideas"
          onConfirm={async () => {
            setAlert(null);
            const r = await exec("merge", () => mergeIdeaAction({ campId: ctx.campId, ideaId: idea.id, ...confirm, version: idea.version }), {
              success: "Ideas merged",
              onOk: onClose,
              onProblem: (p) => {
                if (p.status === 412 || p.status === 409) {
                  setAlert(p.detail ?? "This idea changed. We loaded the latest version.");
                  return true;
                }
                fail(p);
                return true;
              },
            });
            setConfirm(null);
            return r.ok;
          }}
        />
      ) : null}
    </>
  );
}

// ---- Polls ----

function PollsTab({ ctx, items, audiences }: { ctx: ManageCtx; items: ManagedPoll[]; audiences: AudienceOption[] }) {
  const [create, setCreate] = useState(false);
  const [close, setClose] = useState<ManagedPoll | null>(null);
  const { exec } = useAction();
  const createButton = (
    <Button className="min-h-11" onClick={() => setCreate(true)}>
      <PlusIcon aria-hidden /> Create poll
    </Button>
  );
  const badge = (p: ManagedPoll) => <StatusBadge status={pollStatus[p.status].status} label={pollStatus[p.status].label} size="sm" />;
  const closeButton = (p: ManagedPoll) =>
    p.status === "closed" ? null : (
      <Button variant="outline" size="sm" className="min-h-11" onClick={() => setClose(p)}>
        Close poll
      </Button>
    );
  const columns: DataColumn<ManagedPoll>[] = [
    { id: "question", header: "Question", cell: (p) => <span className="font-medium">{p.question}</span> },
    { id: "status", header: "Status", cell: badge },
    { id: "votes", header: "Votes", align: "end", cell: (p) => <span className="tabular-nums">{p.totalVotes}</span> },
    { id: "closes", header: "Closes", cell: (p) => <DateText value={p.closesAt} format="datetime" timeZone={ctx.timeZone} /> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: closeButton },
  ];
  return (
    <div className="flex flex-col gap-3">
      {items.length ? <div className="flex justify-end">{createButton}</div> : null}
      <DataTable
        caption="Polls"
        columns={columns}
        rows={items}
        getRowId={(p) => p.id}
        mobileRow={(p) => (
          <div className="flex w-full flex-col gap-2">
            <span className="font-medium">{p.question}</span>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {badge(p)}
              <span className="tabular-nums">{p.totalVotes} votes</span>
              <span>
                · Closes <DateText value={p.closesAt} format="datetime" timeZone={ctx.timeZone} />
              </span>
            </div>
            {closeButton(p)}
          </div>
        )}
        empty={<EmptyState icon={VoteIcon} title="Polls show here" description="Polls show here. Create one to ask residents a quick question." action={createButton} />}
      />
      {create ? <PollBuilderDialog ctx={ctx} audiences={audiences} onClose={() => setCreate(false)} /> : null}
      {close ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setClose(null)}
          title="Close this poll now?"
          description="No more votes are accepted."
          confirmLabel="Close poll"
          tone="destructive"
          onConfirm={async () => {
            await exec("close", () => closePollAction({ campId: ctx.campId, pollId: close.id, version: close.version }), { success: "Poll closed" });
            setClose(null);
          }}
        />
      ) : null}
    </div>
  );
}

const pollSchema = z
  .object({
    question: z.string().trim().min(5, "Write a question of 5 to 200 characters.").max(200, "Write a question of 5 to 200 characters."),
    options: z.array(z.object({ label: z.string().trim().min(1, "Each option needs text, up to 80 characters.").max(80, "Each option needs text, up to 80 characters.") })).min(2, "Add between 2 and 10 options.").max(10, "Add between 2 and 10 options."),
    multiple: z.boolean(),
    maxChoices: z.string(),
    anonymous: z.boolean(),
    allowVoteChange: z.boolean(),
    resultsVisibility: z.string().min(1, "Choose when results are shown."),
    audience: z.array(z.string()).min(1, "Choose who can vote."),
    opensDate: z.string(),
    opensTime: z.string(),
    closesDate: z.string().min(1, "The poll must close after it opens."),
    closesTime: z.string().min(1, "The poll must close after it opens."),
  })
  .superRefine((v, ctx) => {
    const labels = v.options.map((o) => o.label.trim().toLowerCase());
    if (new Set(labels).size !== labels.length) ctx.addIssue({ code: "custom", path: ["options"], message: "Options must be different." });
    if (v.multiple && (!v.maxChoices || Number(v.maxChoices) < 2 || Number(v.maxChoices) > v.options.length)) ctx.addIssue({ code: "custom", path: ["maxChoices"], message: "Pick how many options people can choose." });
  });

function PollBuilderDialog({ ctx, audiences, onClose }: { ctx: ManageCtx; audiences: AudienceOption[]; onClose: () => void }) {
  const { exec, pending } = useAction();
  const [key] = useState(newKey);
  type V = z.infer<typeof pollSchema>;
  const { formId, form, alert, setAlert, fail, c } = useDialogForm<V>(pollSchema, {
    question: "",
    options: [{ label: "" }, { label: "" }],
    multiple: false,
    maxChoices: "",
    anonymous: true,
    allowVoteChange: true,
    resultsVisibility: "after_vote",
    audience: ["all"],
    opensDate: "",
    opensTime: "",
    closesDate: "",
    closesTime: "18:00",
  });
  const options = useFieldArray({ control: form.control, name: "options" });
  const multiple = useWatch({ control: form.control, name: "multiple" });
  const count = useWatch({ control: form.control, name: "options" }).length;
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const opensAt = v.opensDate ? zonedToUtc(v.opensDate, v.opensTime || "00:00", ctx.timeZone) : undefined;
    const closesAt = zonedToUtc(v.closesDate, v.closesTime, ctx.timeZone);
    if (closesAt <= (opensAt ?? new Date().toISOString())) {
      form.setError("closesDate", { message: "The poll must close after it opens." });
      return;
    }
    const poll = { question: v.question.trim(), options: v.options.map((o) => o.label.trim()), multiple: v.multiple, maxChoices: v.multiple ? Number(v.maxChoices) : undefined, anonymous: v.anonymous, allowVoteChange: v.allowVoteChange, resultsVisibility: v.resultsVisibility as "always", audience: v.audience, opensAt, closesAt };
    await exec("poll", () => createPollAction({ campId: ctx.campId, key, poll }), {
      success: (d) => (d.status === "scheduled" ? "Poll scheduled" : "Poll created"),
      onOk: onClose,
      onProblem: (p) => {
        fail({ ...p, errors: p.errors?.map((e) => (e.field === "closesAt" ? { ...e, field: "closesDate" } : e)) });
        return true;
      },
    });
  });
  const optionsError = form.formState.errors.options;
  return (
    <DialogShell title="Create poll" description="The poll opens at its start time. Residents vote from the Feedback page." onClose={onClose} formId={formId} pending={pending} submitLabel="Create poll">
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField name="question" control={c} label="Poll question" />
        <FieldSet>
          <FieldLegend variant="label">Options</FieldLegend>
          {options.fields.map((f, i) => (
            <div key={f.id} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField name={`options.${i}.label`} control={c} label={`Option ${i + 1}`} />
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove option ${i + 1}`} disabled={options.fields.length <= 2} onClick={() => options.remove(i)}>
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          ))}
          {optionsError?.message || optionsError?.root?.message ? <FieldError>{optionsError.message ?? optionsError.root?.message}</FieldError> : null}
          <Button type="button" variant="outline" className="min-h-11 self-start" disabled={options.fields.length >= 10} onClick={() => options.append({ label: "" })}>
            <PlusIcon aria-hidden /> Add option
          </Button>
        </FieldSet>
        <SwitchField name="multiple" control={c} label="Multiple choice" />
        {multiple ? <SelectField name="maxChoices" control={c} label="Max choices" options={Array.from({ length: Math.max(0, count - 1) }, (_, k) => ({ value: String(k + 2), label: `Up to ${k + 2}` }))} /> : null}
        <SwitchField name="anonymous" control={c} label="Anonymous" description="Can't be changed after the first vote." />
        <SwitchField name="allowVoteChange" control={c} label="Allow changing votes" />
        <RadioCardField
          name="resultsVisibility"
          control={c}
          label="Show results"
          options={[
            { value: "always", title: "Always" },
            { value: "after_vote", title: "After voting" },
            { value: "after_close", title: "After the poll closes" },
          ]}
        />
        <ComboboxField name="audience" control={c} label="Audience" multiple options={audiences.map((a) => ({ value: a.value, label: `${a.label} (${a.memberCount})` }))} placeholder="Search groups" />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField name="opensDate" control={c} label="Opens (optional)" description="Leave blank to open now." />
          <TimeField name="opensTime" control={c} label="Opens at" />
          <DateField name="closesDate" control={c} label="Closes" />
          <TimeField name="closesTime" control={c} label="Closes at" />
        </div>
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

// ---- Settings ----

const STATUS_TOGGLES = [
  { value: "planned", label: "Planned" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
  { value: "declined", label: "Declined" },
];
const MODERATION = [
  { value: "post_then_review", title: "Publish straight away" },
  { value: "review_first", title: "Review before publishing" },
];

const settingsSchema = z
  .object({
    voteType: z.string().min(1, "Choose a vote type."),
    unit: z.string().min(1, "Choose who a vote belongs to."),
    maxOpenVotes: z.string().trim().refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 100), "Enter 1 to 100, or leave blank for unlimited."),
    allowVoteChange: z.boolean(),
    allowSelfVote: z.boolean(),
    closeOnStatuses: z.array(z.string()),
    ideas: z.string().min(1, "Choose how new posts are moderated."),
    comments: z.string().min(1, "Choose how new posts are moderated."),
    duplicateDetection: z.string().min(1, "Pick a duplicate setting."),
    categories: z.array(z.object({ name: z.string().trim().min(2, "Each category needs 2 to 40 characters.").max(40, "Each category needs 2 to 40 characters.") })).max(20),
  })
  .superRefine((v, ctx) => {
    const names = v.categories.map((x) => x.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) ctx.addIssue({ code: "custom", path: ["categories"], message: "Categories must be different." });
  });

function SettingsForm({ ctx, settings }: { ctx: ManageCtx; settings: FeedbackManageSettings }) {
  const router = useRouter();
  const { exec, pending } = useAction();
  type V = z.infer<typeof settingsSchema>;
  const { formId, form, alert, setAlert, fail, c } = useDialogForm<V>(settingsSchema, {
    voteType: settings.voting.voteType,
    unit: settings.voting.unit,
    maxOpenVotes: settings.voting.maxOpenVotes === null ? "" : String(settings.voting.maxOpenVotes),
    allowVoteChange: settings.voting.allowVoteChange,
    allowSelfVote: settings.voting.allowSelfVote,
    closeOnStatuses: settings.voting.closeOnStatuses.filter((s) => s !== "merged"),
    ideas: settings.moderation.ideas,
    comments: settings.moderation.comments,
    duplicateDetection: settings.duplicateDetection,
    categories: settings.categories.map((name) => ({ name })),
  });
  const cats = useFieldArray({ control: form.control, name: "categories" });
  const catError = form.formState.errors.categories;
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const payload = {
      voting: { voteType: v.voteType as "up_only", unit: v.unit as "person", maxOpenVotes: v.maxOpenVotes ? Number(v.maxOpenVotes) : null, allowVoteChange: v.allowVoteChange, allowSelfVote: v.allowSelfVote, closeOnStatuses: [...v.closeOnStatuses, "merged"] as FeedbackManageSettings["voting"]["closeOnStatuses"] },
      moderation: { ideas: v.ideas as "post_then_review", comments: v.comments as "post_then_review" },
      duplicateDetection: v.duplicateDetection as "fewer",
      categories: v.categories.map((x) => x.name.trim()),
    };
    await exec("settings", () => saveFeedbackSettingsAction({ campId: ctx.campId, version: settings.version, settings: payload }), {
      success: "Settings saved. New rules apply to votes from now on; existing votes are kept.",
      onProblem: (p) => {
        if (p.status === 412) {
          setAlert("Someone else changed these settings. We loaded their version.");
          router.refresh();
          return true;
        }
        fail(p);
        return true;
      },
    });
  });
  return (
    <form id={formId} onSubmit={submit} className="flex max-w-[720px] flex-col gap-6" noValidate>
      <FieldSet>
        <FieldLegend>Voting</FieldLegend>
        <RadioCardField name="voteType" control={c} label="Vote type" options={[{ value: "up_only", title: "Upvote only" }, { value: "up_down", title: "Up and down" }]} />
        <RadioCardField name="unit" control={c} label="Votes count per" options={[{ value: "person", title: "Person" }, { value: "household", title: "Household" }]} />
        <TextField name="maxOpenVotes" control={c} label="Maximum open votes" inputMode="numeric" description="Leave blank for unlimited." />
        <SwitchField name="allowVoteChange" control={c} label="Allow changing or removing votes" />
        <SwitchField name="allowSelfVote" control={c} label="Authors can vote on their own idea" />
        <ToggleGroupField name="closeOnStatuses" control={c} label="Close voting when status is" multiple options={STATUS_TOGGLES} />
      </FieldSet>
      <FieldSet>
        <FieldLegend>Moderation</FieldLegend>
        <RadioCardField name="ideas" control={c} label="Ideas moderation" options={MODERATION} />
        <RadioCardField name="comments" control={c} label="Comments moderation" options={MODERATION} />
      </FieldSet>
      <FieldSet>
        <FieldLegend>Duplicates</FieldLegend>
        <SelectField
          name="duplicateDetection"
          control={c}
          label="Duplicate detection"
          options={[
            { value: "off", label: "Off" },
            { value: "fewer", label: "Fewer suggestions" },
            { value: "more", label: "More suggestions" },
          ]}
        />
      </FieldSet>
      <FieldSet>
        <FieldLegend>Categories</FieldLegend>
        {cats.fields.length ? null : <p className="text-sm text-muted-foreground">No categories. Residents post ideas without one.</p>}
        {cats.fields.map((f, i) => (
          <div key={f.id} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <TextField name={`categories.${i}.name`} control={c} label={`Category ${i + 1}`} />
            </div>
            <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove category ${i + 1}`} onClick={() => cats.remove(i)}>
              <Trash2Icon aria-hidden />
            </Button>
          </div>
        ))}
        {catError?.message || catError?.root?.message ? <FieldError>{catError.message ?? catError.root?.message}</FieldError> : null}
        <Button type="button" variant="outline" className="min-h-11 self-start" disabled={cats.fields.length >= 20} onClick={() => cats.append({ name: "" })}>
          <ListChecksIcon aria-hidden /> Add category
        </Button>
      </FieldSet>
      {alert ? (
        <Alert className="bg-attention-soft">
          <AlertDescription className="text-foreground">{alert}</AlertDescription>
        </Alert>
      ) : null}
      <div className="sticky bottom-0 -mx-4 border-t bg-background px-4 py-3 md:static md:mx-0 md:border-0 md:p-0">
        <Button type="submit" className="min-h-11 w-full md:w-auto" disabled={pending}>
          Save settings
        </Button>
      </div>
    </form>
  );
}
