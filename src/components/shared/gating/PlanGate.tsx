import { LockKeyholeIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { featurePlan, planLabel, type FeatureKey } from "@/lib/entitlements/plans";
import { EmptyState } from "../states/EmptyState";

export type PlanGateProps = {
  feature: FeatureKey;
  featureName: string;
  /** Features the camp has (from the camp record). */
  features: readonly string[];
  isAdmin: boolean;
  billingHref: string;
  children: ReactNode;
};

/** Locked features explain themselves; a downgrade never deletes the data behind them. */
export function PlanGate({ feature, featureName, features, isAdmin, billingHref, children }: PlanGateProps) {
  if (features.includes(feature)) return <>{children}</>;
  const plan = planLabel[featurePlan[feature]];
  return (
    <EmptyState
      icon={LockKeyholeIcon}
      title={`${featureName} is part of the ${plan} plan`}
      description={
        isAdmin
          ? `Your camp's plan doesn't include ${featureName.toLowerCase()}. Anything saved earlier is kept and comes back when you upgrade.`
          : `Your camp's plan doesn't include ${featureName.toLowerCase()}. Ask your camp admin if you need it.`
      }
      action={isAdmin ? <ButtonLink href={billingHref}>Compare plans</ButtonLink> : undefined}
    />
  );
}
