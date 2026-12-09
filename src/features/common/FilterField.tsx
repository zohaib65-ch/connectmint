"use client";

import type { ReactNode } from "react";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";

/** A labelled control inside a FilterSheet, with the sheet's validation error under it. */
export function FilterField({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {error ? <FieldError errors={[{ message: error }]} /> : null}
    </Field>
  );
}
