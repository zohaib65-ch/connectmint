import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { getConnectProfile, getConnectRequests } from "@/features/connect/api";
import { MarketProfileCard } from "@/features/connect/components/GrantScreens";
import { RequestsTable } from "@/features/connect/components/MarketplaceScreens";
import type { RequestStatus } from "@/lib/api/domains/connect/types";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Marketplace" };

const STATUSES = ["requested", "quoted", "booked", "in_progress", "completed", "verified", "invoiced", "paid", "declined", "cancelled"];

/**
 * Connect Marketplace, provider side: requests from camps and households (only what each grant allows), and the
 * marketplace profile registered once on top of the directory listing (categories, visibility, photos, verification).
 * `?tab=requests|profile`, `?status=all|<status>` (default: open).
 */
export default function BusinessMarketplacePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; status?: string }> }) {
  return (
    <BusinessGate params={params} title="Marketplace" permission="bookings.view">
      {async ({ business, base }) => {
        const sp = await searchParams;
        const tab = sp.tab === "profile" ? "profile" : "requests";
        const filter = sp.status === "all" || STATUSES.includes(sp.status ?? "") ? sp.status! : "open";
        const side = { suite: "businessconnect" as const, tenantId: business.id };
        const tabs = (
          <NavTabs
            label="Marketplace"
            active={tab}
            className="mb-2"
            tabs={[
              { id: "requests", label: "Requests", href: `${base}/marketplace` },
              { id: "profile", label: "Profile and visibility", href: `${base}/marketplace?tab=profile` },
            ]}
          />
        );
        const header = <PageHeader title="Connect Marketplace" description="One listing for CampConnect and HomeConnect. Requests arrive here with only what the customer agreed to share." />;
        if (tab === "profile") {
          const r = await getConnectProfile(business.id);
          if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Marketplace" business={business} />;
          return (
            <div className="space-y-6">
              {header}
              {tabs}
              <MarketProfileCard profile={r.data} canEdit={can(business, "workspace.manage")} settingsHref={`${base}/settings`} />
            </div>
          );
        }
        const r = await getConnectRequests(side, filter === "all" ? undefined : (filter as RequestStatus | "open"));
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Marketplace" business={business} />;
        return (
          <div className="space-y-6">
            {header}
            {tabs}
            <RequestsTable ctx={{ side, base: `${base}/marketplace`, kinds: [], today: localDateInZone(new Date(), business.timeZone) }} items={r.data.items} provider filter={filter} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
