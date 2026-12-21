"use client";

// Shared pieces for Batch 3 (customers, jobs and money): the audit trail, the line-item editor and table, the dispatch
// dialog with its live clash check, the digital-form filler and the job progress line. Money stays in minor units;
// what's typed is converted with toMinor and checked again on the server.

import { useEffect, useState } from "react";
import { CheckIcon, HistoryIcon, PlusIcon, ShieldAlertIcon, Trash2Icon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateInput, SelectInput, TextArea, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { formatMoney } from "@/lib/format/money";
import type { AuditEntry, Business, DispatchConflict, FormField, JobForm, JobStatus, LineItem, Resource, ServiceItem, Totals } from "@/lib/api/domains/businesses/types";
import { cn } from "@/lib/utils";
import { checkDispatchAction } from "../actions";
import { bpsLabel, fromMinor, JOB_STEPS, lineTotals, toBps, toMinor } from "../labels";

export const timeOf = (b: Business, iso: string) => formatInZone(iso, "time", b.timeZone);
export const dateOfIso = (b: Business, iso: string) => localDateInZone(new Date(iso), b.timeZone);
export const whenText = (b: Business, start?: string, end?: string) => (start ? `${formatInZone(start, "date", b.timeZone)}, ${timeOf(b, start)}${end ? `–${timeOf(b, end)}` : ""}` : "Not scheduled yet");
/** Quarter-hour start times, 06:00 to 21:45. */
export const TIMES = Array.from({ length: 64 }, (_, i) => {
  const t = `${String(6 + Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
  return { value: t, label: t };
});
export const LENGTHS = ["30", "45", "60", "90", "120", "180", "240", "300", "360", "480", "600"].map((m) => ({ value: m, label: Number(m) < 60 ? `${m} min` : `${Number(m) / 60} h` }));
const STATUS_WORD: Record<string, string> = { partially_paid: "partly paid", in_progress: "in progress" };
const word = (s?: string) => (s ? (STATUS_WORD[s] ?? s.replace("_", " ")) : "");

// ---- Audit trail ---------------------------------------------------------------------------------------------------------

/** Every recorded state change, newest first. Nobody can edit or remove an entry. */
export function AuditTrail({ business: b, entries, title = "History" }: { business: Business; entries: AuditEntry[]; title?: string }) {
  return (
    <section aria-labelledby="audit-h" className="rounded-card border bg-card p-4 shadow-card sm:p-6">
      <h2 id="audit-h" className="flex items-center gap-2 font-heading text-lg font-semibold">
        <HistoryIcon aria-hidden className="size-5 text-muted-foreground" />
        {title}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Every change of status, who made it and when. Entries can&rsquo;t be edited or removed.</p>
      {entries.length ? (
        <ol className="mt-4 space-y-4 border-l pl-4">
          {entries.map((e) => (
            <li key={e.id} className="relative">
              <span aria-hidden className="absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full bg-primary" />
              <p className="font-medium">
                {e.from && e.from !== e.to ? (
                  <>
                    {capital(word(e.from))} → {word(e.to)}
                  </>
                ) : (
                  capital(word(e.to))
                )}
              </p>
              {e.note ? <p className="text-sm">{e.note}</p> : null}
              <p className="text-sm text-muted-foreground">
                {e.by} · {formatInZone(e.at, "datetime", b.timeZone)}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Nothing has changed yet.</p>
      )}
    </section>
  );
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- Lines ---------------------------------------------------------------------------------------------------------------

export type LineDraft = { key: string; description: string; serviceId?: string; quantity: string; unit: string; tax: string };
let lineSeq = 0;
export const blankLine = (b: Business, sv?: ServiceItem): LineDraft => ({ key: `l${++lineSeq}`, description: sv?.name ?? "", serviceId: sv?.id, quantity: "1", unit: sv ? fromMinor(sv.price.amountMinor) : "", tax: sv ? String(sv.taxRateBps / 100) : b.currency === "AED" ? "5" : "0" });
export const draftsOf = (lines: LineItem[]): LineDraft[] => lines.map((l) => ({ key: `l${++lineSeq}`, description: l.description, serviceId: l.serviceId, quantity: String(l.quantity), unit: fromMinor(l.unit.amountMinor), tax: String(l.taxRateBps / 100) }));
/** Parsed lines, or the first problem to show. */
export function parseLines(lines: LineDraft[]): { lines: { description: string; serviceId?: string; quantity: number; unitMinor: number; taxRateBps: number }[]; error?: string } {
  const out = [];
  for (const [i, l] of lines.entries()) {
    const quantity = Number(l.quantity);
    const unitMinor = toMinor(l.unit);
    const taxRateBps = toBps(l.tax);
    if (!l.description.trim()) return { lines: [], error: `Line ${i + 1}: describe the work.` };
    if (!(quantity > 0) || !/^\d+(\.\d{1,2})?$/.test(l.quantity.trim())) return { lines: [], error: `Line ${i + 1}: enter a quantity like 1 or 2.5.` };
    if (unitMinor === null) return { lines: [], error: `Line ${i + 1}: enter a price like 250 or 250.50.` };
    if (taxRateBps === null) return { lines: [], error: `Line ${i + 1}: enter a tax rate from 0 to 50.` };
    out.push({ description: l.description.trim(), serviceId: l.serviceId, quantity, unitMinor, taxRateBps });
  }
  if (!out.length) return { lines: [], error: "Add at least one line." };
  return { lines: out };
}

/** Editable lines with live totals. Picking a service fills its name, price and tax. */
export function LineEditor({ business: b, lines, onChange, services, error }: { business: Business; lines: LineDraft[]; onChange: (l: LineDraft[]) => void; services: ServiceItem[]; error?: string }) {
  const set = (k: string, patch: Partial<LineDraft>) => onChange(lines.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  const parsed = lines.map((l) => ({ quantity: Number(l.quantity) || 0, unitMinor: toMinor(l.unit) ?? 0, taxRateBps: toBps(l.tax) ?? 0 }));
  const t = lineTotals(parsed);
  const m = (n: number) => formatMoney({ amountMinor: n, currency: b.currency });
  const active = services.filter((s) => s.active);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 font-medium">Lines</legend>
      {lines.map((l, i) => (
        <div key={l.key} className="space-y-3 rounded-control border p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted-foreground">Line {i + 1}</span>
            {lines.length > 1 ? (
              <Button size="sm" variant="ghost" onClick={() => onChange(lines.filter((x) => x.key !== l.key))} aria-label={`Remove line ${i + 1}`}>
                <Trash2Icon aria-hidden />
                Remove
              </Button>
            ) : null}
          </div>
          {active.length ? (
            <SelectInput
              id={`ln-svc-${l.key}`}
              label="Service (optional)"
              value={l.serviceId ?? ""}
              onChange={(v) => {
                const sv = active.find((s) => s.id === v);
                set(l.key, sv ? { serviceId: sv.id, description: sv.name, unit: fromMinor(sv.price.amountMinor), tax: String(sv.taxRateBps / 100) } : { serviceId: undefined });
              }}
              options={[{ value: "", label: "Something else" }, ...active.map((s) => ({ value: s.id, label: s.name }))]}
            />
          ) : null}
          <TextInput id={`ln-d-${l.key}`} label="Description" value={l.description} onChange={(description) => set(l.key, { description })} maxLength={200} />
          <div className="grid grid-cols-3 gap-3">
            <TextInput id={`ln-q-${l.key}`} label="Quantity" value={l.quantity} onChange={(quantity) => set(l.key, { quantity })} />
            <TextInput id={`ln-u-${l.key}`} label={`Price (${b.currency})`} value={l.unit} onChange={(unit) => set(l.key, { unit })} />
            <TextInput id={`ln-t-${l.key}`} label="Tax %" value={l.tax} onChange={(tax) => set(l.key, { tax })} />
          </div>
        </div>
      ))}
      <Button variant="outline" onClick={() => onChange([...lines, blankLine(b)])} disabled={lines.length >= 40}>
        <PlusIcon aria-hidden />
        Add a line
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <dl className="ml-auto grid max-w-xs grid-cols-2 gap-1 text-sm" aria-live="polite">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="tabular text-right">{m(t.subtotal)}</dd>
        <dt className="text-muted-foreground">Tax</dt>
        <dd className="tabular text-right">{m(t.tax)}</dd>
        <dt className="font-medium">Total</dt>
        <dd className="tabular text-right font-semibold">{m(t.total)}</dd>
      </dl>
    </fieldset>
  );
}

/** Read-only lines with totals (quotes, invoices, the portal). */
export function LinesTable({ lines, totals, caption, extra }: { lines: LineItem[]; totals: Totals; caption: string; extra?: { label: string; value: React.ReactNode }[] }) {
  return (
    <>
      <div className="hidden md:block">
        <Table>
          <TableCaption className="sr-only">{caption}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Description</TableHead>
              <TableHead scope="col" className="text-right">Qty</TableHead>
              <TableHead scope="col" className="text-right">Price</TableHead>
              <TableHead scope="col" className="text-right">Tax</TableHead>
              <TableHead scope="col" className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-normal">{l.description}</TableCell>
                <TableCell className="tabular text-right">{l.quantity}</TableCell>
                <TableCell className="text-right"><MoneyText value={l.unit} /></TableCell>
                <TableCell className="tabular text-right">{bpsLabel(l.taxRateBps)}</TableCell>
                <TableCell className="text-right"><MoneyText value={l.amount} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TotalRow label="Subtotal" value={<MoneyText value={totals.subtotal} />} />
            <TotalRow label="Tax" value={<MoneyText value={totals.tax} />} />
            <TotalRow label="Total" value={<MoneyText value={totals.total} className="font-semibold" />} />
            {extra?.map((x) => <TotalRow key={x.label} label={x.label} value={x.value} />)}
          </TableFooter>
        </Table>
      </div>
      <div className="space-y-3 md:hidden">
        <ul className="divide-y rounded-control border">
          {lines.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-3 p-3">
              <span>
                <span className="block">{l.description}</span>
                <span className="block text-sm text-muted-foreground">
                  {l.quantity} × <MoneyText value={l.unit} /> · tax {bpsLabel(l.taxRateBps)}
                </span>
              </span>
              <MoneyText value={l.amount} />
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-1 text-sm">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd className="text-right"><MoneyText value={totals.subtotal} /></dd>
          <dt className="text-muted-foreground">Tax</dt>
          <dd className="text-right"><MoneyText value={totals.tax} /></dd>
          <dt className="font-medium">Total</dt>
          <dd className="text-right font-semibold"><MoneyText value={totals.total} /></dd>
          {extra?.map((x) => (
            <div key={x.label} className="contents">
              <dt className="font-medium">{x.label}</dt>
              <dd className="text-right">{x.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}
function TotalRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <TableRow>
      <TableHead scope="row" colSpan={4} className="text-right font-medium text-foreground">
        {label}
      </TableHead>
      <TableCell className="text-right">{value}</TableCell>
    </TableRow>
  );
}

// ---- Job progress ----------------------------------------------------------------------------------------------------------

export function JobSteps({ status }: { status: JobStatus }) {
  const at = JOB_STEPS.findIndex((s) => s.status === status);
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Job progress">
      {JOB_STEPS.map((s, i) => (
        <li key={s.status} aria-current={i === at ? "step" : undefined} className="flex flex-col gap-1">
          <span className={cn("h-1.5 rounded-full", i <= at ? "bg-primary" : "bg-muted")} aria-hidden />
          <span className={cn("text-xs", i === at ? "font-semibold text-foreground" : "text-muted-foreground")}>
            {i < at ? <CheckIcon aria-hidden className="mr-0.5 inline size-3" /> : null}
            {s.label}
            <span className="sr-only">{i < at ? " (done)" : i === at ? " (now)" : ""}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---- Dispatch --------------------------------------------------------------------------------------------------------------

export type DispatchPerson = { id: string; name: string; jobTitle?: string; locationIds: string[] };
export type DispatchValue = { staffIds: string[]; resourceIds: string[]; date: string; startTime: string; durationMinutes: number };

/**
 * Date, time, people and vans/equipment for a job. Clashes (double-booked, on leave, wrong location) are checked as you
 * change things and Save stays off while any remain; the server checks again.
 */
export function DispatchDialog({
  business: b,
  title,
  description,
  jobId,
  locationId,
  initial,
  people,
  resources,
  requireStaff,
  saveLabel,
  onSave,
  onClose,
  pending,
  errors,
}: {
  business: Business;
  title: string;
  description: string;
  /** Live clash checks need an existing job; new jobs are checked on save. */
  jobId?: string;
  locationId: string;
  initial: DispatchValue;
  people: DispatchPerson[];
  resources: Resource[];
  requireStaff?: boolean;
  saveLabel: string;
  onSave: (v: DispatchValue) => Promise<unknown>;
  onClose: () => void;
  pending: boolean;
  errors: Record<string, string>;
}) {
  const [v, setV] = useState(initial);
  const [conflicts, setConflicts] = useState<DispatchConflict[]>([]);
  const here = people.filter((p) => p.locationIds.includes(locationId));
  const kit = resources.filter((r) => r.locationId === locationId);
  useEffect(() => {
    if (!jobId) return;
    let live = true;
    const t = setTimeout(async () => {
      const c = await checkDispatchAction(b.id, jobId, v);
      if (live) setConflicts(c);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [b.id, jobId, v]);
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((x) => x !== id));
  const blocked = conflicts.length > 0 || (requireStaff && !v.staffIds.length);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={description}
      footer={
        <SubmitButton pending={pending} disabled={blocked} onClick={() => onSave(v)}>
          {saveLabel}
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <DateInput id="dp-date" label="Date" value={v.date} onChange={(date) => setV({ ...v, date })} error={errors.date} />
          <SelectInput id="dp-time" label="Start" value={v.startTime} onChange={(startTime) => setV({ ...v, startTime })} options={TIMES} error={errors.startTime} />
          <SelectInput id="dp-len" label="Length" value={String(v.durationMinutes)} onChange={(d) => setV({ ...v, durationMinutes: Number(d) })} options={LENGTHS} error={errors.durationMinutes} />
        </div>
        <fieldset>
          <legend className="mb-2 font-medium">People {requireStaff ? null : <span className="font-normal text-muted-foreground">(leave empty to assign later)</span>}</legend>
          {here.length ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              {here.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <Checkbox id={`dp-p-${p.id}`} checked={v.staffIds.includes(p.id)} onCheckedChange={(c) => setV({ ...v, staffIds: toggle(v.staffIds, p.id, Boolean(c)) })} />
                  <Label htmlFor={`dp-p-${p.id}`} className="font-normal">
                    {p.name}
                    {p.jobTitle ? <span className="text-muted-foreground"> · {p.jobTitle}</span> : null}
                  </Label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nobody works at this location yet.</p>
          )}
        </fieldset>
        {kit.length ? (
          <fieldset>
            <legend className="mb-2 font-medium">Vans and equipment</legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {kit.map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  <Checkbox id={`dp-r-${r.id}`} checked={v.resourceIds.includes(r.id)} onCheckedChange={(c) => setV({ ...v, resourceIds: toggle(v.resourceIds, r.id, Boolean(c)) })} />
                  <Label htmlFor={`dp-r-${r.id}`} className="font-normal">
                    {r.name}
                  </Label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : null}
        {conflicts.length ? (
          <Alert variant="destructive" aria-live="polite">
            <ShieldAlertIcon aria-hidden />
            <AlertTitle>Can&rsquo;t dispatch like this</AlertTitle>
            <AlertDescription>
              <ul className="list-disc space-y-1 pl-4">
                {conflicts.map((c) => (
                  <li key={c.who + c.message}>
                    {c.who} {c.message}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
export const defaultDispatch = (b: Business, start?: string, end?: string, minutes = 120): DispatchValue => {
  const today = localDateInZone(new Date(), b.timeZone);
  return {
    staffIds: [],
    resourceIds: [],
    date: start ? dateOfIso(b, start) : today,
    startTime: start ? timeOf(b, start) : "09:00",
    durationMinutes: start && end ? Math.round((Date.parse(end) - Date.parse(start)) / 60_000) : minutes,
  };
};

// ---- Digital forms ----------------------------------------------------------------------------------------------------------

export type Answers = Record<string, string>;
export const answersOf = (form: JobForm): Answers => Object.fromEntries((form.response?.answers ?? []).map((a) => [a.fieldId, a.value]));
export const answerList = (a: Answers) => Object.entries(a).map(([fieldId, value]) => ({ fieldId, value }));

/** The questions of a form as inputs. `errors` are keyed by field id (the API's 422). */
export function FormFields({ idPrefix, fields, value, onChange, errors }: { idPrefix: string; fields: FormField[]; value: Answers; onChange: (a: Answers) => void; errors: Record<string, string> }) {
  const set = (id: string, v: string) => onChange({ ...value, [id]: v });
  return (
    <div className="space-y-4">
      {fields.map((f) => {
        const id = `${idPrefix}-${f.id}`;
        const label = `${f.label}${f.required ? "" : " (optional)"}`;
        if (f.kind === "long_text") return <TextArea key={f.id} id={id} label={label} value={value[f.id] ?? ""} onChange={(v) => set(f.id, v)} error={errors[f.id]} description={f.help} maxLength={2000} />;
        if (f.kind === "date") return <DateInput key={f.id} id={id} label={label} value={value[f.id] ?? ""} onChange={(v) => set(f.id, v)} error={errors[f.id]} description={f.help} />;
        if (f.kind === "yes_no" || f.kind === "choice") {
          const options = f.kind === "yes_no" ? ["Yes", "No"] : (f.options ?? []);
          return (
            <Field key={f.id} data-invalid={!!errors[f.id]}>
              <FieldLabel id={`${id}-l`}>{label}</FieldLabel>
              <RadioGroup aria-labelledby={`${id}-l`} value={value[f.id] ?? ""} onValueChange={(v) => set(f.id, String(v))} className={f.kind === "yes_no" ? "flex gap-6" : undefined}>
                {options.map((o, i) => (
                  <div key={o} className="flex items-center gap-2">
                    <RadioGroupItem value={o} id={`${id}-${i}`} />
                    <Label htmlFor={`${id}-${i}`} className="font-normal">
                      {o}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              {f.help ? <p className="text-sm text-muted-foreground">{f.help}</p> : null}
              {errors[f.id] ? <FieldError>{errors[f.id]}</FieldError> : null}
            </Field>
          );
        }
        return <TextInput key={f.id} id={id} label={label} type={f.kind === "number" ? "number" : "text"} value={value[f.id] ?? ""} onChange={(v) => set(f.id, v)} error={errors[f.id]} description={f.kind === "signature" ? (f.help ?? "Type your full name to sign.") : f.help} maxLength={f.kind === "text" || f.kind === "signature" ? 200 : undefined} />;
      })}
    </div>
  );
}

/** One form in a dialog: fill it in (or change the team's answers before the job is verified). */
export function FormDialog({ form, title, onSubmit, onClose }: { form: JobForm; title?: string; onSubmit: (answers: { fieldId: string; value: string }[], run: ReturnType<typeof useAdminWrite>["run"]) => Promise<unknown>; onClose: () => void }) {
  const write = useAdminWrite();
  const [a, setA] = useState<Answers>(answersOf(form));
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title ?? form.name}
      description={form.audience === "customer" ? "Your answers are sent to the team and kept with the job." : "Kept with the job and its history."}
      footer={
        <SubmitButton pending={write.pending} onClick={() => onSubmit(answerList(a), write.run)}>
          Submit
        </SubmitButton>
      }
    >
      <FormFields idPrefix={`fd-${form.formId}`} fields={form.fields} value={a} onChange={setA} errors={write.errors} />
    </ResponsiveDialog>
  );
}

/** Filled-in answers, read-only. */
export function FormAnswers({ business: b, form }: { business: Business; form: JobForm }) {
  if (!form.response) return <p className="text-sm text-muted-foreground">Not filled in yet.</p>;
  return (
    <div className="space-y-2">
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {form.fields.map((f) => (
          <div key={f.id} className="contents">
            <dt className="text-muted-foreground">{f.label}</dt>
            <dd className="font-medium">{form.response!.answers.find((a) => a.fieldId === f.id)?.value || "—"}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        {form.response.byCustomer ? "Signed off by" : "Filled in by"} {form.response.by} · {formatInZone(form.response.at, "datetime", b.timeZone)}
      </p>
    </div>
  );
}

/** Two-figure money summary for list headers. */
export const moneyOf = (b: Business, n: number) => formatMoney({ amountMinor: n, currency: b.currency });
