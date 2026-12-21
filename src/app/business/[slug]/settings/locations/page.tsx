import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsNav } from "@/features/businesses/components/BusinessBits";
import { BusinessGate } from "@/features/businesses/components/BusinessGate";
import { LocationsSettings } from "@/features/businesses/components/SettingsScreens";
import { STAFF_ANY } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Locations" };

/** Branches and sites. Staff, tasks, clients and bookings belong to one. */
export default function BusinessLocationsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Locations" anyOf={["locations.manage", ...STAFF_ANY]}>
      {({ business }) => (
        <div>
          <PageHeader title="Settings" description="Your locations and how busy each one is." />
          <SettingsNav business={business} active="locations" />
          <LocationsSettings business={business} />
        </div>
      )}
    </BusinessGate>
  );
}
