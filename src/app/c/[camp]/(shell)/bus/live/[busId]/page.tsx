import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getLiveBoard } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { BusNav, BusSwitcher } from "@/features/bus/components/BusNav";
import { LiveBoard } from "@/features/bus/components/run/LiveBoard";

export const metadata: Metadata = { title: "Live status" };

/** BUS-07 Live status. Only this bus's families and the people running it. */
export default function LivePage({ params, searchParams }: { params: Promise<{ camp: string; busId: string }>; searchParams: Promise<{ date?: string; direction?: string }> }) {
  return (
    <BusGate params={params} need="programme" title="Live status">
      {async (ctx) => {
        const { busId } = await params;
        const sp = await searchParams;
        const r = await getLiveBoard(ctx.campId, busId, { date: sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined, direction: sp.direction === "am" || sp.direction === "pm" ? sp.direction : undefined });
        if (!r.ok) return busProblem(ctx, r.problem, "Live status", { errorTitle: "We couldn't load live status", denied: "Live updates for this bus go to its families and the people running it." });
        return (
          <>
            <PageHeader title={`${r.data.bus.name} live status`} description={`${r.data.bus.routeName}. Posted by the volunteers on board; no GPS tracking.`} />
            <BusNav ctx={ctx} active="live" />
            <div className="mt-3">
              <BusSwitcher ctx={ctx} busId={busId} kind="live" />
            </div>
            <div className="mt-6">
              <LiveBoard ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone }} board={r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
