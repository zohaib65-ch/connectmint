"use client";

// BUS-10 Term planner: enrollment window, late rules, grades and counts, demand, capacity, bus count, quotas,
// exemptions and readiness, then publish. The assistant coordinator sees it read-only.

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarIcon, CheckCircle2Icon, CircleIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextField } from "@/components/forms/fields";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks/use-online";
import type { BusProgramSettings, Term, TermPlanning } from "@/lib/api/domains/bus/types";
import { closeTermAction, createTermAction, publishTermAction, updateTermAction } from "../../actions";
import { weekdayLong } from "../../labels";
import { newKey, PlainSelect, showProblem, useBusAction } from "../BusClient";
import { EtaSettingCard } from "./EtaSettingCard";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const schema = z
  .object({
    name: z.string().min(1, "Name the term.").max(80),
    startDate: date,
    endDate: date,
    opensOn: date,
    closesOn: date,
    closesAt: z.string().min(1, "Pick a time."),
    lateEnabled: z.enum(["yes", "no"]),
    lateUntil: z.string(),
    grades: z.string().min(1, "Add at least one grade."),
    amOffset: z.enum(["-1", "0"]),
    amTime: z.string().min(1),
    pmOffset: z.enum(["-1", "0"]),
    pmTime: z.string().min(1),
    afterCutoffPolicy: z.enum(["block", "late_notice"]),
  })
  .superRefine((v, c) => {
    if (v.endDate <= v.startDate) c.addIssue({ code: "custom", path: ["endDate"], message: "The term must end after it starts." });
    if (v.closesOn < v.opensOn) c.addIssue({ code: "custom", path: ["closesOn"], message: "The window must close after it opens." });
    if (v.lateEnabled === "yes" && (!v.lateUntil || v.lateUntil < v.closesOn)) c.addIssue({ code: "custom", path: ["lateUntil"], message: "Late enrollment must end after the window closes." });
  });
type Values = z.infer<typeof schema>;

type Ctx = { campId: string; busBase: string; timeZone: string; termManager: boolean };

