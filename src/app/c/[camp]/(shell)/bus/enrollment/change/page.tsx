import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getChangeForm } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { ChangeRequestForm } from "@/features/bus/components/enroll/ChangeRequestForm";
import type { ChangeRequestType } from "@/lib/api/domains/bus/types";

export const metadata: Metadata = { title: "Change bus enrollment" };

const TYPES: ChangeRequestType[] = ["rides", "stop", "add_child", "remove_child", "bus", "leave"];

/** BUS-03 Change request (also join: add a child, late enrollment; and leave). Guardians of participating households. */
export default function ChangePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ type?: string }> }) {
  return (
    <BusGate params={params} need="change" title="Change bus enrollment">
      {async (ctx) => {
        const sp = await searchParams;
        const r = await getChangeForm(ctx.campId);
        const crumbs = [{ label: "Bus duty", href: ctx.busBase }, { label: "Change enrollment" }];
        if (!r.ok) return busProblem(ctx, r.problem, "Change bus enrollment", { breadcrumbs: crumbs, errorTitle: "We couldn't load your enrollment" });
        return (
          <>
            <PageHeader title="Change bus enrollment" description="Your coordinator reviews each request." breadcrumbs={crumbs} />
            <div className="mt-6">
              <ChangeRequestForm ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone }} {...r.data} initialType={TYPES.includes(sp.type as ChangeRequestType) ? (sp.type as ChangeRequestType) : undefined} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
