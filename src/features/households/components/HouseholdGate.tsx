import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { PageHeader, type Crumb } from "@/components/layout/PageHeader";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Household, HouseholdFeature, HouseholdPermission } from "@/lib/api/domains/households/types";
import type { Problem } from "@/lib/api/problem";
import { HcRetryError } from "@/features/home-connect/components/HcClient";
import { getHousehold } from "../api";
import { can, featureLabel, featurePlanName, hasFeature, permissionLabel } from "../labels";

/** Same copy whether the household exists or not: a URL never reveals another household. */
export const NOT_YOURS = "This household isn't shared with you, or the link is wrong. Open one of your own households instead.";

export type HhCtx = { household: Household; base: string };

/**
 * Membership, then (optionally) a role permission and a plan feature. 404 → neutral denial, 401 → sign in.
 * Children receive the household; pages load their own data and pass any problem to `HouseholdProblem`.
 */
export async function HouseholdGate({
  params,
  title,
  permission,
  feature,
  children,
}: {
  params: Promise<{ household: string }>;
  title: string;
  permission?: HouseholdPermission;
  feature?: HouseholdFeature;
  children: (ctx: HhCtx) => ReactNode;
}) {
  const { household: id } = await params;
  const r = await getHousehold(id);
  if (!r.ok) {
    if (r.problem.status === 401) redirect(`/login?next=/homeconnect/${encodeURIComponent(id)}`);
    return <HouseholdProblem base="/homeconnect" problem={r.problem} title={title} />;
  }
  const h = r.data;
  const base = `/homeconnect/${h.slug}`;
  if (permission && !can(h, permission)) {
    return (
      <>
        <PageHeader title={title} />
        <PermissionDenied reason={`Your role in ${h.name} doesn't include “${permissionLabel[permission].title.toLowerCase()}”. Ask the household owner if you need it.`} backHref={base} backLabel="Go to overview" />
      </>
    );
  }
  if (feature && !hasFeature(h, feature)) {
    return (
      <>
        <PageHeader title={title} />
        <HouseholdPlanGate household={h} feature={feature} />
      </>
    );
  }
  return <>{children({ household: h, base })}</>;
}

export function HouseholdPlanGate({ household, feature }: { household: Household; feature: HouseholdFeature }) {
  const lite = household.subscription.plan === "lite";
  return (
    <PlanGate
      feature={feature}
      featureName={featureLabel[feature]}
      features={household.features}
      isAdmin={can(household, "billing.manage")}
      billingHref={lite ? `/homeconnect/${household.slug}/upgrade` : `/homeconnect/${household.slug}/billing`}
      scope="household"
      planName={featurePlanName[feature]}
    >
      {null}
    </PlanGate>
  );
}

/** A failed loader: 403 role denial with the server's reason, 404 neutral, 423 PlanGate, otherwise ErrorState. */
export function HouseholdProblem({ base, problem, title, breadcrumbs, household, header = true }: { base: string; problem: Problem; title: string; breadcrumbs?: Crumb[]; household?: Household; header?: boolean }) {
  const feature = (problem as { feature?: HouseholdFeature }).feature;
  return (
    <>
      {header ? <PageHeader title={title} breadcrumbs={breadcrumbs} /> : null}
      {problem.status === 403 ? (
        <PermissionDenied reason={problem.detail} backHref={base} backLabel="Go back" />
      ) : problem.status === 404 ? (
        <PermissionDenied reason={NOT_YOURS} backHref="/homeconnect" backLabel="Go to my households" />
      ) : problem.status === 423 && household && feature ? (
        <HouseholdPlanGate household={household} feature={feature} />
      ) : (
        <HcRetryError title="We couldn’t load this page" description="Check your connection and try again." requestId={problem.requestId} />
      )}
    </>
  );
}
