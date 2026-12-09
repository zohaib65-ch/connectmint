import type { Metadata } from "next";
import { load } from "@/features/admin/api";
import { pageOf, pick, text, type Search } from "@/features/admin/params";
import { PlatformFrame, requireSession } from "@/features/platform/shell";
import { TenantsView, tenantStatus } from "@/features/platform/components/PlatformViews";
import { planLabel, type PlanKey } from "@/lib/entitlements/plans";
import type { TenantStatus } from "@/lib/api/domains/platform/types";

export const metadata: Metadata = { title: "Tenants" };

/** PLT-02: tenant list. */
export default async function TenantsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireSession("/platform/tenants");
  const sp = await searchParams;
  const query = { q: text(sp.q), status: pick(sp.status, Object.keys(tenantStatus) as TenantStatus[]), plan: pick(sp.plan, Object.keys(planLabel) as PlanKey[]) };
  const result = await load("platformTenants", { ...query, page: pageOf(sp.page) });
  return (
    <PlatformFrame active="tenants" title="Tenants" description="Every camp on CollabMint." result={result}>
      {(d) => <TenantsView data={d} query={query} />}
    </PlatformFrame>
  );
}
