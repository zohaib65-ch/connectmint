import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRoutes } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { CoordNav } from "@/features/bus/components/BusNav";
import { RoutesScreen } from "@/features/bus/components/coord/RoutesScreen";

export const metadata: Metadata = { title: "Routes and buses" };

/** BUS-12 Routes, stops, vehicles, supervision and the assignment preview. */
export default function RoutesPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <BusGate params={params} need="coordinator" title="Routes and buses">
      {async (ctx) => {
        const crumbs = [{ label: "Bus coordinator", href: `${ctx.busBase}/coordinator` }, { label: "Routes and buses" }];
        const termId = ctx.bus.term?.id;
        if (!termId) return busProblem(ctx, { status: 404, code: "no_term", title: "No term" }, "Routes and buses", { breadcrumbs: crumbs });
        const r = await getRoutes(ctx.campId, termId);
        if (!r.ok) return busProblem(ctx, r.problem, "Routes and buses", { breadcrumbs: crumbs, errorTitle: "We couldn't load routes" });
        return (
          <>
            <PageHeader title="Routes and buses" description="Stops and times, vehicles and seats, supervision, and which bus each rider takes." breadcrumbs={crumbs} />
            <CoordNav ctx={ctx} active="routes" />
            <div className="mt-6">
              <RoutesScreen ctx={{ campId: ctx.campId, timeZone: ctx.timeZone, termId, termManager: ctx.bus.termManager }} data={r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
