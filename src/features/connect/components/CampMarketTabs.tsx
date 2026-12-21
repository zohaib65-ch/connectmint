import { NavTabs } from "@/components/shared/data/NavTabs";
import type { CampContext } from "@/lib/tenant/resolve";
import type { RequestKind } from "@/lib/api/domains/connect/types";
import { localDateInZone } from "@/lib/format/date";
import type { ConnectCtx } from "./MarketplaceScreens";

export type CampMarketTab = "providers" | "requests" | "staff" | "grants" | "moderation";

const role = (ctx: CampContext, ...roles: string[]) => ctx.access.roles.some((r) => roles.includes(r.role));

/** What this camp member can send: coordinators and admins request event vendors; residents request for themselves. */
export function campConnect(ctx: CampContext): ConnectCtx {
  const kinds: RequestKind[] = [...(role(ctx, "coordinator", "camp_admin") ? (["event_vendor"] as const) : []), ...(role(ctx, "resident") ? (["resident"] as const) : [])];
  return { side: { suite: "campconnect", tenantId: ctx.camp.campId }, base: `/c/${ctx.camp.slug}/marketplace`, kinds, today: localDateInZone(new Date(), ctx.camp.timeZone) };
}
export const isCampAdmin = (ctx: CampContext) => role(ctx, "camp_admin");

/** One marketplace: businesses (Connect), individual staff (MKT-01), requests, integrations, moderation for admins. */
export function CampMarketTabs({ ctx, active, openCount }: { ctx: CampContext; active: CampMarketTab; openCount?: number }) {
  const b = `/c/${ctx.camp.slug}/marketplace`;
  return (
    <NavTabs
      label="Marketplace"
      active={active}
      scroll
      className="mb-2"
      tabs={[
        { id: "providers", label: "Businesses", href: b },
        { id: "requests", label: "My requests", href: `${b}?tab=requests`, count: openCount || undefined },
        { id: "staff", label: "Individual staff", href: `${b}/staff` },
        { id: "grants", label: "Integrations", href: `${b}/grants` },
        ...(isCampAdmin(ctx) ? [{ id: "moderation", label: "Moderation", href: `${b}/moderation` }] : []),
      ]}
    />
  );
}
