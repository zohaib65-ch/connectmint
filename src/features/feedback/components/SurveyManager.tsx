"use client";

import { useEffect, useState } from "react";
import { useFieldArray, useWatch, type Control, type FieldValues } from "react-hook-form";
import { z } from "zod";
import { ArrowDownIcon, ArrowUpIcon, ClipboardListIcon, MoreHorizontalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { SelectField, SwitchField, TextField, TextareaField } from "@/components/forms/fields";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldError, FieldLegend, FieldSet } from "@/components/ui/field";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { Problem } from "@/lib/api/problem";
import type { AudienceOption, ManagedSurvey, SurveyQuestion, SurveyResults } from "@/lib/api/domains/feedback/types";
import { localDateInZone, minutesInZone, zonedToUtc } from "@/lib/format/date";
import { DialogShell, Unmapped, newKey, plural, useAction, useDialogForm } from "../../common/client";
import { closeSurveyAction, createSurveyAction, deleteSurveyAction, publishSurveyAction, surveyResultsAction, updateSurveyAction } from "../manage-actions";
import type { ManageCtx } from "./FeedbackManage";

const STATUS: Record<ManagedSurvey["status"], { status: "draft" | "scheduled" | "open" | "closed"; label: string }> = {
  draft: { status: "draft", label: "Draft" },
  scheduled: { status: "scheduled", label: "Scheduled" },
  open: { status: "open", label: "Open" },
  closed: { status: "closed", label: "Closed" },
};

