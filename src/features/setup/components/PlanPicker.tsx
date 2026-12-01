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
  const contact = plans.filter((p) => !p.selfServe);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <FieldSet data-invalid={fieldState.invalid}>
          <FieldLegend variant="label">Plan</FieldLegend>
          <RadioGroup
            value={field.value ?? ""}
            onValueChange={(v) => field.onChange(v)}
            aria-invalid={fieldState.invalid}
            className="grid gap-3 md:grid-cols-3"
          >
            {selfServe.map((plan) => {
              const price = plan.prices.find((p) => p.cycle === cycle);
              const selected = field.value === plan.key;
              return (
                <label
                  key={plan.key}
                  htmlFor={`${field.name}-${plan.key}`}
                  className={cn(
                    "flex cursor-pointer flex-col gap-3 rounded-card border bg-card p-4 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    selected && "border-[var(--spruce)] ring-1 ring-[var(--spruce)]",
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
                  <Badge variant="secondary" className="w-fit">
                    Free for {plan.trialDays} days, no card needed
                  </Badge>
                  <span className="text-sm text-muted-foreground">{plan.description}</span>
                  <ul className="space-y-1 text-sm">
                    {plan.highlights.slice(0, 5).map((h) => (
                      <li key={h} className="flex gap-2">
                        <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--spruce)]" />
                        {h}
                      </li>
                    ))}
                  </ul>
                </label>
              );
            })}
            {contact.map((plan) => (
              <div key={plan.key} className="flex flex-col gap-2 rounded-card border border-dashed p-4 md:col-span-3">
                <span className="flex items-start justify-between gap-2">
                  <span className="font-heading text-base font-semibold" id={`${field.name}-${plan.key}-label`}>
                    {plan.name}
                  </span>
                  <RadioGroupItem value={plan.key} disabled aria-labelledby={`${field.name}-${plan.key}-label`} />
                </span>
                <span className="text-sm text-muted-foreground">
                  {plan.description} Enterprise is set up with ConnectMint.{" "}
                  {plan.contactUrl ? (
                    <a
                      href={plan.contactUrl}
                      className="text-[var(--spruce)] underline underline-offset-4"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Contact us
                    </a>
                  ) : null}
                </span>
              </div>
            ))}
          </RadioGroup>
          <FieldDescription>Payment details and plan changes live in Billing after setup.</FieldDescription>
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </FieldSet>
      )}
    />
  );
}
