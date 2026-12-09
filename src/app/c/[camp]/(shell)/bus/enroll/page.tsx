import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getEnrollment } from "@/features/bus/api";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { EnrollWizard } from "@/features/bus/components/enroll/EnrollWizard";

export const metadata: Metadata = { title: "Bus enrollment" };

/** BUS-02 Term enrollment. Guardians who haven't joined (undecided, declined or private transport) only. */
export default function EnrollPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <BusGate params={params} need="enroll" title="Bus enrollment">
      {async (ctx) => {
        const r = await getEnrollment(ctx.campId);
        if (!r.ok) return busProblem(ctx, r.problem, "Bus enrollment", { errorTitle: "We couldn't load enrollment" });
        return (
          <>
            <PageHeader title="Bus enrollment" description={`${r.data.options.term.name}. Enroll your children, or tell us you use private transport.`} breadcrumbs={[{ label: "Home", href: `${ctx.base}/home` }, { label: "Bus enrollment" }]} />
            <div className="mt-6">
              <EnrollWizard ctx={{ campId: ctx.campId, busBase: ctx.busBase, base: ctx.base, timeZone: ctx.timeZone }} {...r.data} />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
