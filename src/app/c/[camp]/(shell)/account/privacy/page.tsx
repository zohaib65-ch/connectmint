import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { api, load } from "@/features/account/api";
import { AccountHeader } from "@/features/account/components/AccountHeader";
import { AccountState } from "@/features/account/components/AccountState";
import { AccountPrivacyForm } from "@/features/account/components/ProfileForms";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Privacy" };

/** ACC-02 Privacy settings (residents and guardians). Children's data is fetched per request and never cached. */
export default function PrivacyPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const guardian = hasRole(access, "guardian");
        const result = await load(async (s) => {
          const [privacy, childrenVisibility] = await Promise.all([
            api.privacySettings(s, camp.campId),
            guardian ? api.childrenVisibility(s, camp.campId) : Promise.resolve(null),
          ]);
          return { privacy, childrenVisibility };
        });
        return (
          <>
            <AccountHeader base={base} title="Privacy" />
            <AccountState result={result} base={base} errorTitle="We couldn't load your privacy settings. Try again.">
              {(data) => (
                <div className="max-w-[640px] space-y-6">
                  <AccountPrivacyForm campId={camp.campId} {...data} />
                </div>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
