import type { Metadata } from "next";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { api } from "@/lib/api";
import { hasRole } from "@/lib/permissions/access";
import { load } from "@/features/setup/api";
import { OnboardingPrivacy } from "@/features/onboarding/components/OnboardingSteps";
import { OnboardingWizard } from "@/features/onboarding/components/OnboardingWizard";

export const metadata: Metadata = { title: "Welcome: privacy" };

/** ONB-02: privacy settings, starting from the most private defaults. */
export default function WelcomePrivacyPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <OnboardingWizard
      params={params}
      step="privacy"
      description="You decide what neighbours see. Everything starts private, and you can change it any time in My Account."
    >
      {async ({ camp, access }) => {
        const guardian = hasRole(access, "guardian");
        const data = await load(async (s) => {
          const [settings, children] = await Promise.all([
            api.privacySettings(s, camp.campId),
            guardian ? api.childrenVisibility(s, camp.campId) : null,
          ]);
          return { settings, children };
        });
        if (!data.ok)
          return <ErrorState description="We couldn't load your privacy settings. Try again." requestId={data.problem.requestId} />;
        return <OnboardingPrivacy campId={camp.campId} slug={camp.slug} settings={data.data.settings} childrenData={data.data.children} />;
      }}
    </OnboardingWizard>
  );
}
