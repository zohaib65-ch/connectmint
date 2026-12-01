import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WizardShell } from "@/components/layout/WizardShell";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { api, ApiError } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { getPlans } from "@/features/setup/api";
import { CreateCampForm } from "@/features/setup/components/CreateCampForm";
import { SETUP_STEPS } from "@/features/setup/steps";

export const metadata: Metadata = { title: "Set up your camp" };

const shell = (body: React.ReactNode) => (
  <WizardShell steps={SETUP_STEPS} current={1} title="Your camp" description="Name your camp, set its locale and start a free trial.">
    <OfflineBanner />
    {body}
  </WizardShell>
);

/** SET-01: a verified user with no camp creates one and picks a trial plan (wizard step 2). */
export default async function SetupOrganizationPage() {
  const session = await getSession();
  if (!session.token) redirect("/login?next=/setup/organization");
  let memberships;
  try {
    const me = await api.me(session);
    if (!me.verified) redirect("/verify?next=/setup/organization");
    memberships = await api.memberships(session);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login?next=/setup/organization");
    if (error instanceof ApiError) return shell(<ErrorState requestId={error.problem.requestId} />);
    throw error;
  }
  if (memberships.length > 0)
    return shell(
      <PermissionDenied reason="You already belong to a community. Creating another camp needs an Enterprise plan. Contact ConnectMint to add one." />,
    );
  const plans = await getPlans();
  if (!plans.ok) return shell(<ErrorState description="We couldn't load the plans. Try again." requestId={plans.problem.requestId} />);
  return shell(<CreateCampForm plans={plans.data} />);
}
