import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ProblemView } from "@/features/common/ProblemView";
import { CampMarketTabs } from "@/features/connect/components/CampMarketTabs";
import { oneOf, pageParam, str, type SP } from "@/features/common/params";
import { LISTINGS_PAGE_SIZE, getMarketplace } from "@/features/marketplace/api";
import { Marketplace } from "@/features/marketplace/components/Marketplace";
import { listParam } from "@/features/marketplace/labels";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("marketplace").title };

/** MKT-01 Individual staff listings (part of the Connect Marketplace). `?tab=listings|requests`, `?q&service&language&weekday&timeOfDay` (comma lists), `?page`. */
export default function StaffMarketplacePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const tab = oneOf(sp.tab, ["listings", "requests"] as const, "listings");
        const page = pageParam(sp.page);
        const f = { q: str(sp.q, 80), service: listParam(str(sp.service, 400)), language: listParam(str(sp.language, 300)), weekday: listParam(str(sp.weekday, 20)), timeOfDay: listParam(str(sp.timeOfDay, 40)) };
        const res = await getMarketplace(ctx.camp.campId, tab, { ...f, page });
        const header = (
          <PageHeader
            title="Individual staff"
            description="Verified household staff offering their services in camp. Businesses are in the Connect Marketplace."
            breadcrumbs={[{ label: "Marketplace", href: `${base}/marketplace` }]}
            actions={<ButtonLink href={`${base}/marketplace/staff-directory`} variant="outline">Staff directory</ButtonLink>}
          />
        );
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Individual staff"
              breadcrumbs={[]}
              feature="marketplace"
              featureName="Staff marketplace"
              denied="The staff marketplace is for resident households."
              errorTitle="We couldn't load the marketplace. Try again."
            />
          );
        const filtered = Boolean(f.q || f.service.length || f.language.length || f.weekday.length || f.timeOfDay.length);
        return (
          <>
            {header}
            <CampMarketTabs ctx={ctx} active="staff" />
            <Marketplace ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, viewerId: ctx.me.id }} tab={tab} {...res.data} query={{ page, pageSize: LISTINGS_PAGE_SIZE, filtered }} />
          </>
        );
      }}
    </SectionGate>
  );
}
