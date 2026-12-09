import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getShift } from "@/features/bus/api";
import { BusLiveRefresh } from "@/features/bus/components/BusClient";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { ShiftDetailView } from "@/features/bus/components/duty/ShiftDetailView";
import { directionLabel } from "@/features/bus/labels";

export const metadata: Metadata = { title: "Shift" };

/** BUS-05 Shift detail. */
export default function ShiftPage({ params }: { params: Promise<{ camp: string; shiftId: string }> }) {
  return (
    <BusGate params={params} need="programme" title="Shift">
      {async (ctx) => {
        const { shiftId } = await params;
        const r = await getShift(ctx.campId, shiftId);
        const crumbs = [{ label: "Duty", href: `${ctx.busBase}/duty` }, { label: "Shift" }];
        if (!r.ok) return busProblem(ctx, r.problem, "Shift", { breadcrumbs: crumbs, errorTitle: "We couldn't load this shift" });
        const s = r.data;
        return (
          <>
            <PageHeader title={`${s.busName} ${directionLabel(s.direction)}`} description={`${s.templateName}, ${s.date} ${s.start}–${s.end}`} breadcrumbs={crumbs} />
            <BusLiveRefresh topics={["bus:duty", `bus:${s.busId}:manifest`]} />
            <div className="mt-6">
              <ShiftDetailView ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone }} shift={s} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
