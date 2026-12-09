import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { AccountProfileHeader } from "@/features/account/components/ProfileHeaderCard";
import { api, load } from "@/features/account/api";
import { AccountHub } from "@/features/account/components/AccountNav";
import { AccountState } from "@/features/account/components/AccountState";
import { InstallRow } from "@/features/account/components/InstallRow";
import { accountNavItems } from "@/features/account/components/nav-items";
import { ProfileForm } from "@/features/account/components/ProfileForm";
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
            <div className="lg:hidden">
              <AccountProfileHeader slug={camp.slug} />
            </div>
            <div className="mb-8 lg:hidden">
              <AccountHub items={accountNavItems(base, access)} extra={<InstallRow />} />
            </div>
            <AccountState result={result} base={base} errorTitle="We couldn't load your profile. Try again.">
              {(profile) => (
                <div className="space-y-6">
                  <ProfileForm campId={camp.campId} profile={profile} />
                  <section
                    aria-labelledby="signout-title"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-card border bg-card p-4 shadow-card sm:p-6"
                  >
                    <div>
                      <h2 id="signout-title" className="text-base font-semibold text-primary">
                        Sign out
                      </h2>
                      <p className="text-sm text-muted-foreground">Sign out of CollabMint on this device.</p>
                    </div>
                    <SignOutButton />
                  </section>
                </div>
              )}
            </AccountState>
          </>
        );
      }}
    </SectionGate>
  );
}
