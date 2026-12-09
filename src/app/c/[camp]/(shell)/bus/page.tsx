import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getParentHome } from "@/features/bus/api";
import { BusLiveRefresh } from "@/features/bus/components/BusClient";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { BusNav } from "@/features/bus/components/BusNav";
import { ParentHome } from "@/features/bus/components/parent/ParentHome";

export const metadata: Metadata = { title: "Bus duty" };

/** BUS-01 Parent dashboard. Coordinators, volunteers and personnel without a participating household land on their own screen. */
export default function BusPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ from?: string }> }) {
  return (
    <BusGate params={params} need="parent" title="Bus duty">
      {async (ctx) => {
        const sp = await searchParams;
        const r = await getParentHome(ctx.campId, sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : undefined);
        if (!r.ok) return busProblem(ctx, r.problem, "Bus duty", { errorTitle: "We couldn't load bus duty" });
        const topics = ctx.bus.busIds.flatMap((id) => [`bus:${id}:live`, `bus:${id}:channel`]);
        return (
          <>
            <PageHeader title="Bus duty" description={`${r.data.dashboard.term.name}. Rides, live status and your duty shifts.`} />
            <BusNav ctx={ctx} active="overview" />
            <BusLiveRefresh topics={topics} />
            <div className="mt-6">
              <ParentHome ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone }} {...r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
