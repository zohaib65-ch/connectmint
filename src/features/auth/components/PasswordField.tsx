"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Controller, type FieldValues } from "react-hook-form";
import type { BaseFieldProps } from "@/components/forms/fields";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { placeholderFor } from "@/components/forms/placeholder";

/** Password input with a show/hide button and the policy hint. `labelAside` sits beside the label (Forgot password?). */
export function PasswordField<T extends FieldValues>({
  name,
  control,
  label,
  description,
  autoComplete,
  labelAside,
}: BaseFieldProps<T> & { autoComplete: "current-password" | "new-password"; labelAside?: ReactNode }) {
  const [visible, setVisible] = useState(false);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <div className="flex items-center justify-between gap-3">
            <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
            {labelAside}
          </div>
          <InputGroup>
            <InputGroupInput
              {...field}
              value={field.value ?? ""}
              id={field.name}
              type={visible ? "text" : "password"}
              placeholder={placeholderFor(label, { type: "password" })}
              autoComplete={autoComplete}
              aria-invalid={fieldState.invalid}
              className="text-base md:text-sm"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-sm"
                aria-label={visible ? "Hide password" : "Show password"}
                aria-pressed={visible}
                onClick={() => setVisible((v) => !v)}
                className="size-9"
              >
                {visible ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {description ? <FieldDescription>{description}</FieldDescription> : null}
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}
