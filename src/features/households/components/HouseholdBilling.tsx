"use client";

// M3 household subscription and the Lite → full upgrade. Plan cards follow the setup PlanPicker (radio cards);
// payment always happens on the provider's hosted checkout; invoices reuse the M2 InvoicesScreen.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon, CreditCardIcon, ShieldCheckIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import type { BillingInterval } from "@/lib/api/domains/billing/types";
import type { Household, HouseholdPlanOption, HouseholdSubscription, UpgradePreview } from "@/lib/api/domains/households/types";
import { cn } from "@/lib/utils";
import { householdCheckoutAction, upgradeHouseholdAction } from "../actions";
import { featureLabel, planLabel } from "../labels";
import { PlanStatusBadge } from "./HouseholdBits";

type PlanKey = HouseholdPlanOption["key"];

export function IntervalToggle({ value, onChange }: { value: BillingInterval; onChange: (v: BillingInterval) => void }) {
  return (
    <ToggleGroup variant="outline" aria-label="Billing interval" value={[value]} onValueChange={(v: string[]) => v[0] && onChange(v[0] as BillingInterval)}>
      <ToggleGroupItem value="monthly" className="h-11 px-4">
        Monthly
      </ToggleGroupItem>
      <ToggleGroupItem value="annual" className="h-11 px-4">
        Annual · 2 months free
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export function HouseholdPlanCards({ plans, interval, value, onChange, trial }: { plans: HouseholdPlanOption[]; interval: BillingInterval; value: string; onChange: (k: PlanKey) => void; trial: boolean }) {
  return (
    <RadioGroup aria-label="Plan" value={value} onValueChange={(v) => onChange(v as PlanKey)} className="@container grid gap-3 md:grid-cols-3">
      {plans.map((p) => {
        const selected = value === p.key;
        return (
          <label
            key={p.key}
            htmlFor={`plan-${p.key}`}
            className={cn(
              "flex min-w-0 cursor-pointer flex-col gap-3 rounded-card border bg-card p-4 shadow-card transition-colors hover:border-primary/40 has-focus-visible:ring-2 has-focus-visible:ring-ring",
              selected && "border-primary bg-accent/40 ring-2 ring-primary",
            )}
          >
            <span className="flex items-start justify-between gap-2">
              <span className="font-heading text-base font-semibold">
                {p.name}
                {p.current ? (
                  <Badge variant="outline" className="ml-2">
                    Current
                  </Badge>
                ) : null}
              </span>
              <RadioGroupItem id={`plan-${p.key}`} value={p.key} />
            </span>
            <span>
              <MoneyText value={interval === "annual" ? p.annual : p.monthly} emphasis className="text-lg" />
              <span className="text-sm text-muted-foreground"> per {interval === "annual" ? "year" : "month"}</span>
            </span>
            {trial ? (
              <Badge variant="secondary" className="h-auto w-fit py-1">
                {p.trialDays} days free · no card
              </Badge>
            ) : null}
            <span className="text-sm text-muted-foreground">{p.summary}</span>
            <span aria-hidden className="h-px bg-border" />
            <ul className="space-y-1 text-sm">
              <li className="flex gap-2">
                <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                {p.limits.properties === null ? "Unlimited properties" : `${p.limits.properties} ${p.limits.properties === 1 ? "property" : "properties"}`}
              </li>
              <li className="flex gap-2">
                <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                {p.limits.staff === null ? "Unlimited staff" : `Up to ${p.limits.staff} staff`}
              </li>
              {p.features.filter((f) => f !== "hc.core").map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  {featureLabel[f]}
                </li>
              ))}
            </ul>
          </label>
        );
      })}
    </RadioGroup>
  );
}

function PlanStatusCard({ sub, currency }: { sub: HouseholdSubscription; currency: string }) {
  return (
    <SectionCard title="Your plan" action={<PlanStatusBadge subscription={sub} />}>
      <MetaList
        items={[
          { label: "Plan", value: planLabel[sub.plan] },
          ...(sub.price && sub.interval ? [{ label: "Price", value: <><MoneyText value={sub.price} /> per {sub.interval === "annual" ? "year" : "month"}</> }] : []),
          ...(sub.trialEndsOn && sub.status === "trialing" ? [{ label: "Trial ends", value: fmtDate(sub.trialEndsOn, "long") }] : []),
          ...(sub.renewsOn ? [{ label: sub.status === "cancelled" ? "Ends" : "Renews", value: fmtDate(sub.renewsOn, "long") }] : []),
          { label: "Payment method", value: sub.paymentMethod ? `${sub.paymentMethod.brand} ending ${sub.paymentMethod.last4}` : "None yet" },
          { label: "Limits", value: `${sub.limits.properties ?? "Unlimited"} properties · ${sub.limits.staff ?? "unlimited"} staff` },
        ]}
      />
      <p className="mt-3 text-xs text-muted-foreground">Prices in {currency}. Card details are entered on our payment provider’s secure page, never here.</p>
    </SectionCard>
  );
}

