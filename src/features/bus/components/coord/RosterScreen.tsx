"use client";

// BUS-14 Roster: shift templates, blackouts and holidays, generate with fair rotation (preview first), roster versions,
// every shift with assign and remove, and Bus Duty Assistant suggestions on Premium. Every change bumps the roster
// version of the affected bus and posts it to that bus channel (the mock does this in rosterChange).

import { CalendarOffIcon, PlusIcon, SparklesIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DatePicker, TimeSelect } from "@/components/forms/fields-advanced";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { Blackout, RosterPreview, RosterSuggestion, RosterVersion, Shift, ShiftTemplate, TermBus, Weekday } from "@/lib/api/domains/bus/types";
import { WEEKDAYS } from "@/lib/api/domains/bus/types";
import type { Problem } from "@/lib/api/problem";
import { formatInZone } from "@/lib/format/date";
import {
  addBlackoutAction,
  assignVolunteerAction,
  decideSuggestionAction,
  deleteTemplateAction,
  generateRosterAction,
  previewRosterAction,
  removeAssignmentAction,
  removeBlackoutAction,
  saveTemplateAction,
} from "../../actions";
import { directionLabel, problemText, shiftStatusBadge, weekdayShort } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";
import { AskAssistantLink } from "@/features/ai";

type Ctx = { campId: string; timeZone: string; termId: string; termStart: string; termEnd: string; aiHref?: string };
type Data = {
  templates: ShiftTemplate[];
  blackouts: { items: Blackout[]; holidays: { date: string; name: string }[] };
  versions: RosterVersion[];
  shifts: { items: Shift[]; total: number; volunteers: { id: string; name: string; houseNumber?: string }[] };
  buses: TermBus[];
  suggestions: RosterSuggestion[] | null;
};
type Filters = { busId?: string; date?: string; staffing?: "under"; page: number };
type Ai = { available: boolean; gate: ReactNode };

/** Calendar dates (YYYY-MM-DD) show as-is; the zone argument keeps call sites uniform. */
const day = (d: string, _tz: string, f: "date" | "dateLong" = "date") => formatInZone(`${d}T12:00:00Z`, f, "UTC");

