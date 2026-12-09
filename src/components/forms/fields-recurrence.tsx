"use client";

// Recurrence picker: frequency, weekdays when needed, and an end rule. Value is a Recurrence object.

import { Controller, useWatch, type FieldPath, type FieldValues } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DateField } from "./fields-advanced";
import type { BaseFieldProps } from "./fields";
import { freqOptions, recurrenceSummary, weekdayOptions, type Recurrence } from "./recurrence";

type EndMode = "never" | "until" | "count";
const endOptions: { value: EndMode; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "until", label: "On a date" },
  { value: "count", label: "After a number of times" },
];

export function RecurrenceField<T extends FieldValues>({ name, control, label, description }: BaseFieldProps<T>) {
  const value = (useWatch({ control, name }) as Recurrence | undefined) ?? { freq: "once" };
  const sub = (key: string) => `${name}.${key}` as FieldPath<T>;
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => {
        const set = (change: Partial<Recurrence>) => field.onChange({ ...value, ...change });
        const end: EndMode = value.until !== undefined ? "until" : value.count !== undefined ? "count" : "never";
        return (
          <FieldSet data-invalid={fieldState.invalid}>
            <FieldLegend variant="label">{label}</FieldLegend>
            {description ? <FieldDescription>{description}</FieldDescription> : null}
            <Field>
              <FieldLabel htmlFor={`${field.name}-freq`}>Repeats</FieldLabel>
              <Select items={freqOptions} value={value.freq} onValueChange={(freq) => freq && set({ freq: freq as Recurrence["freq"] })}>
                <SelectTrigger id={`${field.name}-freq`} className="w-full" aria-invalid={fieldState.invalid}>
                  <SelectValue placeholder="Choose one" />
                </SelectTrigger>
                <SelectContent>
                  {freqOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {value.freq === "weekdays" ? (
              <Field>
                <FieldLabel id={`${field.name}-days`}>On these days</FieldLabel>
                <ToggleGroup
                  multiple
                  variant="outline"
                  aria-labelledby={`${field.name}-days`}
                  value={(value.byWeekday ?? []).map(String)}
                  onValueChange={(days: string[]) => set({ byWeekday: days.map(Number) })}
                  className="flex-wrap"
                >
                  {weekdayOptions.map((d) => (
                    <ToggleGroupItem key={d.value} value={d.value} aria-label={d.long} className="min-h-11 min-w-11">
                      {d.short}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
            ) : null}

            {value.freq === "custom" ? (
              <Field>
                <FieldLabel htmlFor={`${field.name}-interval`}>Every how many days</FieldLabel>
                <Input placeholder="2"
                  id={`${field.name}-interval`}
                  inputMode="numeric"
                  value={value.interval ?? ""}
                  onChange={(e) => set({ interval: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : undefined })}
                  className="w-24 tabular"
                />
              </Field>
            ) : null}

            {value.freq !== "once" ? (
              <>
                <Field>
                  <FieldLabel htmlFor={`${field.name}-end`}>Ends</FieldLabel>
                  <Select
                    items={endOptions}
                    value={end}
                    onValueChange={(mode) =>
                      set({
                        until: mode === "until" ? (value.until ?? "") : undefined,
                        count: mode === "count" ? (value.count ?? 10) : undefined,
                      })
                    }
                  >
                    <SelectTrigger id={`${field.name}-end`} className="w-full">
                      <SelectValue placeholder="Choose one" />
                    </SelectTrigger>
                    <SelectContent>
                      {endOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {end === "until" ? <DateField name={sub("until")} control={control} label="Last date" /> : null}
                {end === "count" ? (
                  <Field>
                    <FieldLabel htmlFor={`${field.name}-count`}>Number of times</FieldLabel>
                    <Input placeholder="10"
                      id={`${field.name}-count`}
                      inputMode="numeric"
                      value={value.count ?? ""}
                      onChange={(e) => set({ count: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : 0 })}
                      className="w-24 tabular"
                    />
                  </Field>
                ) : null}
              </>
            ) : null}

            <p aria-live="polite" className="text-sm text-muted-foreground">
              {recurrenceSummary(value)}
            </p>
            {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
          </FieldSet>
        );
      }}
    />
  );
}
