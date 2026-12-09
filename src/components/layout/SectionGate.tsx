import type { ReactNode } from "react";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { sectionById, type SectionId } from "@/lib/permissions/sections";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";
import { PageHeader } from "./PageHeader";
import { TenantDenied } from "./TenantDenied";

/**
 * Guards one section route: non-members get the neutral tenant denial; then it checks the role (hide vs deny)
 * and the plan (PlanGate). A guessed URL to a section the role can't open gets PermissionDenied with the reason.
 */
export async function SectionGate({
  params,
  section: id,
  children,
}: {
  params: Promise<{ camp: string }>;
  section: SectionId;
  children: (ctx: CampContext) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { ctx } = resolution;
  const section = sectionById(id);
  const base = `/c/${ctx.camp.slug}`;
  const header = <PageHeader title={section.title} description={section.description} />;

  if (!section.allowed(ctx.access)) {
    return (
      <>
        {header}
        <PermissionDenied
          reason={
            section.deniedReason ??
            `${section.title} isn't part of your role in ${ctx.camp.name}. If you think you should have access, ask your camp admin.`
          }
          backHref={`${base}/home`}
          backLabel="Go to Home"
        />
      </>
    );
  }
  if (section.feature && !ctx.camp.features.includes(section.feature)) {
    return (
      <>
        {header}
        <PlanGate
          feature={section.feature}
          featureName={section.title}
          features={ctx.camp.features}
          isAdmin={ctx.access.permissions.some((p) => p.key === "billing.manage")}
          billingHref={`${base}/admin`}
        >
          {null}
        </PlanGate>
      </>
    );
  }
  return <>{children(ctx)}</>;
}
