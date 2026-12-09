import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { getRoster } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { CoordNav } from "@/features/bus/components/BusNav";
import { RosterScreen } from "@/features/bus/components/coord/RosterScreen";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Roster" };

type Search = { busId?: string; date?: string; staffing?: string; page?: string };

/** BUS-14 Roster: templates, blackouts, generate, versions, shifts and the Bus Duty Assistant (Premium). */
export default async function RosterPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const filters = {
    busId: sp.busId || undefined,
    date: /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date : undefined,
    staffing: sp.staffing === "under" ? ("under" as const) : undefined,
    page: Math.max(1, Number(sp.page) || 1),
  };
  return (
    <BusGate params={params} need="coordinator" title="Roster">
      {async (ctx) => {
        const crumbs = [{ label: "Bus coordinator", href: `${ctx.busBase}/coordinator` }, { label: "Roster" }];
        const term = ctx.bus.term;
        if (!term) return busProblem(ctx, { status: 404, code: "no_term", title: "No term" }, "Roster", { breadcrumbs: crumbs });
        const r = await getRoster(ctx.campId, term.id, filters, ctx.bus.aiAvailable);
        if (!r.ok) return busProblem(ctx, r.problem, "Roster", { breadcrumbs: crumbs, errorTitle: "We couldn't load the roster" });
        const gate = (
          <PlanGate feature="ai" featureName="Bus Duty Assistant" features={ctx.camp.features} isAdmin={can(ctx.access, "billing.manage")} billingHref={`${ctx.base}/admin`}>
            {null}
          </PlanGate>
        );
        return (
          <>
            <PageHeader title="Roster" description={`Shifts for ${term.name}. Every change makes a new roster version and posts it to the bus channel.`} breadcrumbs={crumbs} />
            <CoordNav ctx={ctx} active="roster" />
            <div className="mt-6">
              <RosterScreen ctx={{ campId: ctx.campId, timeZone: ctx.timeZone, termId: term.id, termStart: term.startDate, termEnd: term.endDate, aiHref: ctx.bus.aiAvailable ? `${ctx.base}/assistant/bus-duty` : undefined }} data={r.data} filters={filters} ai={{ available: ctx.bus.aiAvailable, gate }} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
