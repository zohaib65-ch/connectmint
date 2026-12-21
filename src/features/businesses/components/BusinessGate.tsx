import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { PowerOffIcon } from "lucide-react";
import { PageHeader, type Crumb } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Business, BusinessFeature, BusinessModule, BusinessPermission } from "@/lib/api/domains/businesses/types";
import type { Problem } from "@/lib/api/problem";
import { HcRetryError } from "@/features/home-connect/components/HcClient";
import { getBusiness, selectedLocation } from "../api";
import { can, featureLabel, featurePlan, hasFeature, moduleInfo, permissionLabel, planLabel, roleLabel } from "../labels";

/** Same copy whether the business exists or not: a URL never reveals another business. */
export const NOT_YOURS = "This business isn't shared with you, or the link is wrong. Open one of your own workspaces instead.";

export type BizCtx = { business: Business; base: string; location: string | null };

/**
 * Membership, then (optionally) a role permission, a plan feature and a switched-on module.
 * 404 → neutral denial, 401 → sign in, 403 → reason, plan → PlanGate, module off → how to switch it on.
 */
export async function BusinessGate({
  params,
  title,
  permission,
  anyOf,
  feature,
  module,
  children,
}: {
  params: Promise<{ slug: string }>;
  title: string;
  permission?: BusinessPermission;
  /** At least one of these. */
  anyOf?: BusinessPermission[];
  feature?: BusinessFeature;
  module?: BusinessModule;
  children: (ctx: BizCtx) => ReactNode;
}) {
  const { slug } = await params;
  const r = await getBusiness(slug);
  if (!r.ok) {
    if (r.problem.status === 401) redirect(`/login?next=/business/${encodeURIComponent(slug)}`);
    return <BusinessProblem base="/business" problem={r.problem} title={title} />;
  }
  const b = r.data;
  const base = `/business/${b.slug}`;
  const header = <PageHeader title={title} />;
  const missing = permission && !can(b, permission) ? permission : anyOf && !anyOf.some((p) => can(b, p)) ? anyOf[0] : undefined;
  if (missing) {
    return (
      <>
        {header}
        <PermissionDenied reason={`Your role in ${b.name} (${roleLabel[b.viewer.role]}) doesn't include “${permissionLabel[missing].toLowerCase()}”. Ask the owner or an admin if you need it.`} backHref={base} backLabel="Go to overview" />
      </>
    );
  }
  const f = feature ?? module;
  if (f && !hasFeature(b, f)) {
    return (
      <>
        {header}
        <BusinessPlanGate business={b} feature={f} />
      </>
    );
  }
  if (module && !b.modules.includes(module)) {
    return (
      <>
        {header}
        <ModuleOff business={b} module={module} />
      </>
    );
  }
  return <>{children({ business: b, base, location: await selectedLocation(b) })}</>;
}

export function BusinessPlanGate({ business, feature }: { business: Business; feature: BusinessFeature }) {
  return (
    <PlanGate
      feature={`biz.${feature}` as never}
      featureName={featureLabel[feature]}
      features={business.features.map((f) => `biz.${f}`)}
      isAdmin={can(business, "billing.manage")}
      billingHref={`/business/${business.slug}/settings/billing`}
      scope="business"
      planName={planLabel[featurePlan[feature]]}
    >
      {null}
    </PlanGate>
  );
}

/** The plan includes the module but the business switched it off (Settings → General and modules). */
export function ModuleOff({ business, module }: { business: Business; module: BusinessModule }) {
  const admin = can(business, "workspace.manage");
  return (
    <EmptyState
      icon={PowerOffIcon}
      title={`${moduleInfo[module].title} is switched off`}
      description={admin ? `${business.name} has ${moduleInfo[module].title.toLowerCase()} turned off to keep things simple. Switch it on in Settings; anything saved earlier comes back.` : `${business.name} has this module turned off. Ask the owner or an admin if you need it.`}
      action={admin ? <ButtonLink href={`/business/${business.slug}/settings`}>Open settings</ButtonLink> : undefined}
    />
  );
}

/** A failed loader: 403 with the server's reason, 404 neutral, 423 PlanGate or module off, otherwise ErrorState. */
export function BusinessProblem({ base, problem, title, breadcrumbs, business, header = true }: { base: string; problem: Problem; title: string; breadcrumbs?: Crumb[]; business?: Business; header?: boolean }) {
  const feature = (problem as { feature?: BusinessFeature }).feature;
  return (
    <>
      {header ? <PageHeader title={title} breadcrumbs={breadcrumbs} /> : null}
      {problem.status === 403 ? (
        <PermissionDenied reason={problem.detail} backHref={base} backLabel="Go back" />
      ) : problem.status === 404 ? (
        <PermissionDenied reason={NOT_YOURS} backHref="/business" backLabel="Go to my workspaces" />
      ) : problem.status === 423 && business && feature && problem.code === "module_off" ? (
        <ModuleOff business={business} module={feature as BusinessModule} />
      ) : problem.status === 423 && business && feature ? (
        <BusinessPlanGate business={business} feature={feature} />
      ) : (
        <HcRetryError title="We couldn’t load this page" description="Check your connection and try again." requestId={problem.requestId} />
      )}
    </>
  );
}
