import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getApprovals } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { CoordNav } from "@/features/bus/components/BusNav";
import { ApprovalsScreen } from "@/features/bus/components/coord/ApprovalsScreen";
import type { ApprovalType } from "@/lib/api/domains/bus/types";

export const metadata: Metadata = { title: "Bus approvals" };

const TYPES: ApprovalType[] = ["join", "leave", "late_enrollment", "change", "swap", "release", "exception", "roster_adjustment"];
type Search = { status?: string; type?: string; page?: string; id?: string };

/** BUS-15 Approval queue. `?id=` opens a request; on phones the detail replaces the list. */
export default async function ApprovalsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const query = {
    status: sp.status === "decided" ? ("decided" as const) : ("pending" as const),
    type: TYPES.includes(sp.type as ApprovalType) ? (sp.type as ApprovalType) : undefined,
    page: Math.max(1, Number(sp.page) || 1),
  };
  const selected = sp.id || undefined;
  return (
    <BusGate params={params} need="coordinator" title="Approvals">
      {async (ctx) => {
        const crumbs = [{ label: "Bus coordinator", href: `${ctx.busBase}/coordinator` }, { label: "Approvals" }];
        const r = await getApprovals(ctx.campId, query, selected);
        if (!r.ok) return busProblem(ctx, r.problem, "Approvals", { breadcrumbs: crumbs, errorTitle: "We couldn't load the approval queue" });
        return (
          <>
            <PageHeader title="Approvals" description="Requests from families and volunteers that need a decision." breadcrumbs={crumbs} />
            <CoordNav ctx={ctx} active="approvals" pending={query.status === "pending" && !query.type ? r.data.list.total : undefined} />
            <div className="mt-6">
              <ApprovalsScreen ctx={{ campId: ctx.campId, timeZone: ctx.timeZone }} list={r.data.list} codes={r.data.codes} detail={r.data.detail} query={query} selected={selected} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
