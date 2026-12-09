import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getCoordinatorDashboard } from "@/features/bus/api";
import { BusLiveRefresh } from "@/features/bus/components/BusClient";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { BusNav, CoordNav } from "@/features/bus/components/BusNav";
import { CoordinatorDashboard } from "@/features/bus/components/coord/CoordinatorDashboard";

export const metadata: Metadata = { title: "Bus coordinator" };

/** BUS-09 Coordinator dashboard. */
export default function CoordinatorPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ termId?: string; grade?: string }> }) {
  return (
    <BusGate params={params} need="coordinator" title="Bus coordinator">
      {async (ctx) => {
        const sp = await searchParams;
        const r = await getCoordinatorDashboard(ctx.campId, { termId: sp.termId, grade: sp.grade });
        if (!r.ok) return busProblem(ctx, r.problem, "Bus coordinator", { errorTitle: "We couldn't load the programme" });
        return (
          <>
            <PageHeader title="Bus coordinator" description={r.data.term ? `${r.data.term.name}. Riders, capacity, staffing and today's runs.` : "Set up the bus programme."} />
            <BusNav ctx={ctx} active="coordinator" />
            <div className="mt-3">
              <CoordNav ctx={ctx} active="programme" pending={r.data.stats.pendingApprovals} />
            </div>
            <BusLiveRefresh topics={["bus:approvals", "bus:duty", ...ctx.bus.busIds.map((id) => `bus:${id}:live`)]} />
            <div className="mt-6">
              <CoordinatorDashboard ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone }} data={r.data} filters={{ termId: sp.termId, grade: sp.grade }} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
