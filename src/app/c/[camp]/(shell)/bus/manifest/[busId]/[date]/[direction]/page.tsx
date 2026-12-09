import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getManifest } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { ManifestScreen } from "@/features/bus/components/run/ManifestScreen";
import { directionLong } from "@/features/bus/labels";

export const metadata: Metadata = { title: "Manifest" };

/** BUS-06 Daily manifest. The API allows only this run's volunteers, the bus's personnel and coordinators. */
export default function ManifestPage({ params }: { params: Promise<{ camp: string; busId: string; date: string; direction: string }> }) {
  return (
    <BusGate params={params} need="programme" title="Manifest">
      {async (ctx) => {
        const { busId, date, direction } = await params;
        const crumbs = [{ label: "Duty", href: `${ctx.busBase}/duty` }, { label: "Manifest" }];
        if (direction !== "am" && direction !== "pm") return busProblem(ctx, { status: 404, code: "not_found", title: "Not found" }, "Manifest", { breadcrumbs: crumbs });
        const r = await getManifest(ctx.campId, busId, date, direction);
        if (!r.ok) return busProblem(ctx, r.problem, "Manifest", { breadcrumbs: crumbs, errorTitle: "We couldn't load the manifest", denied: "Only the volunteers on this run, bus personnel and coordinators can open the manifest." });
        return (
          <>
            <PageHeader title={`${r.data.bus.name} manifest`} description={`${directionLong(direction)}, ${date}`} breadcrumbs={crumbs} />
            <div className="mt-6">
              <ManifestScreen ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone, meId: ctx.me.id, coordinator: ctx.bus.coordinator }} manifest={r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
