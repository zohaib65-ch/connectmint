import type { Metadata } from "next";
import { getReport } from "@/features/meetings/api";
import { LoadFailure, MeetingsGate } from "@/features/meetings/components/MeetingsGate";
import { Reports } from "@/features/meetings/components/Reports";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Committee reports" };

const DENIED = "Reports are for the chair, co-chair and camp admins.";

type Params = Promise<{ camp: string; committeeId: string }>;

/** COM-11 Committee reports. */
export default function ReportsPage({ params, searchParams }: { params: Params; searchParams: Promise<{ fiscalYear?: string }> }) {
  return (
    <MeetingsGate params={params} title="Committee reports" deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const res = await getReport(ctx.camp.campId, ctx.committeeId, sp.fiscalYear);
        if (!res.ok)
          return <LoadFailure problem={res.problem} denied={DENIED} errorTitle="We couldn't build this report. Try again, or pick another fiscal year." backHref={ctx.committeeHref} />;
        return (
          <Reports
            ctx={{
              campId: ctx.camp.campId,
              committeeId: ctx.committeeId,
              timeZone: ctx.camp.timeZone,
              base: ctx.base,
              committeeHref: ctx.committeeHref,
              features: ctx.camp.features,
              isAdmin: can(ctx.access, "billing.manage"),
            }}
            report={res.data}
          />
        );
      }}
    </MeetingsGate>
  );
}
