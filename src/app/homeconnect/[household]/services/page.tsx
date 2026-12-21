import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getConnectMarketplace, getConnectRequests } from "@/features/connect/api";
import { HomeMarketTabs, homeConnect } from "@/features/connect/components/HomeMarketTabs";
import { MarketplaceBrowse, RequestsTable } from "@/features/connect/components/MarketplaceScreens";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import type { RequestStatus } from "@/lib/api/domains/connect/types";

export const metadata: Metadata = { title: "Services" };

const STATUSES = ["requested", "quoted", "booked", "in_progress", "invoiced", "paid"];
const s = (v: string | undefined, n: number) => (v ? v.slice(0, n) : undefined);

/**
 * Connect Marketplace in HomeConnect: cleaners, cooks, nannies, gardeners and maintenance providers listed for
 * households, and this household's requests (one-off or recurring contracts). `?tab=providers|requests`.
 */
export default function HouseholdServicesPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ tab?: string; q?: string; category?: string; area?: string; verified?: string; status?: string }> }) {
  return (
    <HouseholdGate params={params} title="Services">
      {async ({ household, base }) => {
        const sp = await searchParams;
        const hc = homeConnect(household);
        const reqs = await getConnectRequests(hc.side, "open");
        const header = <PageHeader title="Services" description="Book trusted providers. Each one sees only the address, scope and schedule you approve; never your family, staff records or payroll." />;
        const openCount = reqs.ok ? reqs.data.openCount : undefined;
        if (sp.tab === "requests") {
          const filter = sp.status === "all" || STATUSES.includes(sp.status ?? "") ? sp.status! : "open";
          const r = filter === "open" ? reqs : await getConnectRequests(hc.side, filter === "all" ? undefined : (filter as RequestStatus));
          if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Services" household={household} />;
          return (
            <div className="space-y-6">
              {header}
              <HomeMarketTabs h={household} active="requests" openCount={openCount} />
              <RequestsTable ctx={hc} items={r.data.items} provider={false} filter={filter} />
            </div>
          );
        }
        const query = { q: s(sp.q, 80), category: s(sp.category, 40), area: s(sp.area, 60), verified: sp.verified === "1" ? "1" : undefined };
        const r = await getConnectMarketplace(hc.side, { q: query.q, category: query.category, area: query.area, verified: Boolean(query.verified) });
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Services" household={household} />;
        return (
          <div className="space-y-6">
            {header}
            <HomeMarketTabs h={household} active="providers" openCount={openCount} />
            <MarketplaceBrowse ctx={hc} data={r.data} query={query} />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
