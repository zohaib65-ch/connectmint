import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getNotices } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { CoordNav } from "@/features/bus/components/BusNav";
import { NoticesScreen } from "@/features/bus/components/coord/NoticesScreen";

export const metadata: Metadata = { title: "Bus notices" };

/** BUS-16 Targeted notices with a live recipient count, sent history and live-status templates. */
export default async function NoticesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  return (
    <BusGate params={params} need="coordinator" title="Notices">
      {async (ctx) => {
        const crumbs = [{ label: "Bus coordinator", href: `${ctx.busBase}/coordinator` }, { label: "Notices" }];
        const r = await getNotices(ctx.campId, page);
        if (!r.ok) return busProblem(ctx, r.problem, "Notices", { breadcrumbs: crumbs, errorTitle: "We couldn't load notices" });
        return (
          <>
            <PageHeader title="Notices" description="Send a notice to exactly the families and volunteers it concerns." breadcrumbs={crumbs} />
            <CoordNav ctx={ctx} active="notices" />
            <div className="mt-6">
              <NoticesScreen ctx={{ campId: ctx.campId, timeZone: ctx.timeZone }} data={r.data} page={page} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
