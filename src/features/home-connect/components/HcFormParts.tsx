"use client";

// Form parts shared by tasks, checklists, add staff and the staff profile: the recurrence editor (with time zone,
// end, skipped dates and leave rule) and the weekly working-hours editor.

import { XIcon } from "lucide-react";
import { useState } from "react";
import { Controller, useWatch, type Control, type FieldValues, type Path } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextField } from "@/components/forms/fields";
import { DateField, DatePicker, TimeField, TimeSelect } from "@/components/forms/fields-advanced";
import { PersonField, ToggleGroupField, type PersonOption } from "@/components/forms/fields-choice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import type { LeaveRule, Recurrence, RecurrenceType, ScheduleDay, Weekday } from "@/lib/api/domains/home-connect/types";
import { fmtDate, recurrenceText, recurrenceTypeLabel, WEEKDAYS, weekdayLong, weekdayShort } from "../labels";

// ---- Recurrence ----------------------------------------------------------------------------------------------

export const recurrenceSchema = z.object({
  recType: z.enum(["one_time", "daily", "weekly", "weekdays", "biweekly", "monthly", "custom"]),
  weekdays: z.array(z.string()),
  interval: z.string(),
  unit: z.enum(["day", "week", "month"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date."),
  endMode: z.enum(["never", "date", "count"]),
  endDate: z.string(),
  count: z.string(),
  dueTime: z.string(),
  skipDates: z.array(z.string()),
  leaveMode: z.enum(["flag", "skip", "reassign"]),
  fallbackId: z.string(),
});
export type RecurrenceValues = z.infer<typeof recurrenceSchema>;

/** Cross-field checks for the recurrence part; call from the form schema's superRefine. */
export function refineRecurrence(v: RecurrenceValues, ctx: z.RefinementCtx) {
  if (v.recType === "weekdays" && !v.weekdays.length) ctx.addIssue({ code: "custom", path: ["weekdays"], message: "Choose at least one weekday." });
  if (v.recType === "custom" && !(Number(v.interval) >= 1 && Number(v.interval) <= 365)) ctx.addIssue({ code: "custom", path: ["interval"], message: "Enter a number from 1 to 365." });
  if (v.recType !== "one_time" && v.endMode === "date" && (!v.endDate || v.endDate < v.startDate)) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Choose an end date after the start date." });
  if (v.recType !== "one_time" && v.endMode === "count" && !(Number(v.count) >= 1 && Number(v.count) <= 500)) ctx.addIssue({ code: "custom", path: ["count"], message: "Enter how many times, from 1 to 500." });
  if (v.leaveMode === "reassign" && !v.fallbackId) ctx.addIssue({ code: "custom", path: ["fallbackId"], message: "Choose who covers it." });
}

export function recurrenceDefaults(today: string, r?: Recurrence, rule?: LeaveRule): RecurrenceValues {
  return {
    recType: r?.type ?? "daily",
    weekdays: r?.weekdays ?? [],
    interval: String(r?.interval ?? 3),
    unit: r?.unit ?? "day",
    startDate: r?.startDate ?? today,
    endMode: r?.endDate ? "date" : r?.count ? "count" : "never",
    endDate: r?.endDate ?? "",
    count: r?.count ? String(r.count) : "",
    dueTime: r?.dueTime ?? "",
    skipDates: r?.skipDates ?? [],
    leaveMode: rule?.mode ?? "flag",
    fallbackId: rule?.fallbackPersonId ?? "",
  };
}

export function toRecurrence(v: RecurrenceValues): { recurrence: Recurrence; leaveRule?: LeaveRule } {
  const recurrence: Recurrence = { type: v.recType as RecurrenceType, startDate: v.startDate };
  if (v.recType === "weekdays") recurrence.weekdays = WEEKDAYS.filter((d) => v.weekdays.includes(d));
  if (v.recType === "custom") {
    recurrence.interval = Number(v.interval);
    recurrence.unit = v.unit;
  }
  if (v.recType !== "one_time") {
    if (v.endMode === "date" && v.endDate) recurrence.endDate = v.endDate;
    if (v.endMode === "count" && v.count) recurrence.count = Number(v.count);
    if (v.skipDates.length) recurrence.skipDates = [...v.skipDates].sort();
  }
  if (v.dueTime) recurrence.dueTime = v.dueTime;
  const leaveRule: LeaveRule | undefined = v.leaveMode === "flag" ? undefined : v.leaveMode === "skip" ? { mode: "skip" } : { mode: "reassign", fallbackPersonId: v.fallbackId };
  return { recurrence, leaveRule };
}

const recOptions = (Object.keys(recurrenceTypeLabel) as RecurrenceType[]).map((v) => ({ value: v, label: recurrenceTypeLabel[v] }));
const n = <T extends FieldValues>(s: keyof RecurrenceValues) => s as Path<T>;

/** Repeat, start, time (camp time zone), end, skipped dates and what happens when the assignee is on leave. */
export function RecurrenceFields<T extends FieldValues & RecurrenceValues>({ control, timeZone, people, leave = true }: { control: Control<T>; timeZone: string; people: PersonOption[]; leave?: boolean }) {
  const v = useWatch({ control }) as Partial<RecurrenceValues>;
  const type = v.recType ?? "daily";
  const preview = v.startDate ? recurrenceText(toRecurrence({ ...recurrenceDefaults(v.startDate), ...(v as RecurrenceValues) }).recurrence) : "";
  return (
    <FieldSet>
      <FieldLegend variant="label">Repeat</FieldLegend>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField control={control} name={n<T>("recType")} label="How often" options={recOptions} />
        <DateField control={control} name={n<T>("startDate")} label={type === "one_time" ? "Date" : "Starts"} />
      </div>
      {type === "weekdays" ? (
        <ToggleGroupField control={control} name={n<T>("weekdays")} label="On these days" multiple options={WEEKDAYS.map((d) => ({ value: d, label: weekdayShort[d], ariaLabel: weekdayLong[d] }))} />
      ) : null}
      {type === "custom" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name={n<T>("interval")} label="Every" inputMode="numeric" placeholder="For example, 3" />
          <SelectField
            control={control}
            name={n<T>("unit")}
            label="Unit"
            options={[
              { value: "day", label: "Days" },
              { value: "week", label: "Weeks" },
              { value: "month", label: "Months" },
            ]}
          />
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TimeField control={control} name={n<T>("dueTime")} label="Due by (optional)" description={`Times are in the camp’s time zone (${timeZone}).`} />
        {type !== "one_time" ? (
          <SelectField
            control={control}
            name={n<T>("endMode")}
            label="Ends"
            options={[
              { value: "never", label: "Never" },
              { value: "date", label: "On a date" },
              { value: "count", label: "After a number of times" },
            ]}
          />
        ) : null}
      </div>
      {type !== "one_time" && v.endMode === "date" ? <DateField control={control} name={n<T>("endDate")} label="End date" /> : null}
      {type !== "one_time" && v.endMode === "count" ? <TextField control={control} name={n<T>("count")} label="Number of times" inputMode="numeric" placeholder="For example, 10" /> : null}
      {type !== "one_time" ? <SkipDatesField control={control} name={n<T>("skipDates")} /> : null}
      {preview ? <p className="text-sm text-muted-foreground">{preview}</p> : null}
      {leave ? (
        <>
          <SelectField
            control={control}
            name={n<T>("leaveMode")}
            label="When the assignee is on approved leave"
            options={[
              { value: "flag", label: "Flag it for me to reassign" },
              { value: "skip", label: "Skip that day" },
              { value: "reassign", label: "Give it to someone else" },
            ]}
          />
          {v.leaveMode === "reassign" ? <PersonField control={control} name={n<T>("fallbackId")} label="Who covers it" people={people} /> : null}
        </>
      ) : null}
    </FieldSet>
  );
}

/** Dates the series doesn't happen on (holidays, days out). */
function SkipDatesField<T extends FieldValues>({ control, name }: { control: Control<T>; name: Path<T> }) {
  const [pick, setPick] = useState("");
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const dates = (field.value as string[] | undefined) ?? [];
        return (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="skip-date">Skip these dates (optional)</FieldLabel>
            <div className="flex gap-2">
              <DatePicker id="skip-date" value={pick} onChange={setPick} placeholder="Pick a date to skip" />
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={!pick || dates.includes(pick)}
                onClick={() => {
                  field.onChange([...dates, pick].sort());
                  setPick("");
                }}
              >
                Add
              </Button>
            </div>
            {dates.length ? (
              <ul className="flex flex-wrap gap-2" aria-label="Skipped dates">
                {dates.map((d) => (
                  <li key={d}>
                    <Badge variant="secondary" className="h-8 gap-1 pr-1">
                      {fmtDate(d, "weekday")}
                      <Button type="button" variant="ghost" size="icon" className="size-6" aria-label={`Stop skipping ${fmtDate(d, "long")}`} onClick={() => field.onChange(dates.filter((x) => x !== d))}>
                        <XIcon aria-hidden />
                      </Button>
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <FieldDescription>Holidays or days the household is away.</FieldDescription>
            )}
            {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
          </Field>
        );
      }}
    />
  );
}

// ---- Working hours -------------------------------------------------------------------------------------------

export const scheduleSchema = z
  .array(z.object({ weekday: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), start: z.string(), end: z.string() }))
  .superRefine((days, ctx) => {
    days.forEach((d, i) => {
      if (!d.start || !d.end || d.end <= d.start) ctx.addIssue({ code: "custom", path: [i], message: `${weekdayLong[d.weekday]}: the end time must be after the start time.` });
    });
  });

/** One row per weekday: a checkbox for "works this day" and start and end times. Value is ScheduleDay[]. */
export function ScheduleField<T extends FieldValues>({ control, name, label = "Working days and hours" }: { control: Control<T>; name: Path<T>; label?: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const days = (field.value as ScheduleDay[] | undefined) ?? [];
        const byDay = (d: Weekday) => days.find((x) => x.weekday === d);
        const set = (d: Weekday, next: ScheduleDay | null) => {
          const rest = days.filter((x) => x.weekday !== d);
          field.onChange(WEEKDAYS.flatMap((w) => (w === d ? (next ? [next] : []) : rest.filter((x) => x.weekday === w))));
        };
        const errors = (fieldState.error as unknown as ({ message?: string } | undefined)[] | { message?: string } | undefined) ?? undefined;
        const messages = Array.isArray(errors) ? errors.filter(Boolean).map((e) => e!.message) : errors?.message ? [errors.message] : [];
        return (
          <FieldSet data-invalid={messages.length > 0}>
            <FieldLegend variant="label">{label}</FieldLegend>
            <FieldDescription>Tasks and check-ins use these hours. Leave a day unticked if they don’t work it.</FieldDescription>
            <ul className="divide-y rounded-card border">
              {WEEKDAYS.map((d) => {
                const day = byDay(d);
                return (
                  <li key={d} className="flex flex-wrap items-center gap-3 px-3 py-2">
                    <label className="flex min-h-11 w-32 items-center gap-2 text-sm font-medium">
                      <Checkbox checked={!!day} onCheckedChange={(on) => set(d, on ? { weekday: d, start: "08:00", end: "16:00" } : null)} />
                      {weekdayLong[d]}
                    </label>
                    {day ? (
                      <div className="flex flex-1 items-center gap-2">
                        <TimeSelect value={day.start} onChange={(v) => set(d, { ...day, start: v })} className="min-w-28 flex-1" placeholder="Start" />
                        <span className="text-sm text-muted-foreground">to</span>
                        <TimeSelect value={day.end} onChange={(v) => set(d, { ...day, end: v })} className="min-w-28 flex-1" placeholder="End" />
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">Day off</span>
                    )}
                  </li>
                );
              })}
            </ul>
            {messages.map((m) => (
              <p key={m} className="text-sm text-destructive">
                {m}
              </p>
            ))}
          </FieldSet>
        );
      }}
    />
  );
}

export const scheduleText = (days: ScheduleDay[]) => (days.length ? days.map((d) => `${weekdayShort[d.weekday]} ${d.start}–${d.end}`).join(", ") : "No working days set");
