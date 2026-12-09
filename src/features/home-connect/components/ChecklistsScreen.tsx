"use client";

// HCL-06 Checklist Builder: checklists with steps, repeat rule and assignee; today's run with ticks (queue offline);
// reusable templates (starter and household) with "Apply template"; archive and restore.

import { zodResolver } from "@hookform/resolvers/zod";
import { ArchiveIcon, ChevronLeftIcon, ChevronRightIcon, ListChecksIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { Controller, useFieldArray, useForm, type Control, type FieldValues } from "react-hook-form";
import { z } from "zod";
import { TextField } from "@/components/forms/fields";
import { PersonField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import type { Checklist, ChecklistRun, ChecklistTemplate, HcPerson } from "@/lib/api/domains/home-connect/types";
import { cn } from "@/lib/utils";
import { archiveChecklistAction, archiveTemplateAction, createChecklistAction, createTemplateAction, tickChecklistAction, updateChecklistAction, updateTemplateAction } from "../actions";
import { addDays, fmtDate, recurrenceText } from "../labels";
import { HcLiveRefresh, newKey, PersonAvatar, useHcAction, useHcOutbox, type HcPayload } from "./HcClient";
import { recurrenceDefaults, RecurrenceFields, recurrenceSchema, refineRecurrence, toRecurrence } from "./HcFormParts";
import { assignablePeople } from "./TaskForm";

type Ctx = { campId: string; hcBase: string; timeZone: string; householdId: string; manager: boolean; today: string };
type Tab = "active" | "archived" | "templates";

export function ChecklistsScreen({
  ctx,
  tab,
  checklists,
  templates,
  archivedTemplates,
  people,
  open,
  date,
}: {
  ctx: Ctx;
  tab: Tab;
  checklists: Checklist[];
  templates: ChecklistTemplate[];
  archivedTemplates: ChecklistTemplate[];
  people: HcPerson[];
  open: { checklist: Checklist; run: ChecklistRun } | null;
  date: string;
}) {
  const path = usePathname();
  const { exec, busy } = useHcAction();
  const [form, setForm] = useState<{ checklist?: Checklist; template?: ChecklistTemplate } | null>(null);
  const [tplForm, setTplForm] = useState<ChecklistTemplate | "new" | null>(null);
  const send = useCallback(
    (p: HcPayload, key: string) => tickChecklistAction({ campId: ctx.campId, key, checklistId: p.checklistId as string, date: p.date as string, itemId: p.itemId as string, tick: { done: p.done as boolean, clientAt: p.clientAt as string } }),
    [ctx.campId],
  );
  const box = useHcOutbox(ctx.campId, "checklist_tick", send);
  const online = box.online;

  return (
    <div className="grid gap-4">
      <HcLiveRefresh householdIds={[ctx.householdId]} />
      {!online ? <OfflineBanner pendingCount={box.count} message="You’re offline. Ticks are saved on this device and sync when you’re back online. Building checklists needs a connection." /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <NavTabs
          label="Checklist views"
          active={tab}
          tabs={[
            { id: "active", label: "Checklists", href: path },
            { id: "templates", label: "Templates", href: `${path}?tab=templates` },
            { id: "archived", label: "Archived", href: `${path}?tab=archived` },
          ]}
        />
        <div className="flex gap-2">
          {tab === "templates" ? (
            <Button variant="outline" className="min-h-11" disabled={!online} onClick={() => setTplForm("new")}>
              <PlusIcon aria-hidden /> New template
            </Button>
          ) : null}
          <Button className="min-h-11" disabled={!online} onClick={() => setForm({})}>
            <PlusIcon aria-hidden /> New checklist
          </Button>
        </div>
      </div>

      {tab === "templates" ? (
        <div className="grid gap-6">
          <ItemGroup className="gap-2">
            {templates.map((t) => (
              <Item key={t.id} variant="outline" className="flex-wrap sm:flex-nowrap">
                <ItemContent>
                  <ItemTitle>
                    {t.title}
                    <StatusBadge status={t.source === "starter" ? "published" : "active"} label={t.source === "starter" ? "Starter" : "Yours"} size="sm" />
                  </ItemTitle>
                  <ItemDescription>
                    {t.itemCount} steps · used by {t.usedBy} {t.usedBy === 1 ? "checklist" : "checklists"}
                  </ItemDescription>
                  <ItemDescription className="line-clamp-1">{t.items.map((i) => i.label).join(" · ")}</ItemDescription>
                </ItemContent>
                <ItemActions className="w-full flex-wrap justify-end sm:w-auto">
                  <Button size="sm" className="min-h-11" disabled={!online} onClick={() => setForm({ template: t })}>
                    Apply template
                  </Button>
                  {t.source === "household" ? (
                    <>
                      <Button size="sm" variant="outline" className="min-h-11" disabled={!online} onClick={() => setTplForm(t)} aria-label={`Edit ${t.title}`}>
                        <PencilIcon aria-hidden />
                      </Button>
                      {ctx.manager ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="min-h-11"
                          disabled={!online || busy !== null}
                          onClick={() => void exec(`ta:${t.id}`, () => archiveTemplateAction({ campId: ctx.campId, key: newKey(), templateId: t.id, archive: true }), { success: "Template archived" })}
                        >
                          Archive
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
          {archivedTemplates.length ? (
            <SectionCard title="Archived templates">
              <ul className="grid gap-2 text-sm">
                {archivedTemplates.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <span>{t.title}</span>
                    {ctx.manager ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        disabled={!online || busy !== null}
                        onClick={() => void exec(`tr:${t.id}`, () => archiveTemplateAction({ campId: ctx.campId, key: newKey(), templateId: t.id, archive: false }), { success: "Template restored" })}
                      >
                        Restore
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className={cn("lg:col-span-2", open && "hidden lg:block")}>
            {checklists.length ? (
              <ItemGroup className="gap-2">
                {checklists.map((c) => {
                  const on = open?.checklist.id === c.id;
                  return (
                    <Item key={c.id} variant="outline" className={on ? "border-brand" : undefined} render={<Link href={`${path}?${tab === "archived" ? "tab=archived&" : ""}checklist=${c.id}`} />}>
                      <PersonAvatar person={c.assignee} />
                      <ItemContent>
                        <ItemTitle>{c.title}</ItemTitle>
                        <ItemDescription>
                          {c.assignee.name} · {recurrenceText(c.recurrence)}
                        </ItemDescription>
                      </ItemContent>
                      {c.today ? (
                        <ItemActions>
                          <span className="text-sm tabular text-muted-foreground">
                            {c.today.done}/{c.today.total}
                          </span>
                        </ItemActions>
                      ) : null}
                    </Item>
                  );
                })}
              </ItemGroup>
            ) : (
              <EmptyState
                icon={tab === "archived" ? ArchiveIcon : ListChecksIcon}
                title={tab === "archived" ? "No archived checklists" : "No checklists yet"}
                description={tab === "archived" ? "Checklists you archive stay here with their history." : "Build a daily routine from scratch or apply a template."}
                action={
                  tab === "active" ? (
                    <ButtonLink href={`${path}?tab=templates`} variant="outline" className="min-h-11">
                      Browse templates
                    </ButtonLink>
                  ) : undefined
                }
              />
            )}
          </div>
          <div className="lg:col-span-3">
            {open ? (
              <RunPanel ctx={ctx} open={open} date={date} box={box} onEdit={() => setForm({ checklist: open.checklist })} tabQs={tab === "archived" ? "tab=archived&" : ""} />
            ) : checklists.length ? (
              <p className="hidden rounded-card border p-6 text-sm text-muted-foreground lg:block">Choose a checklist to see today’s run.</p>
            ) : null}
          </div>
        </div>
      )}

      {form ? <ChecklistFormDialog ctx={ctx} people={people} checklist={form.checklist} template={form.template} onClose={() => setForm(null)} /> : null}
      {tplForm ? <TemplateDialog ctx={ctx} template={tplForm === "new" ? undefined : tplForm} onClose={() => setTplForm(null)} /> : null}
    </div>
  );
}

function RunPanel({
  ctx,
  open,
  date,
  box,
  onEdit,
  tabQs,
}: {
  ctx: Ctx;
  open: { checklist: Checklist; run: ChecklistRun };
  date: string;
  box: ReturnType<typeof useHcOutbox>;
  onEdit: () => void;
  tabQs: string;
}) {
  const path = usePathname();
  const { exec, busy } = useHcAction();
  const { checklist: c, run } = open;
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);
  const items = run.items.map((i) => ({ ...i, done: local[`${date}~${i.itemId}`] ?? i.done }));
  const done = items.filter((i) => i.done).length;
  const archived = !!c.archivedAt;
  const future = date > ctx.today;
  const href = (d: string) => `${path}?${tabQs}checklist=${c.id}&date=${d}`;

  const tick = async (itemId: string, value: boolean) => {
    const ref = `${c.id}~${date}~${itemId}`;
    setErr(null);
    setLocal((l) => ({ ...l, [`${date}~${itemId}`]: value }));
    const payload = { ref, checklistId: c.id, date, itemId, done: value, clientAt: new Date().toISOString() };
    if (!box.online) return void box.queue(payload);
    const r = await tickChecklistAction({ campId: ctx.campId, key: newKey(), checklistId: c.id, date, itemId, tick: { done: value, clientAt: payload.clientAt } }).catch(() => null);
    if (!r || !r.ok) {
      setLocal((l) => ({ ...l, [`${date}~${itemId}`]: !value }));
      setErr(r && !r.ok ? (r.problem.detail ?? "That step couldn’t be saved.") : "You’re offline or the server didn’t answer. Try again.");
    }
  };

  return (
    <SectionCard
      title={c.title}
      action={
        <div className="flex gap-1">
          <ButtonLink href={`${path}${tabQs ? "?tab=archived" : ""}`} variant="ghost" size="sm" className="min-h-11 lg:hidden">
            Back
          </ButtonLink>
          {!archived ? (
            <Button size="sm" variant="outline" className="min-h-11" disabled={!box.online} onClick={onEdit}>
              <PencilIcon aria-hidden /> Edit
            </Button>
          ) : null}
          {ctx.manager ? (
            <Button
              size="sm"
              variant="ghost"
              className="min-h-11"
              disabled={!box.online || busy !== null}
              onClick={() => void exec("arch", () => archiveChecklistAction({ campId: ctx.campId, key: newKey(), checklistId: c.id, archive: !archived }), { success: archived ? "Checklist restored" : "Checklist archived" })}
            >
              {archived ? "Restore" : "Archive"}
            </Button>
          ) : null}
        </div>
      }
    >
      <p className="text-sm text-muted-foreground">
        {c.assignee.name} · {recurrenceText(c.recurrence)}
      </p>
      <div className="my-4 flex items-center justify-between gap-2">
        <ButtonLink href={href(addDays(date, -1))} variant="outline" size="icon" className="size-11" aria-label="Previous day">
          <ChevronLeftIcon aria-hidden />
        </ButtonLink>
        <p className="font-medium">{date === ctx.today ? `Today, ${fmtDate(date, "dayMonth")}` : fmtDate(date, "weekday")}</p>
        <ButtonLink href={href(addDays(date, 1))} variant="outline" size="icon" className="size-11" aria-label="Next day">
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
      </div>
      {run.status === "none" ? (
        <p className="text-sm text-muted-foreground">This checklist doesn’t run on this day.</p>
      ) : run.status === "skipped" ? (
        <Alert>
          <AlertDescription>{run.note ?? "Skipped on this day."}</AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-3">
            <Progress value={items.length ? (done / items.length) * 100 : 0} className="flex-1" aria-label="Progress" />
            <span className="text-sm tabular">
              {done} of {items.length}
            </span>
          </div>
          {run.assignee.id !== c.assignee.id ? <p className="mb-2 text-sm">Covered by {run.assignee.name} on this day.</p> : null}
          <ul className="grid gap-1">
            {items.map((i) => {
              const q = box.queued[`${c.id}~${date}~${i.itemId}`];
              return (
                <li key={i.itemId} className="flex flex-wrap items-center gap-3 border-b py-1 last:border-0">
                  <label className="flex min-h-11 flex-1 items-center gap-3">
                    <Checkbox checked={i.done} disabled={archived || future} onCheckedChange={(on) => void tick(i.itemId, !!on)} className="size-5" />
                    <span className={cn(i.done && "text-muted-foreground line-through")}>
                      {i.label}
                      {i.required ? <span className="text-muted-foreground"> (required)</span> : null}
                    </span>
                  </label>
                  {q ? <PendingSyncBadge state={q.state} onRetry={() => void box.retry(`${c.id}~${date}~${i.itemId}`)} /> : i.done && i.doneBy ? <span className="text-xs text-muted-foreground">{i.doneBy}</span> : null}
                  {q?.state === "failed" && q.error ? <p className="w-full text-sm text-destructive">{q.error}</p> : null}
                </li>
              );
            })}
          </ul>
          {future ? <p className="mt-2 text-sm text-muted-foreground">Steps can be ticked on the day.</p> : null}
          {err ? <p className="mt-2 text-sm text-destructive">{err}</p> : null}
        </>
      )}
    </SectionCard>
  );
}

// ---- Steps editor --------------------------------------------------------------------------------------------

type StepsValues = { items: { id?: string; label: string; required: boolean }[] };

function StepsEditor<T extends FieldValues & StepsValues>({ control, error }: { control: Control<T>; error?: string }) {
  const { fields, append, remove, move } = useFieldArray({ control: control as unknown as Control<StepsValues>, name: "items" });
  const [draft, setDraft] = useState("");
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Steps</legend>
      <ol className="grid gap-2">
        {fields.map((f, i) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-control border p-2">
            <span className="w-6 text-center text-sm tabular text-muted-foreground">{i + 1}</span>
            <Input aria-label={`Step ${i + 1}`} className="min-w-40 flex-1" {...(control as unknown as Control<StepsValues>).register(`items.${i}.label`)} placeholder="Describe the step" />
            <Controller
              control={control as unknown as Control<StepsValues>}
              name={`items.${i}.required`}
              render={({ field }) => (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <Checkbox checked={!!field.value} onCheckedChange={(on) => field.onChange(!!on)} />
                  Required
                </label>
              )}
            />
            <Button type="button" variant="ghost" size="icon" className="size-11" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move step ${i + 1} up`}>
              <ChevronLeftIcon aria-hidden className="rotate-90" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-11" onClick={() => remove(i)} aria-label={`Remove step ${i + 1}`}>
              <Trash2Icon aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <div className="flex gap-2">
        <Label htmlFor="new-step" className="sr-only">
          New step
        </Label>
        <Input
          id="new-step"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (draft.trim()) append({ label: draft.trim(), required: true });
              setDraft("");
            }
          }}
          placeholder="Add a step, then press Enter"
        />
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={!draft.trim()}
          onClick={() => {
            append({ label: draft.trim(), required: true });
            setDraft("");
          }}
        >
          Add
        </Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </fieldset>
  );
}

const stepsSchema = z.array(z.object({ id: z.string().optional(), label: z.string().trim().min(1, "Every step needs a description.").max(120), required: z.boolean() })).min(1, "Add at least one step.").max(40);
const stepsError = (e: unknown) => {
  const x = e as { message?: string; root?: { message?: string } } | ({ label?: { message?: string } } | undefined)[] | undefined;
  if (!x) return undefined;
  if (Array.isArray(x)) return x.find((i) => i?.label?.message)?.label?.message;
  return x.message ?? x.root?.message;
};

// ---- Checklist form ------------------------------------------------------------------------------------------

const checklistSchema = recurrenceSchema
  .extend({ title: z.string().trim().min(1, "Enter a title.").max(80), assigneeId: z.string().min(1, "Choose who does it."), items: stepsSchema, effectiveFrom: z.string() })
  .superRefine(refineRecurrence);
type ChecklistValues = z.infer<typeof checklistSchema>;

function ChecklistFormDialog({ ctx, people, checklist, template, onClose }: { ctx: Ctx; people: HcPerson[]; checklist?: Checklist; template?: ChecklistTemplate; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const options = assignablePeople(people);
  const form = useForm<ChecklistValues>({
    resolver: zodResolver(checklistSchema),
    defaultValues: {
      ...recurrenceDefaults(ctx.today, checklist?.recurrence, checklist?.leaveRule),
      title: checklist?.title ?? template?.title ?? "",
      assigneeId: checklist?.assignee.id ?? "",
      items: checklist?.items.map((i) => ({ id: i.id, label: i.label, required: i.required })) ?? template?.items.map((i) => ({ label: i.label, required: i.required })) ?? [],
      effectiveFrom: ctx.today,
    },
  });
  const save = form.handleSubmit(async (v) => {
    const { recurrence, leaveRule } = toRecurrence(v);
    const body = { title: v.title, items: v.items, assigneeId: v.assigneeId, recurrence, leaveRule, fromTemplateId: template?.id ?? checklist?.fromTemplateId };
    const r = checklist
      ? await exec("save", () => updateChecklistAction({ campId: ctx.campId, checklistId: checklist.id, version: checklist.version, checklist: { ...body, effectiveFrom: v.effectiveFrom || ctx.today } }), {
          success: "Checklist updated. Earlier days keep the steps they had.",
        })
      : await exec("save", () => createChecklistAction({ campId: ctx.campId, key, checklist: body }), { success: "Checklist created. The assignee has been notified." });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={checklist ? "Edit checklist" : template ? `Apply “${template.title}”` : "New checklist"}
      description={template ? "Change the steps if you like, then choose who does it and when." : "A routine of steps the assignee ticks off."}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-checklist" pending={busy === "save"} className="min-h-11">
            {checklist ? "Save changes" : "Create checklist"}
          </SubmitButton>
        </>
      }
    >
      <form id="hc-checklist" noValidate onSubmit={save} className="grid gap-5 py-2">
        <TextField control={form.control} name="title" label="Title" placeholder="For example, Morning kitchen routine" />
        <StepsEditor control={form.control} error={stepsError(form.formState.errors.items)} />
        <PersonField control={form.control} name="assigneeId" label="Assigned to" people={options} />
        <RecurrenceFields control={form.control} timeZone={ctx.timeZone} people={options} />
      </form>
    </ResponsiveDialog>
  );
}

// ---- Template form -------------------------------------------------------------------------------------------

const templateSchema = z.object({ title: z.string().trim().min(1, "Enter a title.").max(80), items: stepsSchema });

function TemplateDialog({ ctx, template, onClose }: { ctx: Ctx; template?: ChecklistTemplate; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof templateSchema>>({ resolver: zodResolver(templateSchema), defaultValues: { title: template?.title ?? "", items: template?.items ?? [] } });
  const save = form.handleSubmit(async (v) => {
    const body = { title: v.title, items: v.items.map((i) => ({ label: i.label, required: i.required })) };
    const r = template
      ? await exec("tpl", () => updateTemplateAction({ campId: ctx.campId, templateId: template.id, version: template.version ?? 1, template: body }), { success: "Template saved. Checklists made from it don’t change." })
      : await exec("tpl", () => createTemplateAction({ campId: ctx.campId, key, template: body }), { success: "Template created" });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={template ? "Edit template" : "New template"}
      description="Templates are reusable step lists. Apply one to make a checklist."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-tpl" pending={busy === "tpl"} className="min-h-11">
            Save template
          </SubmitButton>
        </>
      }
    >
      <form id="hc-tpl" noValidate onSubmit={save} className="grid gap-5 py-2">
        <TextField control={form.control} name="title" label="Title" placeholder="For example, Guest room reset" />
        <StepsEditor control={form.control as unknown as Control<z.infer<typeof templateSchema> & FieldValues>} error={stepsError(form.formState.errors.items)} />
      </form>
    </ResponsiveDialog>
  );
}