export function RosterScreen({ ctx, data, filters, ai }: { ctx: Ctx; data: Data; filters: Filters; ai: Ai }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [tplEdit, setTplEdit] = useState<ShiftTemplate | "new" | null>(null);
  const [blackoutOpen, setBlackoutOpen] = useState(false);
  const [assign, setAssign] = useState<Shift | null>(null);
  const [remove, setRemove] = useState<{ shift: Shift; v: Shift["volunteers"][number] } | null>(null);

  const href = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) if (v) q.set(k, v); else q.delete(k);
    if (!("page" in patch)) q.delete("page");
    const s = q.toString();
    return s ? `${pathname}?${s}` : pathname;
  };

  const shiftCols: DataColumn<Shift>[] = [
    { id: "when", header: "Shift", cell: (s) => <span className="font-medium">{day(s.date, ctx.timeZone)} · {directionLabel(s.direction)} {s.start}</span> },
    { id: "bus", header: "Bus", cell: (s) => s.busName },
    { id: "staff", header: "Staffed", align: "end", cell: (s) => <span className={`tabular-nums ${s.staffing.filled < s.staffing.required ? "font-semibold text-destructive" : ""}`}>{s.staffing.filled} of {s.staffing.required}</span> },
    {
      id: "vols",
      header: "Volunteers",
      cell: (s) =>
        s.volunteers.length ? (
          <ul className="flex flex-wrap gap-1">
            {s.volunteers.map((v) => (
              <li key={v.assignmentId}>
                <Button size="sm" variant="outline" className="min-h-11" aria-label={`Remove ${v.name}`} onClick={() => setRemove({ shift: s, v })}>
                  {v.name} <Trash2Icon aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-muted-foreground">Nobody yet</span>
        ),
    },
    { id: "status", header: "Status", cell: (s) => <StatusBadge {...shiftStatusBadge[s.status]} size="sm" />, hideOnMobile: true },
    {
      id: "act",
      header: <span className="sr-only">Assign</span>,
      align: "end",
      cell: (s) => (s.status !== "cancelled" ? <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setAssign(s)}>Assign</Button> : null),
    },
  ];

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Roster changes need a connection." /> : null}

      <SectionCard title="Bus Duty Assistant" action={ctx.aiHref ? <AskAssistantLink href={ctx.aiHref} label="Open in Connect AI" /> : <SparklesIcon aria-hidden className="size-4 text-muted-foreground" />}>
        {ai.available ? <Suggestions ctx={ctx} items={data.suggestions} /> : ai.gate}
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Shift templates" action={<Button size="sm" variant="outline" className="min-h-11" onClick={() => setTplEdit("new")}><PlusIcon aria-hidden /> Add</Button>}>
          {data.templates.length ? (
            <ul className="divide-y">
              {data.templates.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">{t.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {directionLabel(t.direction)} · {t.start} to {t.end} · {t.staffing} {t.staffing === 1 ? "volunteer" : "volunteers"}
                    </p>
                  </div>
                  <div className="flex">
                    <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setTplEdit(t)}>Edit</Button>
                    <ConfirmDialog
                      trigger={<Button size="icon" variant="ghost" className="size-11" aria-label={`Delete ${t.name}`}><Trash2Icon aria-hidden /></Button>}
                      title={`Delete ${t.name}?`}
                      description="Shifts already made from it stay. New rosters won't use it."
                      confirmLabel="Delete template"
                      tone="destructive"
                      onConfirm={async () => (await exec(`dt-${t.id}`, () => deleteTemplateAction({ campId: ctx.campId, termId: ctx.termId, templateId: t.id }), { success: "Template deleted" })).ok}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No templates yet. Add one for each run, such as AM pickup.</p>
          )}
        </SectionCard>

        <SectionCard title="Blackouts and holidays" action={<Button size="sm" variant="outline" className="min-h-11" onClick={() => setBlackoutOpen(true)}><PlusIcon aria-hidden /> Blackout</Button>}>
          {data.blackouts.items.length || data.blackouts.holidays.length ? (
            <ul className="divide-y">
              {data.blackouts.items.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">{day(b.date, ctx.timeZone, "dateLong")}</p>
                    <p className="text-sm text-muted-foreground">{b.reason}</p>
                  </div>
                  <ConfirmDialog
                    trigger={<Button size="icon" variant="ghost" className="size-11" aria-label={`Remove blackout on ${day(b.date, ctx.timeZone)}`}><Trash2Icon aria-hidden /></Button>}
                    title="Remove this blackout?"
                    description="Shifts on this date can be generated and claimed again."
                    confirmLabel="Remove"
                    onConfirm={async () => (await exec(`rb-${b.id}`, () => removeBlackoutAction({ campId: ctx.campId, termId: ctx.termId, blackoutId: b.id }), { success: "Blackout removed" })).ok}
                  />
                </li>
              ))}
              {data.blackouts.holidays.map((h) => (
                <li key={h.date} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">{day(h.date, ctx.timeZone, "dateLong")}</p>
                    <p className="text-sm text-muted-foreground">{h.name}</p>
                  </div>
                  <StatusBadge status="draft" label="School holiday" size="sm" />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CalendarOffIcon} title="No blackouts" description="Add days with no buses, such as a training day." />
          )}
        </SectionCard>
      </div>

      <GenerateCard ctx={ctx} templates={data.templates} buses={data.buses} />

      <SectionCard title="Roster versions">
        {data.versions.length ? (
          <ol className="divide-y">
            {data.versions.slice(0, 8).map((v) => (
              <li key={v.version} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-medium">Version {v.version}</span> · {v.summary}
                </span>
                <span className="text-muted-foreground">
                  {v.actor} · {formatInZone(v.at, "datetime", ctx.timeZone)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No roster yet. Generate one above.</p>
        )}
      </SectionCard>

      <SectionCard title="Shifts">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="w-44">
            <PlainSelect id="rf-bus" label="Bus" value={filters.busId ?? "all"} onChange={(v) => router.push(href({ busId: v === "all" ? undefined : v }))} options={[{ value: "all", label: "All buses" }, ...data.buses.map((b) => ({ value: b.id, label: b.name }))]} />
          </div>
          <div className="grid w-48 gap-1.5">
            <Label htmlFor="rf-date">Date</Label>
            <DatePicker id="rf-date" value={filters.date} clearable onChange={(v) => router.push(href({ date: v || undefined }))} />
          </div>
          <Label className="flex min-h-11 items-center gap-3">
            <Switch checked={filters.staffing === "under"} onCheckedChange={(v) => router.push(href({ staffing: v ? "under" : undefined }))} /> Under-staffed only
          </Label>
        </div>
        <DataTable
          columns={shiftCols}
          rows={data.shifts.items}
          getRowId={(s) => s.id}
          page={filters.page}
          pageSize={20}
          total={data.shifts.total}
          bare
          caption="Shifts in this term"
          empty={<EmptyState icon={UsersIcon} title="No shifts match" description={filters.busId || filters.date || filters.staffing ? "Clear a filter to see more." : "Generate a roster to create shifts."} />}
        />
      </SectionCard>

      {tplEdit ? (
        <TemplateDialog
          template={tplEdit === "new" ? null : tplEdit}
          timeZone={ctx.timeZone}
          pending={busy === "tpl"}
          onClose={() => setTplEdit(null)}
          onSave={async (t, setError) =>
            (await exec("tpl", () => saveTemplateAction({ campId: ctx.campId, termId: ctx.termId, templateId: tplEdit === "new" ? undefined : tplEdit.id, template: t }), { success: "Template saved", onProblem: (p) => (setError(problemText(p)), true) })).ok && setTplEdit(null)
          }
        />
      ) : null}
      {blackoutOpen ? <BlackoutDialog ctx={ctx} onClose={() => setBlackoutOpen(false)} /> : null}
      {assign ? <AssignDialog ctx={ctx} shift={assign} volunteers={data.shifts.volunteers} onClose={() => setAssign(null)} /> : null}
      {remove ? <RemoveDialog ctx={ctx} shift={remove.shift} v={remove.v} onClose={() => setRemove(null)} /> : null}
    </div>
  );
}

function Suggestions({ ctx, items }: { ctx: Ctx; items: RosterSuggestion[] | null }) {
  const { exec, busy } = useBusAction();
  if (items === null)
    return (
      <Alert>
        <AlertDescription>Suggestions aren’t available right now. The roster works as usual.</AlertDescription>
      </Alert>
    );
  if (!items.length) return <p className="text-sm text-muted-foreground">No suggestions. The roster looks balanced.</p>;
  return (
    <ul className="grid gap-3">
      {items.map((s) => (
        <li key={s.id} className="rounded-md border p-3">
          <p className="font-medium">{s.title}</p>
          <p className="text-sm text-muted-foreground">{s.detail}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" className="min-h-11" disabled={busy === s.id} onClick={() => void exec(s.id, () => decideSuggestionAction({ campId: ctx.campId, termId: ctx.termId, suggestionId: s.id, decision: "accept" }), { success: "Suggestion applied" })}>
              Apply
            </Button>
            <Button size="sm" variant="ghost" className="min-h-11" disabled={busy === s.id} onClick={() => void exec(s.id, () => decideSuggestionAction({ campId: ctx.campId, termId: ctx.termId, suggestionId: s.id, decision: "dismiss" }), { success: "Dismissed" })}>
              Dismiss
            </Button>
          </div>
        </li>
      ))}
      <li className="text-xs text-muted-foreground">Suggestions are a starting point. Nothing changes until you apply one.</li>
    </ul>
  );
}

function GenerateCard({ ctx, templates, buses }: { ctx: Ctx; templates: ShiftTemplate[]; buses: TermBus[] }) {
  const { exec, busy } = useBusAction();
  const [templateIds, setTemplateIds] = useState(templates.map((t) => t.id));
  const [weekdays, setWeekdays] = useState<Weekday[]>([...WEEKDAYS]);
  const [from, setFrom] = useState(ctx.termStart);
  const [to, setTo] = useState(ctx.termEnd);
  const [skipHolidays, setSkipHolidays] = useState(true);
  const [fairRotation, setFairRotation] = useState(true);
  const [strategy, setStrategy] = useState<"rotate" | "balance_quota">("rotate");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<RosterPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onProblem = (p: Problem) => (setError(problemText(p)), true);

  const run = () => {
    setError(null);
    if (from > to) return setError("The range must end after it starts.");
    const staffingOverrides = Object.entries(overrides).filter(([, v]) => v).map(([busId, v]) => ({ busId, staffing: Number(v) }));
    if (staffingOverrides.some((o) => !Number.isInteger(o.staffing) || o.staffing < 1 || o.staffing > 6)) return setError("Staffing per bus runs from 1 to 6.");
    void exec("rprev", () => previewRosterAction({ campId: ctx.campId, termId: ctx.termId, input: { templateIds, weekdays, range: { from, to }, skipHolidays, fairRotation, strategy, staffingOverrides } }), { refresh: false, onOk: setPreview, onProblem });
  };

  return (
    <SectionCard title="Generate roster">
      {templates.length ? (
        <div className="grid gap-4">
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Shift templates</legend>
            <div className="flex flex-wrap gap-x-4">
              {templates.map((t) => (
                <Label key={t.id} className="flex min-h-11 items-center gap-2 font-normal">
                  <Checkbox checked={templateIds.includes(t.id)} onCheckedChange={(on) => setTemplateIds(on ? [...templateIds, t.id] : templateIds.filter((x) => x !== t.id))} /> {t.name}
                </Label>
              ))}
            </div>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Weekdays</legend>
            <div className="flex flex-wrap gap-x-4">
              {WEEKDAYS.map((d) => (
                <Label key={d} className="flex min-h-11 items-center gap-2 font-normal">
                  <Checkbox checked={weekdays.includes(d)} onCheckedChange={(on) => setWeekdays(on ? [...weekdays, d] : weekdays.filter((x) => x !== d))} /> {weekdayShort[d]}
                </Label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="g-from">From</Label>
              <DatePicker id="g-from" value={from} onChange={setFrom} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="g-to">To</Label>
              <DatePicker id="g-to" value={to} onChange={setTo} />
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Label className="flex min-h-11 items-center gap-3">
              <Switch checked={skipHolidays} onCheckedChange={(v) => setSkipHolidays(Boolean(v))} /> Skip school holidays and blackouts
            </Label>
            <Label className="flex min-h-11 items-center gap-3">
              <Switch checked={fairRotation} onCheckedChange={(v) => setFairRotation(Boolean(v))} /> Fair rotation
            </Label>
          </div>
          <div className="w-full sm:w-72">
            <PlainSelect id="g-strat" label="Fill strategy" value={strategy} onChange={(v) => setStrategy(v as typeof strategy)} options={[{ value: "rotate", label: "Rotate evenly" }, { value: "balance_quota", label: "Fill quotas first" }]} />
          </div>
          {buses.length ? (
            <details>
              <summary className="cursor-pointer text-sm font-medium">Volunteers per shift, by bus</summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                {buses.map((b) => (
                  <div key={b.id} className="grid gap-1.5">
                    <Label htmlFor={`ov-${b.id}`}>{b.name} (needs {b.adultsRequired})</Label>
                    <Input id={`ov-${b.id}`} inputMode="numeric" className="min-h-11" placeholder={String(b.adultsRequired)} value={overrides[b.id] ?? ""} onChange={(e) => setOverrides({ ...overrides, [b.id]: e.target.value })} />
                  </div>
                ))}
              </div>
            </details>
          ) : null}
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {preview ? (
            <Alert>
              <AlertTitle>
                {preview.shifts} shifts, {preview.slots} places
              </AlertTitle>
              <AlertDescription>
                <ul className="mt-1 list-disc ps-5">
                  <li>
                    Shifts per volunteer: fewest {preview.fairness.min}, typical {preview.fairness.median}, most {preview.fairness.max}. Most repeated: {preview.fairness.mostRepeated}.
                  </li>
                  <li>{preview.gaps.length ? `${preview.gaps.length} gaps: ${preview.gaps.slice(0, 3).map((g) => g.label).join("; ")}${preview.gaps.length > 3 ? "…" : ""}` : "No gaps."}</li>
                  {preview.conflicts.length ? <li>Conflicts: {preview.conflicts.map((c) => c.label).join("; ")}</li> : null}
                  <li>{preview.manifestsChanged} manifests will change. Each bus gets a new roster version, posted to its channel.</li>
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="min-h-11" disabled={busy === "rprev"} onClick={run}>
              Preview roster
            </Button>
            {preview ? (
              <ConfirmDialog
                trigger={<Button className="min-h-11" disabled={busy === "rgen"}>Generate</Button>}
                title="Generate this roster?"
                description="Open shifts are created and volunteers are told. Shifts already claimed are kept."
                confirmLabel="Generate"
                onConfirm={async () => {
                  const r = await exec("rgen", () => generateRosterAction({ campId: ctx.campId, termId: ctx.termId, previewId: preview.previewId, key: newKey() }), { success: (v) => `Roster version ${v.version} published`, onProblem });
                  if (r.ok) setPreview(null);
                  return r.ok;
                }}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Add a shift template first.</p>
      )}
    </SectionCard>
  );
}

function TemplateDialog({ template, timeZone, pending, onClose, onSave }: { template: ShiftTemplate | null; timeZone: string; pending: boolean; onClose: () => void; onSave: (t: Omit<ShiftTemplate, "id" | "version">, setError: (e: string) => void) => void }) {
  const [name, setName] = useState(template?.name ?? "");
  const [direction, setDirection] = useState<ShiftTemplate["direction"]>(template?.direction ?? "am");
  const [start, setStart] = useState(template?.start ?? "07:00");
  const [end, setEnd] = useState(template?.end ?? "08:15");
  const [staffing, setStaffing] = useState(String(template?.staffing ?? 2));
  const [error, setError] = useState<string | null>(null);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={template ? "Edit shift template" : "New shift template"}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>Cancel</Button>
          <Button
            className="min-h-11"
            disabled={pending}
            onClick={() => {
              setError(null);
              if (!name.trim()) return setError("Name the shift.");
              if (end <= start) return setError("The shift must end after it starts.");
              const n = Number(staffing);
              if (!Number.isInteger(n) || n < 1 || n > 6) return setError("Volunteers per shift runs from 1 to 6.");
              onSave({ name: name.trim(), direction, start, end, timeZone, staffing: n }, setError);
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="tp-name">Name</Label>
          <Input placeholder="Template name" id="tp-name" className="min-h-11" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <PlainSelect id="tp-dir" label="Run" value={direction} onChange={(v) => setDirection(v as ShiftTemplate["direction"])} options={[{ value: "am", label: "Morning (AM)" }, { value: "pm", label: "Afternoon (PM)" }, { value: "other", label: "Other" }]} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="tp-start">Starts</Label>
            <TimeSelect id="tp-start" value={start} stepMinutes={5} onChange={setStart} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tp-end">Ends</Label>
            <TimeSelect id="tp-end" value={end} stepMinutes={5} onChange={setEnd} />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="tp-staff">Volunteers per shift</Label>
          <Input placeholder="2" id="tp-staff" inputMode="numeric" className="min-h-11" value={staffing} onChange={(e) => setStaffing(e.target.value)} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

function BlackoutDialog({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const { exec, busy } = useBusAction();
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async (confirm: boolean) => {
    setError(null);
    if (!date) return setError("Pick a date.");
    if (!reason.trim()) return setError("Give a reason.");
    const r = await exec("bo", () => addBlackoutAction({ campId: ctx.campId, termId: ctx.termId, date, reason: reason.trim(), confirm }), {
      success: "Blackout added",
      onProblem: (p) => (p.code === "shifts_claimed" ? setWarning(problemText(p)) : setError(problemText(p)), true),
    });
    if (r.ok) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add a blackout day"
      description="No shifts run on this date."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>Cancel</Button>
          <Button className="min-h-11" variant={warning ? "destructive" : "default"} disabled={busy === "bo"} onClick={() => void save(Boolean(warning))}>
            {warning ? "Release them and add" : "Add blackout"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="bo-date">Date</Label>
          <DatePicker id="bo-date" value={date} onChange={(v) => { setDate(v); setWarning(null); }} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="bo-reason">Reason</Label>
          <Input placeholder="Why is this date blocked?" id="bo-reason" className="min-h-11" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        {warning ? (
          <Alert variant="destructive">
            <AlertDescription>{warning}</AlertDescription>
          </Alert>
        ) : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

function AssignDialog({ ctx, shift, volunteers, onClose }: { ctx: Ctx; shift: Shift; volunteers: { id: string; name: string; houseNumber?: string }[]; onClose: () => void }) {
  const { exec, busy } = useBusAction();
  const [userId, setUserId] = useState("");
  const [reason, setReason] = useState("");
  const [override, setOverride] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const options = volunteers.filter((v) => !shift.volunteers.some((x) => x.userId === v.id)).map((v) => ({ value: v.id, label: v.houseNumber ? `${v.name} · House ${v.houseNumber}` : v.name }));
  const save = async () => {
    setError(null);
    if (!userId) return setError("Choose a volunteer.");
    if (override && !reason.trim()) return setError("Give a reason for the override.");
    const r = await exec("as", () => assignVolunteerAction({ campId: ctx.campId, shiftId: shift.id, userId, reason: reason.trim() || undefined, override: Boolean(override), key: newKey() }), {
      success: "Volunteer assigned",
      onProblem: (p) => (p.code === "quota_cap" ? setOverride(problemText(p)) : setError(problemText(p)), true),
    });
    if (r.ok) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Assign a volunteer"
      description={`${shift.busName} · ${day(shift.date, ctx.timeZone)} · ${directionLabel(shift.direction)} ${shift.start}. ${shift.staffing.filled} of ${shift.staffing.required} filled.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>Cancel</Button>
          <Button className="min-h-11" disabled={busy === "as"} onClick={() => void save()}>
            {override ? "Assign anyway" : "Assign"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {options.length ? (
          <PlainSelect id="as-user" label="Volunteer" value={userId} onChange={(v) => { setUserId(v); setOverride(null); }} options={options} />
        ) : (
          <p className="text-sm text-muted-foreground">Everyone who can do bus duty is already on this shift.</p>
        )}
        {override ? (
          <Alert>
            <AlertDescription>{override}</AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="as-reason">Reason {override ? "" : "(optional)"}</Label>
          <Textarea placeholder="Why this assignment?" id="as-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

function RemoveDialog({ ctx, shift, v, onClose }: { ctx: Ctx; shift: Shift; v: Shift["volunteers"][number]; onClose: () => void }) {
  const { exec, busy } = useBusAction();
  const [reason, setReason] = useState("");
  const [below, setBelow] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    if (!reason.trim()) return setError("Give a reason.");
    const r = await exec("rm", () => removeAssignmentAction({ campId: ctx.campId, shiftId: shift.id, assignmentId: v.assignmentId, reason: reason.trim(), confirm: Boolean(below) }), {
      success: `${v.name} removed`,
      onProblem: (p) => (p.code === "below_minimum" ? setBelow(problemText(p)) : setError(problemText(p)), true),
    });
    if (r.ok) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Remove ${v.name}?`}
      description={`${shift.busName} · ${day(shift.date, ctx.timeZone)} · ${directionLabel(shift.direction)}. They're told why.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" className="min-h-11" disabled={busy === "rm"} onClick={() => void save()}>
            {below ? "Remove anyway" : "Remove"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {below ? (
          <Alert variant="destructive">
            <AlertDescription>{below}</AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="rm-reason">Reason</Label>
          <Textarea placeholder="Why remove this volunteer?" id="rm-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}
