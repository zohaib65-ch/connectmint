import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRelease } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { CoordNav } from "@/features/bus/components/BusNav";
import { ReleaseScreen } from "@/features/bus/components/coord/ReleaseScreen";

export const metadata: Metadata = { title: "Shift release" };

/** BUS-13 Shift release settings. */
export default function ReleasePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <BusGate params={params} need="coordinator" title="Shift release">
      {async (ctx) => {
        const crumbs = [{ label: "Bus coordinator", href: `${ctx.busBase}/coordinator` }, { label: "Shift release" }];
        const termId = ctx.bus.term?.id;
        if (!termId) return busProblem(ctx, { status: 404, code: "no_term", title: "No term" }, "Shift release", { breadcrumbs: crumbs });
        const r = await getRelease(ctx.campId, termId);
        if (!r.ok) return busProblem(ctx, r.problem, "Shift release", { breadcrumbs: crumbs, errorTitle: "We couldn't load release settings" });
        return (
          <>
            <PageHeader title="Shift release" description="When and how shifts open for volunteers to claim." breadcrumbs={crumbs} />
            <CoordNav ctx={ctx} active="release" />
            <div className="mt-6">
              <ReleaseScreen key={r.data.version} ctx={{ campId: ctx.campId, timeZone: ctx.timeZone, termId, termManager: ctx.bus.termManager }} settings={r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
