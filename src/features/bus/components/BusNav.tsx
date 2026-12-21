import { NavTabs, type NavTab } from "@/components/shared/data/NavTabs";
import type { BusCtx } from "./BusGate";

/** Module tabs for families and volunteers. Each tab appears only for people it applies to. */
export function BusNav({ ctx, active }: { ctx: BusCtx; active: "overview" | "duty" | "live" | "channel" | "coordinator" }) {
  const b = ctx.bus;
  const first = b.buses[0]?.id;
  const tabs: NavTab[] = [
    ...(b.busStatus === "participant" ? [{ id: "overview", label: "Overview", href: ctx.busBase }] : []),
    ...(b.dutyEligible || b.coordinator || b.busStatus === "participant" ? [{ id: "duty", label: "Duty", href: `${ctx.busBase}/duty` }] : []),
    ...(first ? [{ id: "live", label: "Live status", href: `${ctx.busBase}/live/${first}` }] : []),
    ...(first ? [{ id: "channel", label: "Bus channel", href: `${ctx.busBase}/channel/${first}` }] : []),
    ...(b.coordinator ? [{ id: "coordinator", label: "Coordinator", href: `${ctx.busBase}/coordinator` }] : []),
  ];
  if (tabs.length < 2) return null;
  return <NavTabs label="Bus duty" tabs={tabs} active={active} scroll />;
}

export type CoordTab = "programme" | "approvals" | "roster" | "term" | "rules" | "routes" | "release" | "notices" | "provider";

/** Coordinator sub-navigation (BUS-09…16). */
export function CoordNav({ ctx, active, pending }: { ctx: BusCtx; active: CoordTab; pending?: number }) {
  const c = `${ctx.busBase}/coordinator`;
  const tabs: NavTab[] = [
    { id: "programme", label: "Programme", href: c },
    { id: "approvals", label: "Approvals", href: `${c}/approvals`, count: pending || undefined },
    { id: "roster", label: "Roster", href: `${c}/roster` },
    { id: "term", label: "Term", href: `${c}/term` },
    { id: "rules", label: "Rules", href: `${c}/rules` },
    { id: "routes", label: "Routes and buses", href: `${c}/routes` },
    { id: "release", label: "Shift release", href: `${c}/release` },
    { id: "notices", label: "Notices", href: `${c}/notices` },
    { id: "provider", label: "Transport provider", href: `${ctx.busBase}/provider` },
  ];
  return <NavTabs label="Coordinator" tabs={tabs} active={active} scroll />;
}

/** Bus switcher for live status and channel: one tab per bus the caller follows. */
export function BusSwitcher({ ctx, busId, kind }: { ctx: BusCtx; busId: string; kind: "live" | "channel" }) {
  if (ctx.bus.buses.length < 2) return null;
  return <NavTabs label="Buses" tabs={ctx.bus.buses.map((b) => ({ id: b.id, label: b.name, href: `${ctx.busBase}/${kind}/${b.id}` }))} active={busId} scroll />;
}
