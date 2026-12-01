"use client";

// Choice fields: Combobox (single or multiple), Person, RadioCard, ToggleGroup. Controller + Field pattern.

import type { ReactNode } from "react";
import { Controller, type FieldValues } from "react-hook-form";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { BaseFieldProps, Option } from "./fields";

export type ComboOption = Option & { render?: ReactNode };

type ComboboxFieldProps<T extends FieldValues> = BaseFieldProps<T> & {
  options: ComboOption[];
  multiple?: boolean;
  placeholder?: string;
  emptyText?: string;
};

/** Single value is a string; multiple is a string[]. */
export function ComboboxField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  options,
  multiple = false,
  placeholder = "Search",
  emptyText = "No matches",
}: ComboboxFieldProps<T>) {
  const anchor = useComboboxAnchor();
  const byValue = (v: string) => options.find((o) => o.value === v);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          {multiple ? (
            <Combobox
              multiple
              items={options}
              value={((field.value as string[] | undefined) ?? []).map(byValue).filter((o): o is ComboOption => Boolean(o))}
              onValueChange={(next: ComboOption[]) => field.onChange(next.map((o) => o.value))}
              itemToStringLabel={(o: ComboOption) => o.label}
              isItemEqualToValue={(a: ComboOption, b: ComboOption) => a.value === b.value}
            >
              <ComboboxChips ref={anchor} className="min-h-11">
                <ComboboxValue>
                  {(selected: ComboOption[]) => selected.map((o) => <ComboboxChip key={o.value}>{o.label}</ComboboxChip>)}
                </ComboboxValue>
                <ComboboxChipsInput id={field.name} placeholder={placeholder} aria-invalid={fieldState.invalid} onBlur={field.onBlur} />
              </ComboboxChips>
              <ComboOptions anchor={anchor} emptyText={emptyText} />
            </Combobox>
          ) : (
            <Combobox
              items={options}
              value={byValue(field.value as string) ?? null}
              onValueChange={(next: ComboOption | null) => field.onChange(next?.value ?? "")}
              itemToStringLabel={(o: ComboOption) => o.label}
              isItemEqualToValue={(a: ComboOption, b: ComboOption) => a.value === b.value}
            >
              <ComboboxInput
                id={field.name}
                placeholder={placeholder}
                aria-invalid={fieldState.invalid}
                onBlur={field.onBlur}
                className="w-full"
              />
              <ComboOptions emptyText={emptyText} />
            </Combobox>
          )}
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

function ComboOptions({ anchor, emptyText }: { anchor?: ReturnType<typeof useComboboxAnchor>; emptyText: string }) {
  return (
    <ComboboxContent anchor={anchor}>
      <ComboboxEmpty>{emptyText}</ComboboxEmpty>
      <ComboboxList>
        {(o: ComboOption) => (
          <ComboboxItem key={o.value} value={o} className="min-h-11">
            {o.render ?? o.label}
          </ComboboxItem>
        )}
      </ComboboxList>
    </ComboboxContent>
  );
}

export type PersonOption = { id: string; name: string; houseNumber?: string | number; avatarUrl?: string };

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** ComboboxField whose options show Avatar, name and HouseChip. Value is the person id (or ids). */
export function PersonField<T extends FieldValues>({
  people,
  ...props
}: Omit<ComboboxFieldProps<T>, "options"> & { people: PersonOption[] }) {
  const options: ComboOption[] = people.map((p) => ({
    value: p.id,
    label: p.name,
    render: (
      <span className="flex items-center gap-2">
        <Avatar className="size-7">
          {p.avatarUrl ? <AvatarImage src={p.avatarUrl} alt="" /> : null}
          <AvatarFallback>{initials(p.name)}</AvatarFallback>
        </Avatar>
        <span className="flex-1">{p.name}</span>
        {p.houseNumber !== undefined ? <HouseChip number={p.houseNumber} /> : null}
      </span>
    ),
  }));
  return <ComboboxField {...props} options={options} placeholder={props.placeholder ?? "Search by name"} />;
}

export type RadioCardOption = { value: string; title: string; description?: string };

export function RadioCardField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  options,
}: BaseFieldProps<T> & { options: RadioCardOption[] }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <FieldSet data-invalid={fieldState.invalid}>
          <FieldLegend variant="label">{label}</FieldLegend>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          <RadioGroup value={field.value ?? ""} onValueChange={(v) => field.onChange(v)} aria-invalid={fieldState.invalid}>
            {options.map((o) => (
              <FieldLabel key={o.value} htmlFor={`${field.name}-${o.value}`} className="rounded-card">
                <Field orientation="horizontal" data-invalid={fieldState.invalid}>
                  <FieldContent>
                    <FieldTitle id={`${field.name}-${o.value}-title`}>{o.title}</FieldTitle>
                    {o.description ? <FieldDescription>{o.description}</FieldDescription> : null}
                  </FieldContent>
                  <RadioGroupItem
                    id={`${field.name}-${o.value}`}
                    value={o.value}
                    aria-invalid={fieldState.invalid}
                    aria-labelledby={`${field.name}-${o.value}-title`}
                  />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </FieldSet>
      )}
    />
  );
}

export type ToggleOption = { value: string; label: string; ariaLabel?: string };

/** Single value is a string; multiple is a string[]. */
export function ToggleGroupField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  options,
  multiple = false,
}: BaseFieldProps<T> & { options: ToggleOption[]; multiple?: boolean }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel id={`${field.name}-label`}>{label}</FieldLabel>
          <ToggleGroup
            multiple={multiple}
            variant="outline"
            aria-labelledby={`${field.name}-label`}
            value={multiple ? ((field.value as string[] | undefined) ?? []) : field.value ? [field.value as string] : []}
            onValueChange={(next: string[]) => field.onChange(multiple ? next : (next[0] ?? ""))}
            className="flex-wrap"
          >
            {options.map((o) => (
              <ToggleGroupItem
                key={o.value}
                value={o.value}
                aria-label={o.ariaLabel}
                aria-invalid={fieldState.invalid}
                className="min-h-11 min-w-11"
              >
                {o.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}
