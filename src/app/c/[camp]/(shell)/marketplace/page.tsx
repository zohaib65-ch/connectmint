import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { oneOf, str, type SP } from "@/features/common/params";
import { getConnectMarketplace, getConnectRequests } from "@/features/connect/api";
import { CampMarketTabs, campConnect } from "@/features/connect/components/CampMarketTabs";
import { MarketplaceBrowse, RequestsTable } from "@/features/connect/components/MarketplaceScreens";
import type { RequestStatus } from "@/lib/api/domains/connect/types";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("marketplace").title };

/**
 * Connect Marketplace in CampConnect: approved businesses for this camp (search, category, area, verified) and the
 * viewer's requests. `?tab=providers|requests`, `?q&category&area&verified`, `?status`.
 */
export default function MarketplacePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const sp = await searchParams;
        const tab = oneOf(sp.tab, ["providers", "requests"] as const, "providers");
        const cc = campConnect(ctx);
        const reqs = await getConnectRequests(cc.side, "open");
        const header = <PageHeader title="Marketplace" description="Caterers, cleaners, transport, tutors and more, approved for your camp. You choose what's shared with each one." />;
        const problem = (p: Parameters<typeof ProblemView>[0]["problem"]) => (
          <ProblemView ctx={ctx} problem={p} title="Marketplace" breadcrumbs={[]} feature="marketplace" featureName="Marketplace" denied="The marketplace is for residents and camp admins." errorTitle="We couldn't load the marketplace. Try again." />
        );
        const openCount = reqs.ok ? reqs.data.openCount : undefined;
        if (tab === "requests") {
          const status = str(sp.status, 20);
          const filter = status === "all" || ["requested", "quoted", "booked", "in_progress", "invoiced", "paid"].includes(status ?? "") ? status! : "open";
          const r = filter === "open" ? reqs : await getConnectRequests(cc.side, filter === "all" ? undefined : (filter as RequestStatus));
          if (!r.ok) return problem(r.problem);
          return (
            <div className="space-y-6">
              {header}
              <CampMarketTabs ctx={ctx} active="requests" openCount={openCount} />
              <RequestsTable ctx={cc} items={r.data.items} provider={false} filter={filter} />
            </div>
          );
        }
        const query = { q: str(sp.q, 80), category: str(sp.category, 40), area: str(sp.area, 60), verified: sp.verified === "1" ? "1" : undefined };
        const r = await getConnectMarketplace(cc.side, { q: query.q, category: query.category, area: query.area, verified: Boolean(query.verified) });
        if (!r.ok) return problem(r.problem);
        return (
          <div className="space-y-6">
            {header}
            <CampMarketTabs ctx={ctx} active="providers" openCount={openCount} />
            <MarketplaceBrowse ctx={cc} data={r.data} query={query} />
          </div>
        );
      }}
    </SectionGate>
  );
}