/** FBK-04 Surveys tab. FBK-05 (out of scope as a page) folds in: building, publishing, closing and results open in dialogs. */
export function SurveyManager({ ctx, items, audiences }: { ctx: ManageCtx; items: ManagedSurvey[]; audiences: AudienceOption[] }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ManagedSurvey | null>(null);
  const [results, setResults] = useState<ManagedSurvey | null>(null);
  const [closing, setClosing] = useState<ManagedSurvey | null>(null);
  const [deleting, setDeleting] = useState<ManagedSurvey | null>(null);
  const { exec } = useAction();
  const createButton = (
    <Button className="min-h-11" onClick={() => setCreating(true)}>
      <PlusIcon aria-hidden /> New survey
    </Button>
  );
  const badge = (s: ManagedSurvey) => <StatusBadge status={STATUS[s.status].status} label={STATUS[s.status].label} size="sm" />;
  const responses = (s: ManagedSurvey) => (s.status === "draft" ? "—" : `${s.responseCount} of ${s.audienceCount}`);
  const menu = (s: ManagedSurvey) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${s.title}`} />}>
        <MoreHorizontalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {s.status !== "closed" ? <DropdownMenuItem onClick={() => setEditing(s)}>{s.status === "draft" ? "Edit draft" : "Edit survey"}</DropdownMenuItem> : null}
        {s.status !== "draft" ? <DropdownMenuItem onClick={() => setResults(s)}>View results</DropdownMenuItem> : null}
        {s.status === "open" || s.status === "scheduled" ? <DropdownMenuItem onClick={() => setClosing(s)}>Close survey</DropdownMenuItem> : null}
        {s.status === "draft" ? (
          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(s)}>
            Delete draft
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const columns: DataColumn<ManagedSurvey>[] = [
    { id: "title", header: "Survey", cell: (s) => <span className="font-medium">{s.title}</span> },
    { id: "status", header: "Status", cell: badge },
    { id: "responses", header: "Responses", align: "end", cell: (s) => <span className="tabular-nums">{responses(s)}</span> },
    { id: "closes", header: "Closes", hideOnMobile: true, cell: (s) => <DateText value={s.closesAt} format="datetime" timeZone={ctx.timeZone} /> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: menu },
  ];
  return (
    <div className="flex flex-col gap-3">
      {items.length ? <div className="flex justify-end">{createButton}</div> : null}
      <DataTable
        caption="Surveys"
        columns={columns}
        rows={items}
        getRowId={(s) => s.id}
        mobileRow={(s) => (
          <div className="flex w-full items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="font-medium">{s.title}</span>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {badge(s)}
                <span className="tabular-nums">{responses(s)}</span>
              </div>
            </div>
            {menu(s)}
          </div>
        )}
        empty={<EmptyState icon={ClipboardListIcon} title="Surveys show here" description="Surveys show here. Create one to ask residents how things are going." action={createButton} />}
      />
      {creating ? <NewSurveyDialog ctx={ctx} onClose={() => setCreating(false)} onCreated={(s) => setEditing(s)} /> : null}
      {editing ? <SurveyBuilderDialog key={`${editing.id}:${editing.version}`} ctx={ctx} survey={editing} audiences={audiences} onClose={() => setEditing(null)} onSaved={setEditing} /> : null}
      {results ? <ResultsDialog ctx={ctx} survey={results} onClose={() => setResults(null)} /> : null}
      {closing ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setClosing(null)}
          title="Close this survey now?"
          description="No more answers are accepted."
          confirmLabel="Close survey"
          tone="destructive"
          onConfirm={async () => {
            await exec("close", () => closeSurveyAction({ campId: ctx.campId, surveyId: closing.id, version: closing.version }), { success: "Survey closed" });
            setClosing(null);
          }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleting(null)}
          title="Delete this draft survey?"
          description="This can't be undone."
          confirmLabel="Delete draft"
          tone="destructive"
          onConfirm={async () => {
            await exec("delete", () => deleteSurveyAction({ campId: ctx.campId, surveyId: deleting.id }), { success: "Draft deleted" });
            setDeleting(null);
          }}
        />
      ) : null}
    </div>
  );
}

function NewSurveyDialog({ ctx, onClose, onCreated }: { ctx: ManageCtx; onClose: () => void; onCreated: (s: ManagedSurvey) => void }) {
  const { exec, pending } = useAction();
  const [key] = useState(newKey);
  const schema = z.object({ title: z.string().trim().min(5, "Give the survey a title of 5 to 120 characters.").max(120, "Give the survey a title of 5 to 120 characters.") });
  type V = z.infer<typeof schema>;
  const { formId, form, alert, fail, c } = useDialogForm<V>(schema, { title: "" });
  const submit = form.handleSubmit(async (v) => {
    await exec("create", () => createSurveyAction({ campId: ctx.campId, title: v.title.trim(), key }), {
      success: "Survey draft created",
      onOk: (s) => {
        onClose();
        onCreated(s);
      },
      onProblem: (p) => {
        fail(p);
        return true;
      },
    });
  });
  return (
    <DialogShell title="New survey" description="Start with a title. You add questions next." onClose={onClose} formId={formId} pending={pending} submitLabel="Create draft">
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField name="title" control={c} label="Title" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

// ---- Builder ----

type QForm = { id: string; type: string; prompt: string; required: boolean; optionsText: string; maxChoices: string; scale: string; low: string; high: string };
const QTYPES = [
  { value: "single", label: "Single choice" },
  { value: "multiple", label: "Multiple choice" },
  { value: "scale", label: "Scale" },
  { value: "text", label: "Short text" },
];

const toTime = (iso: string, tz: string) => {
  const m = Math.round(minutesInZone(iso, tz) / 15) * 15;
  const h = Math.min(23, Math.floor(m / 60));
  return `${String(h).padStart(2, "0")}:${String(m >= 1440 ? 45 : m % 60).padStart(2, "0")}`;
};
const lines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

function toForm(q: SurveyQuestion): QForm {
  return { id: q.id, type: q.type, prompt: q.prompt, required: q.required, optionsText: (q.options ?? []).map((o) => o.label).join("\n"), maxChoices: q.maxChoices ? String(q.maxChoices) : "", scale: q.scale ?? "", low: q.scaleLabels?.[0] ?? "", high: q.scaleLabels?.[1] ?? "" };
}
function fromForm(q: QForm, prev?: SurveyQuestion): SurveyQuestion {
  const type = q.type as SurveyQuestion["type"];
  const out: SurveyQuestion = { id: q.id, type, prompt: q.prompt.trim(), required: q.required };
  if (type === "single" || type === "multiple") out.options = lines(q.optionsText).map((label, k) => ({ id: prev?.options?.find((o) => o.label === label)?.id ?? `o${k + 1}`, label }));
  if (type === "multiple" && q.maxChoices) out.maxChoices = Number(q.maxChoices);
  if (type === "scale") {
    out.scale = (q.scale || undefined) as SurveyQuestion["scale"];
    if (q.low || q.high) out.scaleLabels = [q.low.trim(), q.high.trim()];
  }
  return out;
}

const builderSchema = z.object({
  title: z.string().trim().min(5, "Give the survey a title of 5 to 120 characters.").max(120, "Give the survey a title of 5 to 120 characters."),
  intro: z.string().max(1000, "Explain the survey in 10 to 1000 characters."),
  anonymous: z.boolean(),
  audience: z.string().min(1, "Choose who should answer."),
  opensDate: z.string().min(1, "Pick a start time from now."),
  opensTime: z.string().min(1, "Pick a start time from now."),
  closesDate: z.string().min(1, "The survey must close after it opens."),
  closesTime: z.string().min(1, "The survey must close after it opens."),
  questions: z.array(z.object({ id: z.string(), type: z.string(), prompt: z.string().max(200, "Write the question in 5 to 200 characters."), required: z.boolean(), optionsText: z.string(), maxChoices: z.string(), scale: z.string(), low: z.string().max(30, "Keep each label under 30 characters."), high: z.string().max(30, "Keep each label under 30 characters.") })).max(30, "Surveys can have up to 30 questions."),
});
type BV = z.infer<typeof builderSchema>;

/** Server errors name `questions.N.options` / `scaleLabels`; the form fields are `optionsText` / `low`. */
const remap = (p: Problem): Problem => ({
  ...p,
  errors: p.errors?.map((e) => ({ ...e, field: e.field.replace(/\.options$/, ".optionsText").replace(/\.scaleLabels$/, ".low").replace(/^opensAt$/, "opensDate").replace(/^closesAt$/, "closesDate") })),
});

function SurveyBuilderDialog({ ctx, survey, audiences, onClose, onSaved }: { ctx: ManageCtx; survey: ManagedSurvey; audiences: AudienceOption[]; onClose: () => void; onSaved: (s: ManagedSurvey) => void }) {
  const { exec, pending } = useAction();
  const [publishKey] = useState(newKey);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const draft = survey.status === "draft";
  const { form, alert, setAlert, fail, c } = useDialogForm<BV>(builderSchema, {
    title: survey.title,
    intro: survey.intro,
    anonymous: survey.anonymous,
    audience: survey.audience,
    opensDate: localDateInZone(survey.opensAt, ctx.timeZone),
    opensTime: toTime(survey.opensAt, ctx.timeZone),
    closesDate: localDateInZone(survey.closesAt, ctx.timeZone),
    closesTime: toTime(survey.closesAt, ctx.timeZone),
    questions: survey.questions.map(toForm),
  });
  const qs = useFieldArray({ control: form.control, name: "questions" });
  const audienceKey = useWatch({ control: form.control, name: "audience" });
  const audience = audiences.find((a) => a.value === audienceKey);

  const save = async (v: BV) => {
    setAlert(null);
    const input = {
      title: v.title.trim(),
      intro: v.intro.trim(),
      anonymous: v.anonymous,
      audience: v.audience,
      opensAt: zonedToUtc(v.opensDate, v.opensTime, ctx.timeZone),
      closesAt: zonedToUtc(v.closesDate, v.closesTime, ctx.timeZone),
      questions: survey.questionsLocked ? survey.questions : v.questions.map((q) => fromForm(q, survey.questions.find((x) => x.id === q.id))),
    };
    if (input.closesAt <= input.opensAt) {
      form.setError("closesDate", { message: "The survey must close after it opens." });
      return null;
    }
    const r = await exec("save", () => updateSurveyAction({ campId: ctx.campId, surveyId: survey.id, version: survey.version, survey: input }), {
      success: draft ? "Draft saved" : "Survey updated",
      onProblem: (p) => {
        if (p.status === 412 || p.status === 409) {
          setAlert(p.detail ?? "This survey changed. We loaded the latest version.");
          return true;
        }
        fail(remap(p));
        return true;
      },
    });
    return r.ok ? r.data : null;
  };

  const publish = async () => {
    const saved = await new Promise<ManagedSurvey | null>((resolve) => void form.handleSubmit(async (v) => resolve(await save(v)), () => resolve(null))());
    if (!saved) return false;
    const r = await exec("publish", () => publishSurveyAction({ campId: ctx.campId, surveyId: saved.id, version: saved.version, key: publishKey }), {
      success: (d) => (d.status === "scheduled" ? "Survey scheduled" : "Survey published"),
      onOk: onClose,
      onProblem: (p) => {
        if (p.status === 422) {
          onSaved(saved);
          return false;
        }
        setAlert(p.detail ?? "We couldn't publish this survey.");
        return true;
      },
    });
    return r.ok;
  };

  const errorCount = Object.keys(form.formState.errors).length;
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={draft ? "Build survey" : "Edit survey"}
      description={draft ? "Save as you go. Publishing sends it to the audience at its start time." : "Questions and anonymity are fixed once answers come in. You can still change the dates."}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant={draft ? "outline" : "default"} className="h-11" disabled={pending} onClick={() => void form.handleSubmit(async (v) => void (await save(v)))()}>
            {pending ? <Spinner /> : null} {draft ? "Save draft" : "Save changes"}
          </Button>
          {draft ? (
            <Button className="h-11" disabled={pending} onClick={() => setConfirmPublish(true)}>
              Publish survey
            </Button>
          ) : null}
        </>
      }
    >
      <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-4" noValidate>
        {errorCount ? <p className="text-sm font-medium text-destructive">{plural(errorCount, "field needs", "fields need")} attention.</p> : null}
        <TextField name="title" control={c} label="Title" />
        <TextareaField name="intro" control={c} label="Intro" rows={3} description="Shown before the first question. 10 to 1000 characters." />
        <SwitchField name="anonymous" control={c} label="Anonymous" description={draft ? "Answers aren't linked to names. Locked after publishing." : "Locked after publishing."} />
        <SelectField name="audience" control={c} label="Audience" options={audiences.map((a) => ({ value: a.value, label: `${a.label} (${a.memberCount})` }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField name="opensDate" control={c} label="Opens" />
          <TimeField name="opensTime" control={c} label="Opens at" />
          <DateField name="closesDate" control={c} label="Closes" />
          <TimeField name="closesTime" control={c} label="Closes at" />
        </div>
        <FieldSet>
          <FieldLegend>Questions</FieldLegend>
          {survey.questionsLocked ? (
            <>
              <Alert>
                <AlertDescription>Questions are locked because residents have started answering. You can still change the close date.</AlertDescription>
              </Alert>
              <ItemGroup className="gap-2">
                {survey.questions.map((q, i) => (
                  <Item key={q.id} variant="outline" size="sm">
                    <ItemContent>
                      <ItemTitle>
                        {i + 1}. {q.prompt}
                      </ItemTitle>
                    </ItemContent>
                  </Item>
                ))}
              </ItemGroup>
            </>
          ) : (
            <>
              {qs.fields.length ? null : <p className="text-sm text-muted-foreground">Questions show here. Add the first question for residents to answer.</p>}
              {qs.fields.map((f, i) => (
                <QuestionEditor key={f.id} index={i} control={form.control as unknown as Control<BV>} c={c} count={qs.fields.length} onMove={(to) => qs.move(i, to)} onRemove={() => qs.remove(i)} />
              ))}
              {form.formState.errors.questions?.root?.message ? <FieldError>{form.formState.errors.questions.root.message}</FieldError> : null}
              {form.formState.errors.questions?.message ? <FieldError>{form.formState.errors.questions.message}</FieldError> : null}
              <Button
                type="button"
                variant="outline"
                className="min-h-11 self-start"
                disabled={qs.fields.length >= 30}
                onClick={() => qs.append({ id: `q${Date.now().toString(36)}`, type: "single", prompt: "", required: true, optionsText: "", maxChoices: "", scale: "1-5", low: "", high: "" })}
              >
                <PlusIcon aria-hidden /> Add question
              </Button>
            </>
          )}
        </FieldSet>
        <Unmapped text={alert} />
      </form>
      {confirmPublish ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirmPublish(false)}
          title={`Publish ${form.getValues("title")}?`}
          description={`${audience?.memberCount ?? 0} residents can answer from ${form.getValues("opensDate")} ${form.getValues("opensTime")}. Anonymity and questions can't be changed once answers come in.`}
          confirmLabel="Publish survey"
          onConfirm={async () => {
            const ok = await publish();
            setConfirmPublish(false);
            return ok;
          }}
        />
      ) : null}
    </ResponsiveDialog>
  );
}

