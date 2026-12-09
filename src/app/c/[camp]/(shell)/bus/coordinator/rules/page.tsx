import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRules } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { CoordNav } from "@/features/bus/components/BusNav";
import { RulesScreen } from "@/features/bus/components/coord/RulesScreen";

export const metadata: Metadata = { title: "Bus duty rules" };

/** BUS-11 Rules, exemptions, reason codes and audit. */
export default function RulesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ status?: string; type?: string; page?: string }> }) {
  return (
    <BusGate params={params} need="coordinator" title="Rules">
      {async (ctx) => {
        const sp = await searchParams;
        const crumbs = [{ label: "Bus coordinator", href: `${ctx.busBase}/coordinator` }, { label: "Rules" }];
        const termId = ctx.bus.term?.id;
        if (!termId) return busProblem(ctx, { status: 404, code: "no_term", title: "No term" }, "Rules", { breadcrumbs: crumbs });
        const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
        const r = await getRules(ctx.campId, termId, { status: sp.status, type: sp.type, page });
        if (!r.ok) return busProblem(ctx, r.problem, "Rules", { breadcrumbs: crumbs, errorTitle: "We couldn't load the rules" });
        return (
          <>
            <PageHeader title="Rules" description={`${ctx.bus.term?.name}. Quotas, credits, staffing, exemptions and reason codes.`} breadcrumbs={crumbs} />
            <CoordNav ctx={ctx} active="rules" />
            <div className="mt-6">
              <RulesScreen ctx={{ campId: ctx.campId, timeZone: ctx.timeZone, termId, termManager: ctx.bus.termManager }} data={r.data} filters={{ status: sp.status, type: sp.type, page }} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
