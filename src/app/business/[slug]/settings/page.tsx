import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getListing } from "@/features/businesses/api";
import { SettingsNav } from "@/features/businesses/components/BusinessBits";
import { BusinessGate } from "@/features/businesses/components/BusinessGate";
import { ListingCard } from "@/features/businesses/components/DirectoryScreens";
import { GeneralSettings } from "@/features/businesses/components/SettingsScreens";

export const metadata: Metadata = { title: "Settings" };

/** Business details, modules on/off and the public directory listing. Owner and admins. */
export default function BusinessSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Settings" permission="workspace.manage">
      {async ({ business }) => {
        const listing = await getListing(business.id);
        return (
          <div>
            <PageHeader title="Settings" description="Your business's details, which modules it uses and how it shows in the directory." />
            <SettingsNav business={business} active="general" />
            <div className="space-y-6">
              <GeneralSettings business={business} />
              {listing.ok ? <ListingCard business={business} listing={listing.data} /> : null}
            </div>
          </div>
        );
      }}
    </BusinessGate>
  );
}
