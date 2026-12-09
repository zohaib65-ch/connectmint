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
import { WizardShell } from "@/components/layout/WizardShell";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { SETUP_STEPS } from "../steps";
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
  const [planOpen, setPlanOpen] = useState(false);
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
    return supported("currency").map((c) => ({ value: c, label: `${c}, ${names.of(c) ?? c}` }));
  }, []);

  const onCheck = useCallback((c: SlugCheck) => setSlugState(c.state), []);

  const submit = form.handleSubmit(
    (values) => {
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
          setPlanOpen(false);
          form.setError("slug", { type: "server", message: `This address is taken.${suggestion ? ` Try ${suggestion}.` : ""}` });
          form.setFocus("slug");
        } else if (p.status === 403) setDenied(p.detail ?? null);
        else if (p.status === 422) applyServerErrors(form, p);
        else setServerDown(true);
      });
    },
    (errors) => {
      if (["name", "slug", "timeZone", "currency", "locale"].some((k) => k in errors)) setPlanOpen(false);
    },
  );

  const toPlan = async () => {
    const ok = await form.trigger(["name", "slug", "timeZone", "currency", "locale"], { shouldFocus: true });
    if (!ok) return;
    if (slugState === "taken") return form.setFocus("slug");
    setPlanOpen(true);
  };

  const shell = (body: React.ReactNode) => (
    <WizardShell
      steps={SETUP_STEPS}
      current={1}
      title="Your camp"
      description="Name your camp and set its locale. You'll pick a plan next."
    >
      <OfflineBanner />
      {body}
    </WizardShell>
  );

  if (denied)
    return shell(
      <Alert>
        <AlertTitle>You can&apos;t create another camp</AlertTitle>
        <AlertDescription className="text-foreground">{denied}</AlertDescription>
      </Alert>,
    );

  return shell(
    <form noValidate onSubmit={submit} className="space-y-8">
      {serverDown ? (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground">
            We couldn&apos;t create your camp because the server didn&apos;t respond. Your answers are still here, so try again.
          </AlertDescription>
        </Alert>
      ) : null}
      <FieldSet className="@container rounded-card border bg-background/40 p-4 md:p-5">
        <FieldLegend className="flex items-center gap-2">About your camp</FieldLegend>
        <FieldGroup className="grid gap-x-4 gap-y-5 @xl:grid-cols-2 [&>*:nth-child(-n+2)]:@xl:col-span-2">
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
      <SetupFooter primaryLabel="Continue" onPrimary={toPlan} offlineReason="Connect to create your camp." />
      <Dialog open={planOpen} onOpenChange={(o) => !pending && setPlanOpen(o)}>
        <DialogContent className="flex max-h-[92svh] flex-col gap-0 p-0 sm:max-w-5xl">
          <DialogHeader className="border-b p-5 md:p-6">
            <DialogTitle className="text-2xl">Choose a plan</DialogTitle>
            <DialogDescription>Every plan starts with a free trial. No card needed. You can change it later in Billing.</DialogDescription>
          </DialogHeader>
          <div className="flex-1 space-y-5 overflow-y-auto p-5 md:p-6">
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
          </div>
          <DialogFooter className="m-0 flex-row items-center justify-between rounded-b-xl border-t bg-muted/40 p-4 md:px-6">
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setPlanOpen(false)} disabled={pending}>
              Back
            </Button>
            <Button type="button" className="min-h-11 px-6" onClick={() => void submit()} disabled={pending} aria-busy={pending}>
              {pending ? <Spinner aria-hidden /> : null}
              Create camp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>,
  );
}
