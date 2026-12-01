import type { Metadata } from "next";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { api } from "@/lib/api";
import { load } from "@/features/setup/api";
import { BrandForm } from "@/features/setup/components/BrandForm";
import { SetupWizard } from "@/features/setup/components/SetupWizard";

export const metadata: Metadata = { title: "Setup: brand and profile" };

/** SET-02: logo, brand colour and community profile (wizard step 3). */
export default function SetupBrandPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SetupWizard params={params} step="brand" description="Add your logo and colour, and tell residents about the community.">
      {async ({ camp }, state) => {
        const data = await load(async (s) => {
          const [branding, profile] = await Promise.all([api.setupBranding(s, camp.campId), api.campProfile(s, camp.campId)]);
          return { branding, profile };
        });
        if (!data.ok)
          return <ErrorState description="We couldn't load your brand and profile. Try again." requestId={data.problem.requestId} />;
        return (
          <BrandForm
            campId={camp.campId}
            slug={camp.slug}
            branding={data.data.branding}
            profile={data.data.profile}
            setupVersion={state.version}
          />
        );
      }}
    </SetupWizard>
  );
}
