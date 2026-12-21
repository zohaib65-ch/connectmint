import { LockKeyholeIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { featurePlan, planLabel, type FeatureKey } from "@/lib/entitlements/plans";
import { EmptyState } from "../states/EmptyState";

export type PlanGateProps = {
  /** A camp feature key, a household feature key (`hc.`) or a business feature key (`biz.`), the last two with `planName`. */
  feature: FeatureKey | `hc.${string}` | `biz.${string}`;
  featureName: string;
  /** Features the camp has (from the camp record). */
  features: readonly string[];
  isAdmin: boolean;
  billingHref: string;
  /** Whose plan this is: a camp's (default), a household's (standalone HomeConnect) or a business's (BusinessConnect). */
  scope?: "camp" | "household" | "business";
  /** The plan that includes the feature, when it isn't a camp feature. */
  planName?: string;
  children: ReactNode;
};

/** Locked features explain themselves; a downgrade never deletes the data behind them. */
export function PlanGate({ feature, featureName, features, isAdmin, billingHref, scope = "camp", planName, children }: PlanGateProps) {
  if (features.includes(feature)) return <>{children}</>;
  const plan = planName ?? (feature in featurePlan ? planLabel[featurePlan[feature as FeatureKey]] : "a higher");
  const whose = scope === "household" ? "Your household's" : scope === "business" ? "Your business's" : "Your camp's";
  const askWho = scope === "household" ? "the household owner" : scope === "business" ? "the business owner" : "your camp admin";
  return (
    <EmptyState
      icon={LockKeyholeIcon}
      title={`${featureName} is part of the ${plan} plan`}
      description={
        isAdmin
          ? `${whose} plan doesn't include ${featureName.toLowerCase()}. Anything saved earlier is kept and comes back when you upgrade.`
          : `${whose} plan doesn't include ${featureName.toLowerCase()}. Ask ${askWho} if you need it.`
      }
      action={isAdmin ? <ButtonLink href={billingHref}>Compare plans</ButtonLink> : undefined}
    />
  );
}
