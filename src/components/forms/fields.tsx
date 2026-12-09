"use client";

// Field wrappers: shadcn Field + Controller, data-invalid on Field, aria-invalid on the control
// (docs/design-system.md § Form standard).

import { createContext, use, type ReactNode } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { placeholderFor } from "./placeholder";

const FieldIdPrefix = createContext("");

/** Prefixes field ids inside it, so several copies of one form on a page keep unique ids. */
export function FieldIdScope({ prefix, children }: { prefix: string; children: ReactNode }) {
  return <FieldIdPrefix value={`${prefix}-`}>{children}</FieldIdPrefix>;
}

export function useFieldIdPrefix() {
  return use(FieldIdPrefix);
}

export type BaseFieldProps<T extends FieldValues> = {
  name: FieldPath<T>;
  control: Control<T>;
  label: string;
  description?: ReactNode;
};

export function TextField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  type = "text",
  autoComplete,
  inputMode,
  placeholder,
}: BaseFieldProps<T> & {
  type?: "text" | "email" | "password" | "tel" | "url" | "search";
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "decimal" | "email" | "tel";
  placeholder?: string;
}) {
  const idp = useFieldIdPrefix();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={idp + field.name}>{label}</FieldLabel>
          <Input
            {...field}
            value={field.value ?? ""}
            id={idp + field.name}
            type={type}
            autoComplete={autoComplete}
            inputMode={inputMode}
            placeholder={placeholder ?? placeholderFor(label, { type, inputMode })}
            aria-invalid={fieldState.invalid}
          />
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

export function TextareaField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  rows = 4,
  placeholder,
}: BaseFieldProps<T> & { rows?: number; placeholder?: string }) {
  const idp = useFieldIdPrefix();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={idp + field.name}>{label}</FieldLabel>
          <Textarea {...field} value={field.value ?? ""} id={idp + field.name} rows={rows} placeholder={placeholder ?? placeholderFor(label, { textarea: true })} aria-invalid={fieldState.invalid} />
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

export type Option = { value: string; label: string };

export function SelectField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  options,
  placeholder = "Choose one",
}: BaseFieldProps<T> & { options: Option[]; placeholder?: string }) {
  const idp = useFieldIdPrefix();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={idp + field.name}>{label}</FieldLabel>
          <Select items={options} value={field.value ?? null} onValueChange={(value) => field.onChange(value)}>
            <SelectTrigger id={idp + field.name} aria-invalid={fieldState.invalid} onBlur={field.onBlur} className="w-full">
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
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

export function SwitchField<T extends FieldValues>({ name, control, label, description }: BaseFieldProps<T>) {
  const idp = useFieldIdPrefix();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field orientation="horizontal" data-invalid={fieldState.invalid}>
          <FieldContent>
            <FieldLabel id={`${idp}${field.name}-label`} htmlFor={idp + field.name}>
              {label}
            </FieldLabel>
            {description ? <FieldDescription>{description}</FieldDescription> : null}
          </FieldContent>
          <Switch
            id={idp + field.name}
            checked={Boolean(field.value)}
            onCheckedChange={field.onChange}
            aria-labelledby={`${idp}${field.name}-label`}
            aria-invalid={fieldState.invalid}
          />
        </Field>
      )}
    />
  );
}

export function CheckboxField<T extends FieldValues>({ name, control, label, description }: BaseFieldProps<T>) {
  const idp = useFieldIdPrefix();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field orientation="horizontal" data-invalid={fieldState.invalid}>
          <Checkbox
            id={idp + field.name}
            checked={Boolean(field.value)}
            onCheckedChange={field.onChange}
            aria-labelledby={`${idp}${field.name}-label`}
            aria-invalid={fieldState.invalid}
          />
          <FieldContent>
            <FieldLabel id={`${idp}${field.name}-label`} htmlFor={idp + field.name}>
              {label}
            </FieldLabel>
            {description ? <FieldDescription>{description}</FieldDescription> : null}
            {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
          </FieldContent>
        </Field>
      )}
    />
  );
}
