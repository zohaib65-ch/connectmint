"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react";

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
          <AvatarFallback className="bg-muted">
            <PersonPlaceholder />
          </AvatarFallback>
        </Avatar>
        <span className="flex-1">{p.name}</span>
        {p.houseNumber !== undefined ? <HouseChip number={p.houseNumber} /> : null}
      </span>
    ),
  }));
  return <ComboboxField {...props} options={options} placeholder={props.placeholder ?? "Search by name"} />;
}

export type RadioCardTone = "success" | "info" | "attention" | "destructive";
export type RadioCardOption = { value: string; title: string; description?: string; icon?: LucideIcon; tone?: RadioCardTone };

const toneClass: Record<RadioCardTone, { idle: string; dot: string }> = {
  success: { idle: "has-data-checked:border-success has-data-checked:bg-success-soft", dot: "bg-success" },
  info: { idle: "has-data-checked:border-info has-data-checked:bg-info-soft", dot: "bg-info" },
  attention: { idle: "has-data-checked:border-attention has-data-checked:bg-attention-soft", dot: "bg-attention" },
  destructive: { idle: "has-data-checked:border-destructive has-data-checked:bg-destructive-soft", dot: "bg-destructive" },
};

/**
 * Radio options as cards. `layout="tiles"` shows icon tiles in a grid (the radio dot is visually hidden and the
 * selected tile is outlined); `tone` colours an option's selected state and adds a colour dot.
 */
export function RadioCardField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  options,
  layout = "list",
  columns = "",
}: BaseFieldProps<T> & { options: RadioCardOption[]; layout?: "list" | "tiles"; columns?: string }) {
  const tiles = layout === "tiles";
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <FieldSet data-invalid={fieldState.invalid}>
          <FieldLegend variant="label">{label}</FieldLegend>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          <RadioGroup
            value={field.value ?? ""}
            onValueChange={(v) => field.onChange(v)}
            aria-invalid={fieldState.invalid}
            className={cn(columns && `grid gap-3 ${columns}`)}
          >
            {options.map((o) => {
              const Icon = o.icon;
              const tone = o.tone ? toneClass[o.tone] : null;
              return (
                <FieldLabel
                  key={o.value}
                  htmlFor={`${field.name}-${o.value}`}
                  className={cn(
                    "rounded-card bg-card has-data-checked:border-primary has-data-checked:bg-accent",
                    tone?.idle,
                    tiles && "*:data-[slot=field]:p-3",
                  )}
                >
                  <Field
                    orientation="horizontal"
                    data-invalid={fieldState.invalid}
                    className={cn(tiles && "flex-col items-center justify-center gap-2 text-center")}
                  >
                    {Icon ? (
                      <span
                        className={cn(
                          "flex shrink-0 items-center justify-center rounded-full bg-accent text-primary",
                          tiles ? "size-11" : "size-10",
                        )}
                      >
                        <Icon aria-hidden className="size-5" />
                      </span>
                    ) : null}
                    <FieldContent className={cn(tiles && "items-center")}>
                      <FieldTitle id={`${field.name}-${o.value}-title`}>
                        {tone ? <span aria-hidden className={cn("size-2.5 rounded-full", tone.dot)} /> : null}
                        {o.title}
                      </FieldTitle>
                      {o.description ? <FieldDescription>{o.description}</FieldDescription> : null}
                    </FieldContent>
                    <RadioGroupItem
                      id={`${field.name}-${o.value}`}
                      value={o.value}
                      aria-invalid={fieldState.invalid}
                      aria-labelledby={`${field.name}-${o.value}-title`}
                      className={cn(tiles && "sr-only")}
                    />
                  </Field>
                </FieldLabel>
              );
            })}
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
            className="w-fit flex-wrap gap-1 rounded-full border bg-card p-1 shadow-card"
          >
            {options.map((o) => (
              <ToggleGroupItem
                key={o.value}
                value={o.value}
                aria-label={o.ariaLabel}
                aria-invalid={fieldState.invalid}
                className="min-h-10 min-w-24 rounded-full px-5 font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-sm data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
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
