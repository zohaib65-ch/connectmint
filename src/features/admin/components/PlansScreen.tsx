"use client";

import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toast } from "@/components/ui/toast";
import type { BillingInterval, ChangePreview, PlanOption, Subscription } from "@/lib/api/domains/billing/types";
import { featureLabels } from "@/lib/entitlements/feature-labels";
import { planLabel, type PlanKey } from "@/lib/entitlements/plans";
import { formatMoney } from "@/lib/format/money";
import { adminAction } from "../actions";
import { useAdminWrite } from "./kit";

const ORDER: PlanKey[] = ["starter", "plus", "premium", "enterprise"];

/** BIL-02: compare plans, preview the impact of a change, then confirm. Upgrades apply now; downgrades at renewal. */
export function PlansScreen({ campId, plans, subscription }: { campId: string; plans: PlanOption[]; subscription: Subscription }) {
  const { run, pending, online } = useAdminWrite();
  const [interval, setInterval] = useState<BillingInterval>(subscription.interval);
  const [target, setTarget] = useState<PlanKey | null>(null);
  const [preview, setPreview] = useState<ChangePreview | null>(null);

  const choose = async (plan: PlanKey) => {
    setTarget(plan);
    setPreview(null);
    const p = await run(() => adminAction("previewPlanChange", campId, { plan, interval }), { refresh: false });
    if (p) setPreview(p);
    else setTarget(null);
  };
  const confirm = async () => {
    if (!target) return;
    const r = await run(() => adminAction("changePlan", campId, { plan: target, interval }, subscription.version), { refresh: true });
    if (!r) return;
    if (r.redirectUrl) {
      window.location.assign(r.redirectUrl);
      return;
    }
    toast.add({ title: preview?.effective === "now" ? `You're on ${planLabel[target]}` : `${planLabel[target]} starts at renewal`, description: preview?.effective === "now" ? "New features are available now." : undefined, type: "success" });
    setTarget(null);
  };
  const rank = (k: PlanKey) => ORDER.indexOf(k);

  return (
    <div className="space-y-4">
      <ToggleGroup value={[interval]} onValueChange={(v) => v[0] && setInterval(v[0] as BillingInterval)} aria-label="Billing period">
        <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
        <ToggleGroupItem value="annual">Annual (2 months free)</ToggleGroupItem>
      </ToggleGroup>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const current = p.current && interval === subscription.interval;
          const prev = plans.find((x) => rank(x.key) === rank(p.key) - 1);
          const added = prev ? p.features.filter((f) => !prev.features.includes(f)) : p.features.slice(0, 8);
          return (
            <li key={p.key}>
              <Card className={current ? "h-full ring-2 ring-brand" : "h-full"}>
                <CardContent className="flex h-full flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-heading text-lg font-semibold">{planLabel[p.key]}</h2>
                    {p.current ? <Badge>Current</Badge> : null}
                  </div>
                  <p>
                    <span className="font-heading text-2xl font-semibold">
                      <MoneyText value={interval === "monthly" ? p.monthly : p.annual} />
                    </span>
                    <span className="text-sm text-muted-foreground"> / {interval === "monthly" ? "month" : "year"}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">{p.summary}</p>
                  <ul className="space-y-1 text-sm">
                    <li>{p.limits.residents ? `${p.limits.residents.toLocaleString()} residents` : "Unlimited residents"}</li>
                    <li>{p.limits.storageGb} GB storage</li>
                    <li>{p.limits.admins} admins</li>
                    {added.slice(0, 6).map((f) => (
                      <li key={f} className="flex items-center gap-1.5">
                        <CheckIcon aria-hidden className="size-3.5 text-success" />
                        {featureLabels[f]}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-2">
                    <Button className="w-full" variant={current ? "outline" : rank(p.key) > rank(subscription.plan) ? "default" : "outline"} disabled={current || !online || pending} onClick={() => choose(p.key)}>
                      {current ? "Your plan" : p.key === subscription.plan ? `Switch to ${interval}` : rank(p.key) > rank(subscription.plan) ? `Upgrade to ${planLabel[p.key]}` : `Move to ${planLabel[p.key]}`}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      <ResponsiveDialog
        open={!!target}
        onOpenChange={(o) => !o && !pending && setTarget(null)}
        title={target ? `Change to ${planLabel[target]} (${interval})` : "Change plan"}
        description="Check what changes before you confirm."
        footer={
          <>
            <Button variant="outline" onClick={() => setTarget(null)} disabled={pending}>Cancel</Button>
            <Button onClick={confirm} disabled={!preview || !!preview.blocked || pending || !online} aria-busy={pending}>
              {preview?.needsPaymentMethod ? "Continue to payment" : "Confirm change"}
            </Button>
          </>
        }
      >
        {!preview ? (
          <div className="space-y-2" aria-busy>
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            {preview.blocked ? (
              <Alert variant="destructive">
                <AlertTitle>You can’t move to this plan yet</AlertTitle>
                <AlertDescription>{preview.blocked}</AlertDescription>
              </Alert>
            ) : null}
            <p>
              {preview.effective === "now" ? "Starts now." : `Starts on ${preview.effectiveOn}, when your current period ends. Until then nothing changes.`}{" "}
              {preview.dueNow.amountMinor > 0 ? `You pay ${formatMoney(preview.dueNow)} today for the rest of this period.` : null} Then {formatMoney(preview.nextInvoice)} per {interval === "monthly" ? "month" : "year"}.
            </p>
            {preview.gained.length ? (
              <div>
                <p className="font-medium">You get</p>
                <p className="text-muted-foreground">{preview.gained.map((g) => g.label).join(", ")}</p>
              </div>
            ) : null}
            {preview.lost.length ? (
              <Alert>
                <AlertTitle>You lose</AlertTitle>
                <AlertDescription>{preview.lost.map((g) => g.label).join(", ")}. Their data is kept for 90 days and can be exported.</AlertDescription>
              </Alert>
            ) : null}
            {preview.overLimits.filter((o) => !preview.blocked || o.label !== "Active residents").map((o) => (
              <p key={o.label} className="text-attention-foreground">
                {o.label}: you use {o.used.toLocaleString()}
                {o.unit ? ` ${o.unit}` : ""}, the new plan allows {o.limit.toLocaleString()}
                {o.unit ? ` ${o.unit}` : ""}.
              </p>
            ))}
            {preview.needsPaymentMethod ? <p className="text-muted-foreground">You’ll add a card on the payment provider’s secure page.</p> : null}
          </div>
        )}
      </ResponsiveDialog>
    </div>
  );
}
