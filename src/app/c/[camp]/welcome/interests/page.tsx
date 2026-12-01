import type { Metadata } from "next";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { api } from "@/lib/api";
import { load } from "@/features/setup/api";
import { OnboardingInterests } from "@/features/onboarding/components/OnboardingSteps";
import { OnboardingWizard } from "@/features/onboarding/components/OnboardingWizard";

export const metadata: Metadata = { title: "Welcome: interests" };

/** ONB-03: interests for group and event suggestions (can be skipped). */
export default function WelcomeInterestsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <OnboardingWizard
      params={params}
      step="interests"
      description="Pick what you enjoy. We'll use it to suggest groups and events. Interests show on your profile only if you chose that in privacy."
    >
      {async ({ camp }) => {
        const data = await load(async (s) => {
          const [catalog, selected] = await Promise.all([api.interestCatalog(s, camp.campId), api.myInterests(s, camp.campId)]);
          return { catalog, selected };
        });
        if (!data.ok) return <ErrorState description="We couldn't load interests. Try again." requestId={data.problem.requestId} />;
        return <OnboardingInterests campId={camp.campId} slug={camp.slug} {...data.data} />;
      }}
    </OnboardingWizard>
  );
}
