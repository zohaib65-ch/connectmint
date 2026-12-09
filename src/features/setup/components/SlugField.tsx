"use client";

import { CheckCircle2Icon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Controller, type Control, type FieldValues, type Path, type UseFormSetValue, type PathValue } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { checkSlugAction } from "../actions";

const SLUG = /^[a-z][a-z0-9-]{2,39}$/;

export type SlugCheck = { state: "idle" | "checking" | "available" | "taken"; suggestion?: string };

/** Web address with a `/c/` prefix, a 400ms debounced availability check and the resulting address preview. */
export function SlugField<T extends FieldValues>({
  name,
  control,
  value,
  setValue,
  onEdited,
  onCheck,
}: {
  name: Path<T>;
  control: Control<T>;
  value: string;
  setValue: UseFormSetValue<T>;
  onEdited: () => void;
  onCheck: (check: SlugCheck) => void;
}) {
  const [result, setResult] = useState<{ slug: string; check: SlugCheck } | null>(null);
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const valid = SLUG.test(value);
  const check: SlugCheck = !valid ? { state: "idle" } : result?.slug === value ? result.check : { state: "checking" };

  useEffect(() => {
    if (!SLUG.test(value)) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await checkSlugAction(value);
      if (cancelled) return;
      setResult({
        slug: value,
        check: result.ok
          ? result.data.available
            ? { state: "available" }
            : { state: "taken", suggestion: result.data.suggestion }
          : { state: "idle" },
      });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value]);

  const checkState = check.state;
  const suggestion = check.suggestion;
  useEffect(() => onCheck({ state: checkState, suggestion }), [checkState, suggestion, onCheck]);

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => {
        const taken = check.state === "taken";
        const invalid = fieldState.invalid || taken;
        return (
          <Field data-invalid={invalid}>
            <FieldLabel htmlFor={field.name}>Web address</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>/c/</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                placeholder="your-camp"
                {...field}
                id={field.name}
                value={field.value ?? ""}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={invalid}
                onChange={(e) => {
                  onEdited();
                  field.onChange(cleanSlugInput(e.target.value));
                }}
              />
              <InputGroupAddon align="inline-end">
                {check.state === "checking" ? <Spinner aria-label="Checking the address" /> : null}
                {check.state === "available" ? <CheckCircle2Icon aria-hidden className="size-4 text-primary" /> : null}
              </InputGroupAddon>
            </InputGroup>
            <FieldDescription aria-live="polite">
              {check.state === "available" ? "Available. " : null}
              {value ? `Your address: ${origin}/c/${value}` : "Short name only, like alder-grove. Lowercase letters, numbers and hyphens."}
            </FieldDescription>
            {taken ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-destructive" role="alert">
                <span>This address is taken.{check.suggestion ? ` Try ${check.suggestion}.` : ""}</span>
                {check.suggestion ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    onClick={() => {
                      onEdited();
                      setValue(name, check.suggestion as PathValue<T, Path<T>>, { shouldValidate: true });
                    }}
                  >
                    Use {check.suggestion}
                  </Button>
                ) : null}
              </div>
            ) : fieldState.invalid ? (
              <FieldError errors={[fieldState.error]} />
            ) : null}
          </Field>
        );
      }}
    />
  );
}

/**
 * Keeps the address typeable: a pasted link becomes its last path part, spaces and other characters turn into
 * hyphens, and leading non-letters are dropped. A trailing hyphen stays so "alder-" can become "alder-grove".
 */
function cleanSlugInput(raw: string): string {
  let v = raw.trim().toLowerCase();
  if (/^[a-z]+:\/\//.test(v) || v.includes("/")) v = (v.split(/[?#]/)[0] ?? "").split("/").filter(Boolean).pop() ?? "";
  return v
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[^a-z]+/, "")
    .slice(0, 40);
}
