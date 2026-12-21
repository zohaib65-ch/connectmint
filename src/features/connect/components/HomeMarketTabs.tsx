import { NavTabs } from "@/components/shared/data/NavTabs";
import type { Household } from "@/lib/api/domains/households/types";
import { localDateInZone } from "@/lib/format/date";
import type { ConnectCtx } from "./MarketplaceScreens";

export function homeConnect(h: Pick<Household, "id" | "slug" | "timeZone">): ConnectCtx {
  return { side: { suite: "homeconnect", tenantId: h.id }, base: `/homeconnect/${h.slug}/services`, kinds: ["household"], today: localDateInZone(new Date(), h.timeZone) };
}

/** Household side of the Connect Marketplace: find services, follow requests, see integrations. */
export function HomeMarketTabs({ h, active, openCount }: { h: Pick<Household, "slug">; active: "providers" | "requests" | "grants"; openCount?: number }) {
  const b = `/homeconnect/${h.slug}`;
  return (
    <NavTabs
      label="Services"
      active={active}
      className="mb-2"
      tabs={[
        { id: "providers", label: "Find services", href: `${b}/services` },
        { id: "requests", label: "Requests", href: `${b}/services?tab=requests`, count: openCount || undefined },
        { id: "grants", label: "Integrations", href: `${b}/integrations` },
      ]}
    />
  );
}
