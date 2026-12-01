import type { Metadata } from "next";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { load } from "@/features/setup/api";
import { SetupWizard } from "@/features/setup/components/SetupWizard";
import { StructureTabs } from "@/features/setup/components/StructureTabs";

export const metadata: Metadata = { title: "Setup: camp structure" };

/** SET-03: facilities, planned committees, policies, school and finance (wizard step 4). */
export default function SetupStructurePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SetupWizard params={params} step="structure" errorText="We couldn't load your camp structure. Try again.">
      {async ({ camp }, state) => {
        const [school, finance] = await Promise.all([
          camp.features.includes("school") ? load((s) => api.setupSchool(s, camp.campId)) : null,
          camp.features.includes("finance") ? load((s) => api.setupFinanceSettings(s, camp.campId)) : null,
        ]);
        return (
          <Suspense>
            <StructureTabs
              campId={camp.campId}
              slug={camp.slug}
              state={state}
              features={camp.features}
              school={school?.ok ? school.data : null}
              finance={finance?.ok ? finance.data : null}
            />
          </Suspense>
        );
      }}
    </SetupWizard>
  );
}
