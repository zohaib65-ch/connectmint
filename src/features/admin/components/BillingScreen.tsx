"use client";

import { CreditCardIcon, TicketPercentIcon } from "lucide-react";
import { useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import type { BillingSummary, SubscriptionStatus } from "@/lib/api/domains/billing/types";
import { planLabel } from "@/lib/entitlements/plans";
import { adminAction } from "../actions";
import { TextInput, useAdminWrite } from "./kit";

export const subStatus: Record<SubscriptionStatus, { s: "verified" | "pending" | "overdue" | "late" | "revoked" | "cancelled"; l: string }> = {
  trialing: { s: "pending", l: "Trial" },
  active: { s: "verified", l: "Active" },
  past_due: { s: "overdue", l: "Payment failed" },
  grace: { s: "late", l: "Grace period" },
  suspended: { s: "revoked", l: "Suspended" },
  cancelled: { s: "cancelled", l: "Cancelled" },
};
export const invoiceStatus = { paid: { s: "paid", l: "Paid" }, open: { s: "pending", l: "Open" }, failed: { s: "overdue", l: "Failed" }, void: { s: "cancelled", l: "Void" } } as const;

/** BIL-01: plan, entitlements, usage against limits, payment method, coupon, renewal. */
export function BillingScreen({ campId, base, timeZone, data, returned }: { campId: string; base: string; timeZone: string; data: BillingSummary; returned?: "success" | "cancel" }) {
  const { run, pending, online, errors } = useAdminWrite();
  const [code, setCode] = useState("");
  const s = data.subscription;
  const portal = async (purpose: "payment_method" | "checkout") => {
    const r = await run(() => adminAction("billingPortal", campId, { purpose, returnUrl: `${base}/admin/billing` }), { refresh: false });
    if (r) window.location.assign(r.url);
  };
  const [now] = useState(() => Date.now());
  const trialDays = s.trialEndsOn ? Math.max(0, Math.ceil((Date.parse(s.trialEndsOn) - now) / 86_400_000)) : null;

  return (
    <div className="space-y-6">
      {returned === "success" ? (
        <Alert>
          <AlertTitle>Payment details saved</AlertTitle>
          <AlertDescription>The payment provider confirmed your details.</AlertDescription>
        </Alert>
      ) : returned === "cancel" ? (
        <Alert>
          <AlertTitle>Nothing changed</AlertTitle>
          <AlertDescription>You left the payment page before finishing.</AlertDescription>
        </Alert>
      ) : null}

      {s.status === "grace" || s.status === "past_due" ? (
        <Alert variant="destructive">
          <AlertTitle>Your last payment failed</AlertTitle>
          <AlertDescription>
            {s.graceEndsAt ? (
              <>
                Everything keeps working until <DateText value={s.graceEndsAt} format="dateLong" timeZone={timeZone} />. After that the camp is suspended (read-only) until you pay.
              </>
            ) : (
              "Update your payment method or retry the payment."
            )}
            <span className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" disabled={!online || pending} onClick={() => run(() => adminAction("retryPayment", campId), { success: "Payment succeeded. Thank you." })}>
                Retry payment
              </Button>
              <Button size="sm" variant="outline" disabled={!online || pending} onClick={() => portal("payment_method")}>
                Update card
              </Button>
              <ButtonLink href={`${base}/admin/exports`} size="sm" variant="ghost">
                Export data
              </ButtonLink>
            </span>
          </AlertDescription>
        </Alert>
      ) : null}
      {s.status === "suspended" ? (
        <Alert variant="destructive">
          <AlertTitle>Camp suspended</AlertTitle>
          <AlertDescription>
            Residents can read and export, but changes are paused. Pay to restore everything at once.{" "}
            <ButtonLink href={`${base}/admin/exports`} size="sm" variant="outline">Export data</ButtonLink>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Plan" action={<StatusBadge status={subStatus[s.status].s} label={subStatus[s.status].l} size="sm" />}>
          <p className="font-heading text-2xl font-semibold">{planLabel[s.plan]}</p>
          <p className="text-sm text-muted-foreground">
            <MoneyText value={s.price} /> per {s.interval === "monthly" ? "month" : "year"}
            {s.coupon ? ` with ${s.coupon.code} (${s.coupon.percentOff}% off)` : ""}
          </p>
          <div className="mt-4">
            <MetaList
              items={[
                ...(trialDays !== null ? [{ label: "Trial", value: `${trialDays} days left` }] : []),
                { label: s.autoRenew ? "Renews" : "Ends", value: s.renewsOn ? <DateText value={s.renewsOn} format="dateLong" timeZone={timeZone} /> : "—" },
                ...(data.nextInvoice ? [{ label: "Next invoice", value: <MoneyText value={data.nextInvoice} /> }] : []),
                ...(s.scheduledChange ? [{ label: "Scheduled change", value: <>{planLabel[s.scheduledChange.plan]} ({s.scheduledChange.interval}) from <DateText value={s.scheduledChange.effectiveOn} format="dateLong" timeZone={timeZone} /></> }] : []),
              ]}
            />
          </div>
          {trialDays !== null && !s.paymentMethod ? (
            <Alert className="mt-4">
              <AlertTitle>Add a payment method before your trial ends</AlertTitle>
              <AlertDescription>Otherwise the camp is suspended when the trial ends.</AlertDescription>
            </Alert>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <ButtonLink href={`${base}/admin/billing/plans`}>Change plan</ButtonLink>
            {s.scheduledChange ? (
              <ConfirmDialog
                trigger={<Button variant="outline" disabled={!online || pending}>Keep current plan</Button>}
                title="Cancel the scheduled change?"
                description={`You stay on ${planLabel[s.plan]}.`}
                confirmLabel="Keep current plan"
                onConfirm={async () => !!(await run(() => adminAction("cancelScheduledChange", campId, s.version), { success: "Scheduled change cancelled" }))}
              />
            ) : null}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 border-t pt-4">
            <Label htmlFor="auto-renew" className="flex flex-col items-start gap-0.5 font-normal">
              <span className="font-medium">Auto-renew</span>
              <span className="text-[13px] text-muted-foreground">{s.autoRenew ? "We charge the card on the renewal date." : "The plan ends on the renewal date."}</span>
            </Label>
            <Switch id="auto-renew" checked={s.autoRenew} disabled={!online || pending} onCheckedChange={(v) => run(() => adminAction("setAutoRenew", campId, v, s.version), { success: v ? "Auto-renew on" : "Auto-renew off" })} />
          </div>
        </SectionCard>

        <SectionCard title="Usage">
          <ul className="space-y-4">
            {data.usage.map((u) => {
              const pct = u.limit ? Math.round((u.used / u.limit) * 100) : 0;
              const over = u.limit !== null && u.used > u.limit;
              return (
                <li key={u.key} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{u.label}</span>
                    <span className="tabular text-muted-foreground">
                      {u.used.toLocaleString()}
                      {u.unit ? ` ${u.unit}` : ""} {u.limit !== null ? `of ${u.limit.toLocaleString()}${u.unit ? ` ${u.unit}` : ""}` : "(no limit)"}
                    </span>
                  </div>
                  {u.limit !== null ? <Progress value={Math.min(100, pct)} aria-label={`${u.label}: ${pct}%`} className={pct >= 90 ? "[&_[data-slot=progress-indicator]]:bg-attention" : undefined} /> : null}
                  {over ? <p className="text-[13px] text-destructive">Over the limit. Nothing stops working, but upgrade or free up space.</p> : pct >= 90 ? <p className="text-[13px] text-attention-foreground">Nearly at the limit.</p> : null}
                </li>
              );
            })}
          </ul>
        </SectionCard>

        <SectionCard title="Payment method">
          {s.paymentMethod ? (
            <p className="flex items-center gap-2 text-sm">
              <CreditCardIcon aria-hidden className="size-4" />
              {s.paymentMethod.brand} ending {s.paymentMethod.last4} · expires {String(s.paymentMethod.expMonth).padStart(2, "0")}/{s.paymentMethod.expYear}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No payment method yet.</p>
          )}
          <p className="mt-2 text-[13px] text-muted-foreground">Card details are entered on the payment provider’s secure page. CollabMint never sees them.</p>
          <Button className="mt-3" variant="outline" disabled={!online || pending} onClick={() => portal("payment_method")}>
            {s.paymentMethod ? "Update payment method" : "Add payment method"}
          </Button>
        </SectionCard>

        <SectionCard title="Coupon">
          {s.coupon ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm">
                <TicketPercentIcon aria-hidden className="size-4" />
                <span className="font-mono">{s.coupon.code}</span> · {s.coupon.percentOff}% off
                {s.coupon.endsOn ? (
                  <>
                    {" "}until <DateText value={s.coupon.endsOn} format="dateLong" timeZone={timeZone} />
                  </>
                ) : null}
              </span>
              <Button size="sm" variant="ghost" disabled={!online || pending} onClick={() => run(() => adminAction("removeCoupon", campId), { success: "Coupon removed" })}>
                Remove
              </Button>
            </div>
          ) : (
            <form noValidate
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run(() => adminAction("applyCoupon", campId, code), { success: "Coupon applied" })) setCode("");
              }}
            >
              <div className="flex-1">
                <TextInput id="coupon" label="Coupon code" value={code} onChange={(v) => setCode(v.toUpperCase())} error={errors.code} maxLength={30} />
              </div>
              <Button type="submit" disabled={!online || pending || !code.trim()}>
                Apply
              </Button>
            </form>
          )}
        </SectionCard>
      </div>

      <SectionCard title="What's included" action={<ButtonLink href={`${base}/admin/billing/invoices`} variant="outline" size="sm">Invoices</ButtonLink>}>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {s.entitlements.map((e) => (
            <li key={e.key} className="flex items-center justify-between gap-2 text-sm">
              <span className={e.included ? undefined : "text-muted-foreground"}>{e.label}</span>
              {e.included ? (e.override ? <Badge variant="outline">Added for you</Badge> : <Badge variant="secondary">Included</Badge>) : <Badge variant="outline">{planLabel[e.plan]}</Badge>}
            </li>
          ))}
        </ul>
      </SectionCard>

      {data.recentInvoices.length ? (
        <SectionCard title="Recent invoices">
          <ul className="divide-y">
            {data.recentInvoices.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  {i.number} · <DateText value={i.issuedOn} format="dateLong" timeZone={timeZone} />
                </span>
                <span className="flex items-center gap-2">
                  <MoneyText value={i.amount} />
                  <StatusBadge status={invoiceStatus[i.status].s} label={invoiceStatus[i.status].l} size="sm" />
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  );
}
