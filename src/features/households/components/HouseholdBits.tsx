// Small server-safe pieces shared by the standalone HomeConnect screens.

import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { FamilyRole, Household, HouseholdSubscription } from "@/lib/api/domains/households/types";
import { subStatus } from "@/features/admin/billing-labels";
import { fmtDate } from "@/features/home-connect/labels";
import { can, planLabel, roleLabel } from "../labels";

export function RoleBadge({ role }: { role: FamilyRole }) {
  return (
    <Badge variant={role === "owner" ? "default" : role === "manager" ? "secondary" : "outline"} className="whitespace-nowrap">
      {roleLabel[role]}
    </Badge>
  );
}

export function PlanStatusBadge({ subscription }: { subscription: HouseholdSubscription }) {
  if (subscription.status === "none") return <StatusBadge status="active" label="Included with your camp" />;
  const s = subStatus[subscription.status];
  return <StatusBadge status={s.s} label={s.l} />;
}

/** Trial, failed payment or Lite notice above every household page. Only the owner gets the action. */
export function TrialBanner({ household: h }: { household: Household }) {
  const sub = h.subscription;
  const owner = can(h, "billing.manage");
  const base = `/homeconnect/${h.slug}`;
  if (sub.status === "trialing" && sub.trialEndsOn) {
    return (
      <div className="px-4 pt-4 md:px-6 lg:px-8">
        <Alert>
          <AlertTitle>{planLabel[sub.plan]} trial until {fmtDate(sub.trialEndsOn, "long")}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{sub.paymentMethod ? "Billing starts when the trial ends." : "Add a payment method before the trial ends to keep every feature. Nothing is deleted if you don't."}</span>
            {owner && !sub.paymentMethod ? (
              <ButtonLink href={`${base}/billing`} size="sm">
                Choose a plan
              </ButtonLink>
            ) : null}
          </AlertDescription>
        </Alert>
      </div>
    );
  }
  if (sub.status === "past_due") {
    return (
      <div className="px-4 pt-4 md:px-6 lg:px-8">
        <Alert variant="destructive">
          <AlertTitle>Payment failed</AlertTitle>
          <AlertDescription>{owner ? "Update the payment method on Plan and billing to keep every feature." : "Ask the household owner to update the payment method."}</AlertDescription>
        </Alert>
      </div>
    );
  }
  return null;
}
