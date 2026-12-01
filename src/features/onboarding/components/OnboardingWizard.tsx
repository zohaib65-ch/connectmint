import { redirect } from "next/navigation";
import { TenantDenied } from "@/components/layout/TenantDenied";
import type { ReactNode } from "react";
import { WizardShell } from "@/components/layout/WizardShell";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { api, ApiError } from "@/lib/api";
import type { OnboardingState } from "@/lib/api/domains/setup/types";
import { getSession } from "@/lib/auth/session";
import { resolveCamp, type CampContext } from "@/lib/tenant/resolve";
import { ONBOARDING_STEPS } from "@/features/setup/steps";

export type OnboardingStep = "household" | "privacy" | "interests" | "checklist";
const index: Record<OnboardingStep, number> = { household: 0, privacy: 1, interests: 2, checklist: 3 };
const titles: Record<OnboardingStep, string> = {
  household: "Your household",
  privacy: "Privacy",
  interests: "Interests",
  checklist: "Welcome",
};

/** First incomplete required step, or null when onboarding is done (for the camp layout redirect, rule 19). */
export function firstIncompleteStep(state: OnboardingState): "household" | "privacy" | null {
  return (state.required.find((s) => state.steps[s] !== "complete") as "household" | "privacy" | null) ?? null;
}

/**
 * Server gate for ONB-01..04. Members without a household (CRW, STF, admins without one) are sent to Home;
 * the camp layout already rejects other tenants.
 */
export async function OnboardingWizard({
  params,
  step,
  description,
  children,
}: {
  params: Promise<{ camp: string }>;
  step: OnboardingStep;
  description?: string;
  children: (ctx: CampContext, state: OnboardingState) => ReactNode;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { ctx } = resolution;
  let state: OnboardingState;
  try {
    state = await api.onboardingState(await getSession(), ctx.camp.campId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) redirect(`/c/${slug}/home`);
    throw error;
  }
  return (
    <WizardShell steps={ONBOARDING_STEPS} current={index[step]} title={titles[step]} description={description}>
      <OfflineBanner />
      {children(ctx, state)}
    </WizardShell>
  );
}
