"use client";

import { CalendarDaysIcon, CheckIcon } from "lucide-react";
import { useState } from "react";
import { Controller, type FieldValues } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ensureContrast, isHexColor } from "@/lib/format/color";
import { formatInZone } from "@/lib/format/date";
import { formatMoney, minorDigits, parseMoneyInput } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { BaseFieldProps } from "./fields";

const toLocalDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromLocalDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};

/** Value is a camp-local "YYYY-MM-DD" date. */
export function DateField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  disabled,
}: BaseFieldProps<T> & { disabled?: (date: Date) => boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              render={
                <Button
                  id={field.name}
                  variant="outline"
                  aria-invalid={fieldState.invalid}
                  className={cn("w-full justify-start border-input font-normal", !field.value && "text-muted-foreground")}
                />
              }
            >
              <CalendarDaysIcon aria-hidden />
              {field.value ? formatInZone(field.value, "dateLong", "UTC") : "Pick a date"}
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={field.value ? fromLocalDate(field.value) : undefined}
                onSelect={(date) => {
                  field.onChange(date ? toLocalDate(date) : "");
                  setOpen(false);
                }}
                disabled={disabled}
                weekStartsOn={1}
              />
            </PopoverContent>
          </Popover>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

export function timeSlots(stepMinutes = 15, from = "00:00", to = "23:45"): string[] {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const slots: string[] = [];
  for (let m = toMin(from); m <= toMin(to); m += stepMinutes) {
    slots.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return slots;
}

/** Value is "HH:mm" in the camp's time zone. A Select of time slots, never a native time input. */
export function TimeField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  stepMinutes = 15,
  from,
  to,
}: BaseFieldProps<T> & { stepMinutes?: number; from?: string; to?: string }) {
  const slots = timeSlots(stepMinutes, from, to);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <Select value={field.value ?? null} onValueChange={(value) => field.onChange(value)}>
            <SelectTrigger id={field.name} aria-invalid={fieldState.invalid} className="w-full tabular">
              <SelectValue placeholder="Choose a time" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {slots.map((slot) => (
                <SelectItem key={slot} value={slot} className="tabular">
                  {slot}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

/** Value is integer minor units; the currency is fixed per field. */
export function MoneyField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  currency,
}: BaseFieldProps<T> & { currency: string }) {
  const digits = minorDigits(currency);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <MoneyInput
          id={field.name}
          label={label}
          description={description}
          currency={currency}
          digits={digits}
          value={typeof field.value === "number" ? field.value : null}
          onChange={field.onChange}
          onBlur={field.onBlur}
          invalid={fieldState.invalid}
          error={fieldState.error}
        />
      )}
    />
  );
}

function MoneyInput(props: {
  id: string;
  label: string;
  description?: React.ReactNode;
  currency: string;
  digits: number;
  value: number | null;
  onChange: (value: number | null) => void;
  onBlur: () => void;
  invalid: boolean;
  error?: { message?: string };
}) {
  const [text, setText] = useState(props.value === null ? "" : (props.value / 10 ** props.digits).toFixed(props.digits));
  return (
    <Field data-invalid={props.invalid}>
      <FieldLabel htmlFor={props.id}>{props.label}</FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>{props.currency}</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput
          id={props.id}
          inputMode="decimal"
          className="tabular"
          value={text}
          aria-invalid={props.invalid}
          onChange={(e) => {
            setText(e.target.value);
            props.onChange(e.target.value.trim() === "" ? null : parseMoneyInput(e.target.value, props.currency));
          }}
          onBlur={() => {
            if (props.value !== null) setText(formatMoney({ amountMinor: props.value, currency: props.currency }).replace(/[^\d.,-]/g, ""));
            props.onBlur();
          }}
        />
      </InputGroup>
      {props.description ? <FieldDescription>{props.description}</FieldDescription> : null}
      {props.invalid ? <FieldError errors={[props.error]} /> : null}
    </Field>
  );
}

export const brandPresets = ["#542B83", "#1F6B5C", "#2563A8", "#8A4B0F", "#7A2E3A", "#3D5A1E", "#12302B"];

/** Hex Input plus preset swatches. Shows the darkened colour when contrast had to be fixed. */
export function BrandColorField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  presets = brandPresets,
}: BaseFieldProps<T> & { presets?: string[] }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => {
        const value: string = field.value ?? "";
        const valid = isHexColor(value);
        const fixed = valid ? ensureContrast(value.startsWith("#") ? value : `#${value}`) : null;
        return (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preset colours">
              {presets.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`Use ${preset}`}
                  aria-pressed={value.toUpperCase() === preset}
                  className="size-11 rounded-control p-0"
                  onClick={() => field.onChange(preset)}
                >
                  <span className="flex size-7 items-center justify-center rounded-sm text-white" style={{ background: preset }}>
                    {value.toUpperCase() === preset ? <CheckIcon aria-hidden className="size-4" /> : null}
                  </span>
                </Button>
              ))}
            </div>
            <InputGroup className="max-w-56">
              <InputGroupAddon>
                <span aria-hidden className="size-4 rounded-sm border" style={{ background: valid ? fixed?.color : "transparent" }} />
              </InputGroupAddon>
              <InputGroupInput
                id={field.name}
                value={value}
                onChange={(e) => field.onChange(e.target.value.trim())}
                onBlur={field.onBlur}
                placeholder="#542B83"
                className="tabular uppercase"
                aria-invalid={fieldState.invalid}
              />
            </InputGroup>
            {fixed?.adjusted ? (
              <FieldDescription>We darkened your colour to {fixed.color} so white text on it stays readable.</FieldDescription>
            ) : description ? (
              <FieldDescription>{description}</FieldDescription>
            ) : null}
            {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
          </Field>
        );
      }}
    />
  );
}
