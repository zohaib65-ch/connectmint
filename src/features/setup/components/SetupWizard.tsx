import { TenantDenied } from "@/components/layout/TenantDenied";
import type { ReactNode } from "react";
import { WizardShell } from "@/components/layout/WizardShell";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { ErrorState } from "@/components/shared/states/ErrorState";
import type { SetupState } from "@/lib/api/domains/setup/types";
import { hasRole } from "@/lib/permissions/access";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";
import { getSetupState } from "../api";
import { SETUP_STEPS, setupStepIndex, type CampSetupStep } from "../steps";

const titles: Record<CampSetupStep, string> = {
  brand: "Brand and profile",
  structure: "Camp structure",
  invite: "Invite residents",
  publish: "Publish",
};

/**
 * Server gate for SET-02..05: resolves the camp, checks the admin role, loads GET …/setup and renders WizardShell.
 * Steps 3 to 6 can be revisited in any order from the step links under the stepper.
 */
export async function SetupWizard({
  params,
  step,
  description,
  deniedText = "Only camp admins can set up this community.",
  errorText = "We couldn't load your camp setup. Try again.",
  children,
}: {
  params: Promise<{ camp: string }>;
  step: CampSetupStep;
  description?: string;
  deniedText?: string;
  errorText?: string;
  children: (ctx: CampContext, state: SetupState) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { ctx } = resolution;
  const shell = (body: ReactNode) => (
    <WizardShell steps={SETUP_STEPS} current={setupStepIndex[step]} title={titles[step]} description={description}>
      <OfflineBanner />
      {body}
    </WizardShell>
  );
  if (!hasRole(ctx.access, "camp_admin"))
    return shell(<PermissionDenied reason={deniedText} backHref={`/c/${slug}/home`} backLabel="Go to Home" />);
  const result = await getSetupState(ctx.camp.campId);
  if (!result.ok && result.problem.status >= 500) return shell(<ErrorState description={errorText} requestId={result.problem.requestId} />);
  return shell(
    <PageState result={result}>
      {(state) => (
        <>
          {children(ctx, state)}
        </>
      )}
    </PageState>,
  );
}