export function HouseholdBillingScreen({ household, sub, plans, returned }: { household: Pick<Household, "id" | "slug" | "currency">; sub: HouseholdSubscription; plans: HouseholdPlanOption[]; returned?: "success" | "cancel" }) {
  const router = useRouter();
  const { run, pending } = useAdminWrite();
  const [interval, setInterval] = useState<BillingInterval>(sub.interval ?? "monthly");
  const [plan, setPlan] = useState<string>(sub.plan === "lite" ? "family" : sub.plan);
  const unchanged = plan === sub.plan && interval === sub.interval && !!sub.paymentMethod;
  const trialing = sub.status === "trialing";
  const checkout = () =>
    run(() => householdCheckoutAction(household.id, { plan, interval, slug: household.slug }), {
      refresh: false,
      onDone: (r) => (r.url ? router.push(r.url) : router.refresh()),
    });
  return (
    <div className="space-y-6">
      {returned === "success" ? (
        <Alert>
          <ShieldCheckIcon aria-hidden />
          <AlertTitle>Payment details saved</AlertTitle>
          <AlertDescription>{trialing ? "Your trial continues. Billing starts when it ends." : "Your plan is active. The invoice is below."}</AlertDescription>
        </Alert>
      ) : returned === "cancel" ? (
        <Alert>
          <AlertTitle>Checkout cancelled</AlertTitle>
          <AlertDescription>Nothing changed and you weren’t charged.</AlertDescription>
        </Alert>
      ) : null}
      {sub.status === "past_due" ? (
        <Alert variant="destructive">
          <AlertTitle>Your last payment failed</AlertTitle>
          <AlertDescription>Update your payment method to keep every feature. Nothing is deleted.</AlertDescription>
        </Alert>
      ) : null}
      <PlanStatusCard sub={sub} currency={household.currency} />
      <SectionCard title={sub.paymentMethod ? "Change plan" : "Choose a plan"} action={<IntervalToggle value={interval} onChange={setInterval} />}>
        <div className="space-y-4">
          <HouseholdPlanCards plans={plans} interval={interval} value={plan} onChange={setPlan} trial={false} />
          {trialing ? <p className="text-sm text-muted-foreground">You keep your trial: paying now only saves your card, and billing starts on {fmtDate(sub.trialEndsOn!, "long")}.</p> : null}
          <SubmitButton pending={pending} disabledReason={unchanged ? "This is already your plan." : undefined} onClick={checkout}>
            <CreditCardIcon aria-hidden />
            Continue to secure checkout
          </SubmitButton>
        </div>
      </SectionCard>
    </div>
  );
}

export function UpgradeScreen({ household, preview }: { household: Pick<Household, "id" | "slug" | "name">; preview: UpgradePreview }) {
  const router = useRouter();
  const { run } = useAdminWrite();
  const [key] = useState(newKey);
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const [plan, setPlan] = useState<PlanKey>("family");
  const chosen = preview.plans.find((p) => p.key === plan)!;
  const confirm = async () => {
    const r = await run(() => upgradeHouseholdAction(household.id, { plan, interval, key, slug: household.slug }), { success: `${household.name} now has full HomeConnect`, refresh: false });
    if (r === null) return false;
    router.push(`/homeconnect/${household.slug}`);
    router.refresh();
  };
  return (
    <div className="space-y-6">
      <SectionCard title="Everything stays as it is">
        <p className="mb-3 text-sm text-muted-foreground">
          The upgrade happens on this same household{preview.camp ? ` (House ${preview.camp.houseNumber}, ${preview.camp.name})` : ""}. These records keep their history and links, and nothing is copied or created twice.
        </p>
        <ItemGroup className="grid gap-2 sm:grid-cols-2">
          {preview.kept.map((k) => (
            <Item key={k.label} variant="outline" size="sm">
              <ItemMedia variant="icon">
                <CheckIcon aria-hidden />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {k.count} {k.label.toLowerCase()}
                </ItemTitle>
                <ItemDescription>{k.examples.length ? k.examples.join(", ") + (k.count > k.examples.length ? ", …" : "") : "None yet"}</ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
        {preview.camp ? <p className="mt-3 text-sm text-muted-foreground">Camp residents keep their access in {preview.camp.name}. HomeConnect in the camp app shows the same records.</p> : null}
      </SectionCard>
      <SectionCard title="Choose your plan" action={<IntervalToggle value={interval} onChange={setInterval} />}>
        <HouseholdPlanCards plans={preview.plans} interval={interval} value={plan} onChange={setPlan} trial />
      </SectionCard>
      <ConfirmDialog
        trigger={<SubmitButton pending={false}>Upgrade {household.name}</SubmitButton>}
        title={`Upgrade to ${chosen.name}?`}
        description={`Your ${chosen.trialDays}-day free trial starts now. Add a card in Billing before it ends. Nothing is charged today.`}
        confirmLabel="Upgrade"
        onConfirm={confirm}
      >
        <ul className="space-y-1 text-sm">
          {preview.kept.filter((k) => k.count > 0).map((k) => (
            <li key={k.label} className="flex gap-2">
              <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              Keeps {k.count} {k.label.toLowerCase()}
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </div>
  );
}
