import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { Separator } from "@/components/ui/separator";
import { api, load } from "@/features/account/api";
import { AccountHub } from "@/features/account/components/AccountNav";
import { AccountState } from "@/features/account/components/AccountState";
import { InstallRow } from "@/features/account/components/InstallRow";
import { accountNavItems } from "@/features/account/components/nav-items";
import { ProfileForm } from "@/features/account/components/ProfileForm";
import { RoleBadges } from "@/features/account/components/RoleBadges";
import { SignOutButton } from "@/features/account/components/SignOutButton";

export const metadata: Metadata = { title: "My account" };

/** ACC-01 Profile, and on mobile the hub of every account page. */
export default function AccountPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="account">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const result = await load((s) => api.profile(s));
        return (
          <>
            <PageHeader title="My account" />
            <div className="mb-8 lg:hidden">
              <AccountHub items={accountNavItems(base, access)} extra={<InstallRow />} />
            </div>
            <AccountState result={result} base={base} errorTitle="We couldn't load your profile. Try again.">
              {(profile) => (
                <div className="max-w-[640px] space-y-8">
                  <ProfileForm campId={camp.campId} profile={profile} />
                  <Separator />
                  <RoleBadges access={access} campName={camp.name} />
                  <Separator />
                  <SignOutButton />
                </div>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
