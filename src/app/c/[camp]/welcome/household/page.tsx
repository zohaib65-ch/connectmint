import type { Metadata } from "next";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { api, ApiError } from "@/lib/api";
import { load } from "@/features/setup/api";
import { HouseholdConfirmCard } from "@/features/onboarding/components/HouseholdConfirmCard";
import { OnboardingWizard } from "@/features/onboarding/components/OnboardingWizard";

export const metadata: Metadata = { title: "Welcome: your household" };

/** ONB-01: confirm the household on record or ask for a correction. */
export default function WelcomeHouseholdPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <OnboardingWizard params={params} step="household">
      {async ({ camp, me }) => {
        const data = await load(async (s) => {
          const household = await api.onboardingHousehold(s, camp.campId).catch((e: unknown) => {
            if (e instanceof ApiError && e.status === 404) return null;
            throw e;
          });
          const [corrections, children] = await Promise.all([
            api.onboardingCorrections(s, camp.campId),
            household?.hasChildren ? api.childrenVisibility(s, camp.campId) : null,
          ]);
          const profile = await api.campProfile(s, camp.campId).catch(() => null);
          return { household, corrections, children: children?.children ?? null, welcome: profile?.welcomeMessage };
        });
        if (!data.ok) return <ErrorState description="We couldn't load your household. Try again." requestId={data.problem.requestId} />;
        return (
          <>
            <div className="space-y-1">
              <p className="text-lg font-medium">
                Welcome to {camp.name}, {me.name.split(" ")[0]}
              </p>
              {data.data.welcome ? <p className="text-muted-foreground">{data.data.welcome}</p> : null}
            </div>
            <HouseholdConfirmCard
              campId={camp.campId}
              slug={camp.slug}
              household={data.data.household}
              childrenList={data.data.children}
              corrections={data.data.corrections}
            />
          </>
        );
      }}
    </OnboardingWizard>
  );
}