function QuestionEditor({ index, control, c, count, onMove, onRemove }: { index: number; control: Control<BV>; c: Control<FieldValues>; count: number; onMove: (to: number) => void; onRemove: () => void }) {
  const type = useWatch({ control, name: `questions.${index}.type` });
  const optionsText = useWatch({ control, name: `questions.${index}.optionsText` });
  const n = lines(optionsText ?? "").length;
  const p = `questions.${index}`;
  return (
    <Item variant="outline" className="flex-col items-stretch gap-3">
      <div className="flex items-center justify-between gap-2">
        <ItemTitle>Question {index + 1}</ItemTitle>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Move question ${index + 1} up`} disabled={index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUpIcon aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Move question ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(index + 1)}>
            <ArrowDownIcon aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove question ${index + 1}`} onClick={onRemove}>
            <Trash2Icon aria-hidden />
          </Button>
        </div>
      </div>
      <SelectField name={`${p}.type`} control={c} label="Question type" options={QTYPES} />
      <TextField name={`${p}.prompt`} control={c} label="Question" />
      <SwitchField name={`${p}.required`} control={c} label="Required" />
      {type === "single" || type === "multiple" ? <TextareaField name={`${p}.optionsText`} control={c} label="Options" rows={4} description="One option per line, 2 to 10." /> : null}
      {type === "multiple" ? <SelectField name={`${p}.maxChoices`} control={c} label="Max choices (optional)" options={Array.from({ length: Math.max(0, n - 1) }, (_, k) => ({ value: String(k + 2), label: `Up to ${k + 2}` }))} /> : null}
      {type === "scale" ? (
        <>
          <SelectField name={`${p}.scale`} control={c} label="Scale" options={[{ value: "1-5", label: "1 to 5" }, { value: "0-10", label: "0 to 10" }]} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name={`${p}.low`} control={c} label="Low label (optional)" />
            <TextField name={`${p}.high`} control={c} label="High label (optional)" />
          </div>
        </>
      ) : null}
    </Item>
  );
}

