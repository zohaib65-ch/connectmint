import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getTermPlanner } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { CoordNav } from "@/features/bus/components/BusNav";
import { TermPlanner } from "@/features/bus/components/coord/TermPlanner";

export const metadata: Metadata = { title: "Bus term planner" };

/** BUS-10 Term planner. */
export default function TermPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ termId?: string }> }) {
  return (
    <BusGate params={params} need="coordinator" title="Term planner">
      {async (ctx) => {
        const sp = await searchParams;
        const r = await getTermPlanner(ctx.campId, sp.termId);
        const crumbs = [{ label: "Bus coordinator", href: `${ctx.busBase}/coordinator` }, { label: "Term" }];
        if (!r.ok) return busProblem(ctx, r.problem, "Term planner", { breadcrumbs: crumbs, errorTitle: "We couldn't load the term" });
        return (
          <>
            <PageHeader title="Term planner" description="Enrollment window, cutoffs, demand and readiness to publish." breadcrumbs={crumbs} />
            <CoordNav ctx={ctx} active="term" />
            <div className="mt-6">
              <TermPlanner ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone, termManager: ctx.bus.termManager }} {...r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
