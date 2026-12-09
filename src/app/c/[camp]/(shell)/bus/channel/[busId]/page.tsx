import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getChannel } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { BusNav, BusSwitcher } from "@/features/bus/components/BusNav";
import { ChannelScreen } from "@/features/bus/components/run/ChannelScreen";

export const metadata: Metadata = { title: "Bus channel" };

/** BUS-08 Bus participant channel. */
export default function ChannelPage({ params }: { params: Promise<{ camp: string; busId: string }> }) {
  return (
    <BusGate params={params} need="programme" title="Bus channel">
      {async (ctx) => {
        const { busId } = await params;
        const r = await getChannel(ctx.campId, busId);
        if (!r.ok) return busProblem(ctx, r.problem, "Bus channel", { errorTitle: "We couldn't load the channel", denied: "This channel is for the bus's families and the people running it." });
        return (
          <>
            <PageHeader title={`${r.data.bus.name} channel`} description={`${r.data.bus.routeName}. Roster changes and announcements.`} />
            <BusNav ctx={ctx} active="channel" />
            <div className="mt-3">
              <BusSwitcher ctx={ctx} busId={busId} kind="channel" />
            </div>
            <div className="mt-6">
              <ChannelScreen ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone }} channel={r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