// ---- Results ----

function ResultsDialog({ ctx, survey, onClose }: { ctx: ManageCtx; survey: ManagedSurvey; onClose: () => void }) {
  const [data, setData] = useState<SurveyResults | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void surveyResultsAction({ campId: ctx.campId, surveyId: survey.id }).then((r) => {
      if (!live) return;
      if (r.ok) setData(r.data);
      else setError(r.problem.detail ?? "We couldn't load the results. Try again.");
    });
    return () => {
      live = false;
    };
  }, [ctx.campId, survey.id]);
  const rate = data && data.audienceCount ? Math.round((data.responseCount / data.audienceCount) * 100) : 0;
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={`Results: ${survey.title}`} description={`Closes ${new Intl.DateTimeFormat("en-GB", { timeZone: ctx.timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(survey.closesAt))}`}>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : !data ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Responses", data.responseCount],
              ["Audience size", data.audienceCount],
              ["Response rate", `${rate}%`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-card border p-3">
                <dt className="text-sm text-muted-foreground">{k}</dt>
                <dd className="font-heading text-xl font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {data.suppressed ? (
            <p className="text-sm text-muted-foreground">Results appear after 5 responses so nobody can be identified. {data.responseCount} so far.</p>
          ) : data.responseCount === 0 ? (
            <p className="text-sm text-muted-foreground">Results show here once residents start answering. No responses yet.</p>
          ) : (
            data.questions.map((q, i) => {
              const total = (q.distribution ?? []).reduce((t, d) => t + d.count, 0);
              return (
                <section key={q.questionId} className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">
                    {i + 1}. {q.prompt}
                  </h3>
                  {q.average !== undefined ? <p className="text-sm text-muted-foreground">Average {q.average}</p> : null}
                  {q.distribution?.map((d) => {
                    const pct = total ? Math.round((d.count / total) * 100) : 0;
                    return (
                      <div key={d.label} className="flex flex-col gap-1">
                        <div className="flex justify-between gap-2 text-sm">
                          <span>{d.label}</span>
                          <span className="tabular-nums text-muted-foreground">
                            {d.count} · {pct}%
                          </span>
                        </div>
                        <Progress value={pct} aria-label={`${d.label}: ${pct}%`} />
                      </div>
                    );
                  })}
                  {q.textAnswers ? (
                    q.textAnswers.length ? (
                      <ul className="flex flex-col gap-1 text-sm">
                        {q.textAnswers.slice(0, 20).map((t, k) => (
                          <li key={k} className="rounded-control bg-muted px-3 py-2">
                            {t}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">No written answers yet.</p>
                    )
                  ) : null}
                </section>
              );
            })
          )}
        </div>
      )}
    </ResponsiveDialog>
  );
}
