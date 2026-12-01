"use client";

// One-time code, house number and file fields. Controller + Field pattern (see fields.tsx).

import { HouseIcon } from "lucide-react";
import { Controller, type FieldValues } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { FileDropzone, type FileDropzoneProps } from "./FileDropzone";
import type { BaseFieldProps } from "./fields";

export function OtpField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  length = 6,
}: BaseFieldProps<T> & { length?: number }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <InputOTP
            id={field.name}
            maxLength={length}
            value={field.value ?? ""}
            onChange={field.onChange}
            onBlur={field.onBlur}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-invalid={fieldState.invalid}
          >
            <InputOTPGroup>
              {Array.from({ length }, (_, i) => (
                <InputOTPSlot key={i} index={i} aria-invalid={fieldState.invalid} className="size-11" />
              ))}
            </InputOTPGroup>
          </InputOTP>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

/** Pattern rules live in the zod schema; this field only shapes the input. */
export function HouseNumberField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  placeholder,
}: BaseFieldProps<T> & { placeholder?: string }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <InputGroup>
            <InputGroupAddon>
              <HouseIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              {...field}
              value={field.value ?? ""}
              id={field.name}
              placeholder={placeholder}
              autoComplete="off"
              inputMode="text"
              aria-invalid={fieldState.invalid}
              className="tabular"
            />
          </InputGroup>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

export function FileField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  ...dropzone
}: BaseFieldProps<T> & Pick<FileDropzoneProps, "accept" | "maxSizeBytes" | "maxFiles" | "uploader"> & { dropLabel?: string }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <FileDropzone
            {...dropzone}
            id={field.name}
            label={dropzone.dropLabel ?? "Choose files"}
            description={typeof description === "string" ? description : undefined}
            value={field.value ?? []}
            onChange={field.onChange}
            invalid={fieldState.invalid}
          />
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}
