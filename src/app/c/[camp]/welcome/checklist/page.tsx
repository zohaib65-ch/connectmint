import type { Metadata } from "next";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { api } from "@/lib/api";
import { load } from "@/features/setup/api";
import { OnboardingWizard } from "@/features/onboarding/components/OnboardingWizard";
import { WelcomeChecklist } from "@/features/onboarding/components/WelcomeChecklist";
import { AskAssistantLink } from "@/features/ai";

export const metadata: Metadata = { title: "Welcome checklist" };

/** ONB-04: first things to do, with progress. Never blocking. */
export default function WelcomeChecklistPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <OnboardingWizard params={params} step="checklist" description="A few first things to do. Take them at your own pace.">
      {async ({ camp }) => {
        const data = await load((s) => api.welcomeChecklist(s, camp.campId));
        if (!data.ok) return <ErrorState description="We couldn't load your checklist. Try again." requestId={data.problem.requestId} />;
        return (
          <>
            <WelcomeChecklist campId={camp.campId} slug={camp.slug} checklist={data.data} timeZone={camp.timeZone} campName={camp.name} />
            {camp.features.includes("ai") ? (
              <div className="mt-6">
                <AskAssistantLink href={`/c/${camp.slug}/assistant/welcome`} label="Ask the Welcome Assistant" />
              </div>
            ) : null}
          </>
        );
      }}
    </OnboardingWizard>
  );
}
