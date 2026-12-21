// Small server-safe pieces shared by the BusinessConnect screens.

import type { ReactNode } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { Business, BusinessRole, BusinessSubscription } from "@/lib/api/domains/businesses/types";
import { subStatus } from "@/features/admin/billing-labels";
import { fmtDate } from "@/features/home-connect/labels";
import { can, featureLabel, planLabel, roleLabel } from "../labels";

export function RoleBadge({ role }: { role: BusinessRole }) {
  return (
    <Badge variant={role === "owner" ? "default" : role === "admin" || role === "manager" ? "secondary" : "outline"} className="whitespace-nowrap">
      {roleLabel[role]}
    </Badge>
  );
}

export function PlanStatusBadge({ subscription }: { subscription: BusinessSubscription }) {
  const s = subStatus[subscription.status];
  return <StatusBadge status={s.s} label={s.l} />;
}

/** Trial, failed payment or downgrade notice above every business page. Only the owner gets the action. */
export function BusinessBanner({ business: b }: { business: Business }) {
  const sub = b.subscription;
  const owner = can(b, "billing.manage");
  const href = `/business/${b.slug}/settings/billing`;
  const wrap = (node: ReactNode) => <div className="px-4 pt-4 md:px-6 lg:px-8">{node}</div>;
  if (sub.status === "past_due")
    return wrap(
      <Alert variant="destructive">
        <AlertTitle>Payment failed</AlertTitle>
        <AlertDescription>{owner ? "Update the payment method on Plan and billing to keep every module. Nothing is deleted." : "Ask the business owner to update the payment method."}</AlertDescription>
      </Alert>,
    );
  if (sub.status === "trialing" && sub.trialEndsOn && !sub.paymentMethod)
    return wrap(
      <Alert>
        <AlertTitle>
          {planLabel[sub.plan]} trial until {fmtDate(sub.trialEndsOn, "long")}
        </AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span>Add a payment method before the trial ends to keep every module. Nothing is deleted if you don’t.</span>
          {owner ? (
            <ButtonLink href={href} size="sm">
              Choose a plan
            </ButtonLink>
          ) : null}
        </AlertDescription>
      </Alert>,
    );
  if (sub.downgrade && owner)
    return wrap(
      <Alert>
        <AlertTitle>Moved from {planLabel[sub.downgrade.from]} on {fmtDate(sub.downgrade.on, "long")}</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {sub.downgrade.lockedFeatures.map((f) => featureLabel[f]).join(", ")} {sub.downgrade.lockedFeatures.length === 1 ? "is" : "are"} locked. The records are kept and can be exported until {fmtDate(sub.downgrade.retainedUntil, "long")}.
          </span>
          <ButtonLink href={href} size="sm" variant="outline">
            Plan and exports
          </ButtonLink>
        </AlertDescription>
      </Alert>,
    );
  return null;
}

export type SettingsTab = "general" | "locations" | "roles" | "billing";

/** Settings sections; each tab shows only when the viewer's role allows it. */
export function SettingsNav({ business: b, active }: { business: Business; active: SettingsTab }) {
  const base = `/business/${b.slug}/settings`;
  const tabs = [
    ...(can(b, "workspace.manage") ? [{ id: "general", label: "General and modules", href: base }] : []),
    { id: "locations", label: "Locations", href: `${base}/locations`, count: b.counts.locations },
    { id: "roles", label: "Roles and permissions", href: `${base}/roles` },
    ...(can(b, "billing.manage") ? [{ id: "billing", label: "Plan and billing", href: `${base}/billing` }] : []),
  ];
  return <NavTabs label="Settings" active={active} tabs={tabs} className="mb-6" />;
}

export function locationName(b: Pick<Business, "locations">, id: string) {
  return b.locations.find((l) => l.id === id)?.name ?? "Another location";
}
