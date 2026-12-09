"use client";

import { CheckIcon } from "lucide-react";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { Badge } from "@/components/ui/badge";
import { FieldDescription, FieldError, FieldLegend, FieldSet } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { BillingCycle, Plan } from "@/lib/api/domains/setup/types";
import { cn } from "@/lib/utils";

/** RadioCard group of plans with price per cycle, trial and highlights. Enterprise is shown but can't be chosen. */
export function PlanPicker<T extends FieldValues>({
  name,
  control,
  plans,
  cycle,
}: {
  name: Path<T>;
  control: Control<T>;
  plans: Plan[];
  cycle: BillingCycle;
}) {
  const selfServe = plans.filter((p) => p.selfServe);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <FieldSet data-invalid={fieldState.invalid} className="@container">
          <FieldLegend variant="label">Plan</FieldLegend>
          <RadioGroup
            value={field.value ?? ""}
            onValueChange={(v) => field.onChange(v)}
            aria-invalid={fieldState.invalid}
            className="grid gap-3 @2xl:grid-cols-3 @md:grid-cols-2"
          >
            {selfServe.map((plan) => {
              const price = plan.prices.find((p) => p.cycle === cycle);
              const selected = field.value === plan.key;
              return (
                <label
                  key={plan.key}
                  htmlFor={`${field.name}-${plan.key}`}
                  className={cn(
                    "flex min-w-0 cursor-pointer flex-col gap-3 rounded-card border bg-card p-4 shadow-card transition-colors hover:border-primary/40 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    selected && "border-primary bg-accent/40 ring-2 ring-primary",
                  )}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-heading text-base font-semibold">{plan.name}</span>
                    <RadioGroupItem id={`${field.name}-${plan.key}`} value={plan.key} aria-invalid={fieldState.invalid} />
                  </span>
                  {price ? (
                    <span>
                      <MoneyText value={price.amount} emphasis className="text-lg" />
                      <span className="text-sm text-muted-foreground"> per {cycle === "monthly" ? "month" : "year"}</span>
                    </span>
                  ) : null}
                  <Badge variant="secondary" className="h-auto w-fit max-w-full py-1 text-left whitespace-normal">
                    {plan.trialDays} days free · no card
                  </Badge>
                  <span className="text-sm text-muted-foreground">{plan.description}</span>
                  <span aria-hidden className="h-px bg-border" />
                  <ul className="space-y-1 text-sm">
                    {plan.highlights.slice(0, 5).map((h) => (
                      <li key={h} className="flex gap-2">
                        <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                        {h}
                      </li>
                    ))}
                  </ul>
                </label>
              );
            })}
          </RadioGroup>
          <FieldDescription>Payment details and plan changes live in Billing after setup.</FieldDescription>
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </FieldSet>
      )}
    />
  );
}