export function TermPlanner({ ctx, terms, term, planning, settings }: { ctx: Ctx; terms: { id: string; name: string; status: Term["status"]; startDate: string; endDate: string }[]; term: Term | null; planning: TermPlanning | null; settings?: BusProgramSettings | null }) {
  const online = useOnline();
  const router = useRouter();
  const { exec, busy } = useBusAction();
  const [creating, setCreating] = useState(false);
  const ro = !ctx.termManager || term?.status === "closed";

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: term
      ? {
          name: term.name,
          startDate: term.startDate,
          endDate: term.endDate,
          opensOn: term.window.opensOn,
          closesOn: term.window.closesOn,
          closesAt: term.window.closesAt,
          lateEnabled: term.lateUntil ? "yes" : "no",
          lateUntil: term.lateUntil ?? "",
          grades: term.grades.join(", "),
          amOffset: String(term.amCutoff.dayOffset) as "-1" | "0",
          amTime: term.amCutoff.time,
          pmOffset: String(term.pmCutoff.dayOffset) as "-1" | "0",
          pmTime: term.pmCutoff.time,
          afterCutoffPolicy: term.afterCutoffPolicy,
        }
      : undefined,
  });
  const lateEnabled = useWatch({ control: form.control, name: "lateEnabled" });

  const save = form.handleSubmit(async (v) => {
    if (!term) return;
    const r = await exec(
      "save",
      () =>
        updateTermAction({
          campId: ctx.campId,
          termId: term.id,
          version: term.version,
          term: {
            name: v.name,
            startDate: v.startDate,
            endDate: v.endDate,
            window: { opensOn: v.opensOn, closesOn: v.closesOn, closesAt: v.closesAt },
            lateUntil: v.lateEnabled === "yes" ? v.lateUntil : undefined,
            grades: v.grades.split(",").map((g) => g.trim()).filter(Boolean),
            schools: term.schools,
            amCutoff: { dayOffset: Number(v.amOffset) as -1 | 0, time: v.amTime },
            pmCutoff: { dayOffset: Number(v.pmOffset) as -1 | 0, time: v.pmTime },
            afterCutoffPolicy: v.afterCutoffPolicy,
            timeZone: term.timeZone,
          },
        }),
      { success: "Term saved", onProblem: (p) => (p.errors?.length ? (showProblem(form, p), true) : false) },
    );
    return r;
  });

  const ready = planning?.readiness.every((x) => x.done);
  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Changes need a connection." /> : null}
      {!ctx.termManager ? (
        <Alert>
          <AlertDescription>You can view the term. Only the Bus Duty Coordinator or a camp admin can change it.</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        {terms.length ? (
          <div className="w-64">
            <PlainSelect id="tp-term" label="Term" value={term?.id ?? ""} onChange={(v) => router.push(`?termId=${v}`)} options={terms.map((t) => ({ value: t.id, label: `${t.name} (${t.status})` }))} />
          </div>
        ) : null}
        {ctx.termManager ? (
          <Button variant="outline" className="min-h-11" onClick={() => setCreating(true)}>
            <PlusIcon aria-hidden /> New term
          </Button>
        ) : null}
      </div>

      {!term || !planning ? (
        <EmptyState icon={CalendarIcon} title="No terms yet" description="Create the first term to open enrollment and plan buses." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <form noValidate onSubmit={save} className="grid gap-6 lg:col-span-2">
            <SectionCard title="Term and enrollment" action={<StatusBadge status={term.status === "published" ? "approved" : term.status === "draft" ? "draft" : "expired"} label={term.status === "published" ? "Published" : term.status === "draft" ? "Draft" : "Closed"} />}>
              <fieldset disabled={ro} className="grid gap-4">
                <TextField name="name" control={form.control} label="Name" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <DateField name="startDate" control={form.control} label="Term starts" />
                  <DateField name="endDate" control={form.control} label="Term ends" />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <DateField name="opensOn" control={form.control} label="Enrollment opens" />
                  <DateField name="closesOn" control={form.control} label="Enrollment closes" />
                  <TimeField name="closesAt" control={form.control} label="Closing time" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField name="lateEnabled" control={form.control} label="Late enrollment" options={[{ value: "yes", label: "Allowed, with approval" }, { value: "no", label: "Not allowed" }]} />
                  {lateEnabled === "yes" ? <DateField name="lateUntil" control={form.control} label="Late enrollment until" /> : null}
                </div>
                <TextField name="grades" control={form.control} label="Grades" description="Separate with commas, for example KG1, KG2, Grade 1." />
              </fieldset>
            </SectionCard>
            <SectionCard title="Ride-change cutoffs">
              <fieldset disabled={ro} className="grid gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField name="amOffset" control={form.control} label="Morning rides: cutoff day" options={[{ value: "-1", label: "The day before" }, { value: "0", label: "The same day" }]} />
                  <TimeField name="amTime" control={form.control} label="Morning cutoff time" />
                  <SelectField name="pmOffset" control={form.control} label="Afternoon rides: cutoff day" options={[{ value: "-1", label: "The day before" }, { value: "0", label: "The same day" }]} />
                  <TimeField name="pmTime" control={form.control} label="Afternoon cutoff time" />
                </div>
                <RadioCardField
                  name="afterCutoffPolicy"
                  control={form.control}
                  label="After the cutoff"
                  options={[
                    { value: "block", title: "Block changes", description: "Guardians call the coordinator for urgent changes." },
                    { value: "late_notice", title: "Allow, flagged late", description: "Volunteers see the change marked as late." },
                  ]}
                />
              </fieldset>
            </SectionCard>
            {!ro ? (
              <div>
                <SubmitButton type="submit" pending={busy === "save"} disabledReason={!online ? "You're offline." : undefined}>
                  Save term
                </SubmitButton>
              </div>
            ) : null}
          </form>

          <div className="grid content-start gap-6">
            {settings ? <EtaSettingCard campId={ctx.campId} settings={settings} readOnly={!ctx.termManager} /> : null}
            <SectionCard title="Ready to publish?">
              <ul className="grid gap-2">
                {planning.readiness.map((r) => (
                  <li key={r.key} className="flex items-center gap-2 text-sm">
                    {r.done ? <CheckCircle2Icon className="size-4 text-success" aria-hidden /> : <CircleIcon className="size-4 text-muted-foreground" aria-hidden />}
                    <span>{r.label}</span>
                    <span className="sr-only">{r.done ? "done" : "not done"}</span>
                  </li>
                ))}
              </ul>
              {ctx.termManager && term.status === "draft" ? (
                <ConfirmDialog
                  trigger={<Button className="mt-4 min-h-11" disabled={!ready || !online}>Publish term</Button>}
                  title={`Publish ${term.name}?`}
                  description="Enrollment opens on the dates set and families can see the term."
                  confirmLabel="Publish"
                  onConfirm={async () => (await exec("publish", () => publishTermAction({ campId: ctx.campId, termId: term.id, version: term.version, key: newKey() }), { success: "Term published" })).ok}
                />
              ) : null}
              {ctx.termManager && term.status === "published" ? (
                <ConfirmDialog
                  trigger={<Button variant="outline" className="mt-4 min-h-11" disabled={!online}>Close term</Button>}
                  title={`Close ${term.name}?`}
                  description="The term becomes read-only. Shifts and credits are kept for reporting."
                  confirmLabel="Close term"
                  tone="destructive"
                  requireText="CLOSE"
                  onConfirm={async () => (await exec("close", () => closeTermAction({ campId: ctx.campId, termId: term.id, version: term.version }), { success: "Term closed" })).ok}
                />
              ) : null}
              {!ready && term.status === "draft" ? <p className="mt-2 text-sm text-muted-foreground">Finish every item before publishing.</p> : null}
            </SectionCard>
            <SectionCard title="Capacity">
              <p className="text-sm">
                <span className="text-2xl font-semibold tabular-nums">{planning.busesAssigned}</span> of {planning.busesNeeded} buses needed at the busiest run
              </p>
              <DataTable columns={[{ id: "r", header: "Route", cell: (r: { routeName: string; seats: number }) => r.routeName }, { id: "s", header: "Seats", align: "end", cell: (r) => <span className="tabular-nums">{r.seats}</span> }]} rows={planning.routeCapacity} getRowId={(r) => r.routeName} mobile="table" bare />
              <ButtonLink href={`${ctx.busBase}/coordinator/routes`} variant="outline" size="sm" className="mt-3 min-h-11">
                Routes and buses
              </ButtonLink>
            </SectionCard>
            <SectionCard title="Quotas and exemptions">
              <p className="text-sm">{planning.quotas.requiredShifts} shifts per household by default.</p>
              <ul className="mt-1 text-sm text-muted-foreground">{planning.quotas.tiers.map((t) => <li key={t.label}>{t.label}: {t.shifts} shifts</li>)}</ul>
              <p className="mt-2 text-sm">{planning.exemptions} active exemptions.</p>
              <ButtonLink href={`${ctx.busBase}/coordinator/rules`} variant="outline" size="sm" className="mt-3 min-h-11">
                Rules and exemptions
              </ButtonLink>
            </SectionCard>
          </div>

          <SectionCard title="Grades and counts" className="lg:col-span-1">
            <DataTable columns={[{ id: "g", header: "Grade", cell: (r: { grade: string; children: number }) => r.grade }, { id: "c", header: "Children", align: "end", cell: (r) => <span className="tabular-nums">{r.children}</span> }]} rows={planning.grades} getRowId={(r) => r.grade} mobile="table" bare />
          </SectionCard>
          <SectionCard title="Demand by day" className="lg:col-span-2">
            <DataTable
              columns={[
                { id: "d", header: "Day", cell: (r: TermPlanning["demandByDay"][number]) => weekdayLong[r.weekday] },
                { id: "am", header: "Morning riders", align: "end", cell: (r) => <span className="tabular-nums">{r.am}</span> },
                { id: "pm", header: "Afternoon riders", align: "end", cell: (r) => <span className="tabular-nums">{r.pm}</span> },
              ]}
              rows={planning.demandByDay}
              getRowId={(r) => r.weekday}
              mobile="table"
              bare
            />
          </SectionCard>
        </div>
      )}

      {creating ? <CreateTerm campId={ctx.campId} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); router.push(`?termId=${id}`); }} /> : null}
    </div>
  );
}

const createSchema = z.object({ name: z.string().min(1, "Name the term.").max(80), startDate: date, endDate: date }).refine((v) => v.endDate > v.startDate, { path: ["endDate"], message: "The term must end after it starts." });

function CreateTerm({ campId, onClose, onCreated }: { campId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const form = useForm<z.infer<typeof createSchema>>({ resolver: zodResolver(createSchema), defaultValues: { name: "", startDate: "", endDate: "" } });
  const [pending, setPending] = useState(false);
  const submit = form.handleSubmit(async (v) => {
    setPending(true);
    const r = await createTermAction({ campId, ...v });
    setPending(false);
    if (r.ok) onCreated(r.data.id);
    else showProblem(form, r.problem);
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New term"
      description="It starts as a draft with the current term's settings copied in."
      footer={
        <SubmitButton type="submit" form="new-term" pending={pending}>
          Create draft
        </SubmitButton>
      }
    >
      <form id="new-term" noValidate onSubmit={submit} className="grid gap-4">
        <TextField name="name" control={form.control} label="Name" />
        <DateField name="startDate" control={form.control} label="Starts" />
        <DateField name="endDate" control={form.control} label="Ends" />
      </form>
    </ResponsiveDialog>
  );
}
