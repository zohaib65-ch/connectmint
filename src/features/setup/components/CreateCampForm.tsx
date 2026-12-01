"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { ComboboxField, ToggleGroupField } from "@/components/forms/fields-choice";
import { SelectField, TextField } from "@/components/forms/fields";
import { toast } from "@/components/ui/toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import type { Plan } from "@/lib/api/domains/setup/types";
import { createCampAction } from "../actions";
import { createCampSchema, slugify, type CreateCampValues } from "../schemas";
import { PlanPicker } from "./PlanPicker";
import { SetupFooter } from "./SetupFooter";
import { SlugField, type SlugCheck } from "./SlugField";

const locales = [
  { value: "en-GB", label: "English (United Kingdom)" },
  { value: "en-US", label: "English (United States)" },
  { value: "en-AE", label: "English (United Arab Emirates)" },
  { value: "ar-AE", label: "العربية (الإمارات)" },
  { value: "fr-FR", label: "Français (France)" },
  { value: "de-DE", label: "Deutsch (Deutschland)" },
];

function supported(kind: "timeZone" | "currency"): string[] {
  try {
    return Intl.supportedValuesOf(kind);
  } catch {
    return kind === "timeZone" ? ["Asia/Dubai", "Europe/London", "UTC"] : ["AED", "GBP", "EUR", "USD"];
  }
}

/** SET-01 form: about your camp, then the plan. Never optimistic. */
export function CreateCampForm({ plans }: { plans: Plan[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverDown, setServerDown] = useState(false);
  const [denied, setDenied] = useState<string | null>(null);
  const slugEdited = useRef(false);
  const [slugState, setSlugState] = useState<SlugCheck["state"]>("idle");
  const form = useForm<CreateCampValues>({
    resolver: zodResolver(createCampSchema),
    defaultValues: { name: "", slug: "", timeZone: "", currency: "", locale: "en-GB", billingCycle: "monthly", planKey: undefined },
    mode: "onTouched",
  });
  const [name, slug, cycle] = useWatch({ control: form.control, name: ["name", "slug", "billingCycle"] });

  // Device zone as the default; read after mount so the server render matches.
  useEffect(() => {
    if (!form.getValues("timeZone")) form.setValue("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [form]);

  useEffect(() => {
    if (!slugEdited.current) form.setValue("slug", slugify(name ?? ""));
  }, [name, form]);

  const zones = useMemo(() => supported("timeZone").map((z) => ({ value: z, label: z.replace(/_/g, " ") })), []);
  const currencies = useMemo(() => {
    const names = new Intl.DisplayNames(["en"], { type: "currency" });
    return supported("currency").map((c) => ({ value: c, label: `${c} · ${names.of(c) ?? c}` }));
  }, []);

  const onCheck = useCallback((c: SlugCheck) => setSlugState(c.state), []);

  const submit = form.handleSubmit((values) => {
    if (slugState === "taken") {
      form.setFocus("slug");
      return;
    }
    startTransition(async () => {
      setServerDown(false);
      const result = await createCampAction(values);
      if (result.ok) {
        toast.add({ title: "Camp created", type: "success" });
        router.push(`/c/${result.data.slug}/setup/brand`);
        return;
      }
      const p = result.problem;
      if (p.status === 409 && p.code === "slug_taken") {
        const suggestion = (p.current as { suggestion?: string } | undefined)?.suggestion;
        form.setError("slug", { type: "server", message: `This address is taken.${suggestion ? ` Try ${suggestion}.` : ""}` });
        form.setFocus("slug");
      } else if (p.status === 403) setDenied(p.detail ?? null);
      else if (p.status === 422) applyServerErrors(form, p);
      else setServerDown(true);
    });
  });

  if (denied)
    return (
      <Alert>
        <AlertTitle>You can&apos;t create another camp</AlertTitle>
        <AlertDescription className="text-foreground">{denied}</AlertDescription>
      </Alert>
    );

  return (
    <form noValidate onSubmit={submit} className="space-y-8">
      {serverDown ? (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground">
            We couldn&apos;t create your camp because the server didn&apos;t respond. Your answers are still here, so try again.
          </AlertDescription>
        </Alert>
      ) : null}
      <FieldSet>
        <FieldLegend>About your camp</FieldLegend>
        <FieldGroup>
          <TextField name="name" control={form.control} label="Camp name" autoComplete="organization" />
          <SlugField
            name="slug"
            control={form.control}
            value={slug ?? ""}
            setValue={form.setValue}
            onEdited={() => (slugEdited.current = true)}
            onCheck={onCheck}
          />
          <ComboboxField name="timeZone" control={form.control} label="Time zone" options={zones} placeholder="Search time zones" />
          <ComboboxField name="currency" control={form.control} label="Currency" options={currencies} placeholder="Search currencies" />
          <SelectField name="locale" control={form.control} label="Language and region" options={locales} />
        </FieldGroup>
      </FieldSet>
      <FieldSet>
        <FieldLegend>Choose a plan</FieldLegend>
        <FieldGroup>
          <ToggleGroupField
            name="billingCycle"
            control={form.control}
            label="Billing"
            options={[
              { value: "monthly", label: "Monthly" },
              { value: "annual", label: "Annual" },
            ]}
          />
          <PlanPicker name="planKey" control={form.control} plans={plans} cycle={cycle ?? "monthly"} />
        </FieldGroup>
      </FieldSet>
      <SetupFooter primaryLabel="Create camp" primaryPending={pending} offlineReason="Connect to create your camp." />
    </form>
  );
}
