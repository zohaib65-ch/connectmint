import type { Metadata } from "next";
import { SparklesIcon } from "lucide-react";
import { SectionGate } from "@/components/layout/SectionGate";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { api, load } from "@/features/account/api";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { AccountInterestsForm } from "@/features/account/components/ProfileForms";

export const metadata: Metadata = { title: "Interests" };

/** ACC-03 Interests (residents). */
export default function InterestsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const result = await load(async (s) => {
          const [catalog, selected] = await Promise.all([api.interestCatalog(s, camp.campId), api.myInterests(s, camp.campId)]);
          return { catalog, selected };
        });
        return (
          <>
            <AccountHeader base={base} title="Interests" description="We use these to suggest groups and events." />
            <AccountState result={result} base={base} errorTitle="We couldn't load interests. Try again.">
              {({ catalog, selected }) => (
                <div className="max-w-[640px]">
                  {catalog.length === 0 ? (
                    <EmptyState
                      icon={SparklesIcon}
                      title="No interests yet"
                      description="Interests your camp offers show here. Your camp hasn't added any yet."
                    />
                  ) : (
                    <AccountInterestsForm campId={camp.campId} catalog={catalog} selected={selected} />
                  )}
                </div>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
