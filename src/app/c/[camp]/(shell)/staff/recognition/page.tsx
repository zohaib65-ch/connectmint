import type { Metadata } from "next";
import { AwardIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { getStaffRecognition } from "@/features/home-connect/api";
import { hcProblem, StaffGate } from "@/features/home-connect/components/HcGate";
import { StaffNav } from "@/features/home-connect/components/HcNav";
import { RecognitionList } from "@/features/home-connect/components/HouseScreens";

export const metadata: Metadata = { title: "Recognition" };

/** STF-06 Recognition the staff member has received, from every household they work for. */
export default async function StaffRecognitionPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ household?: string }> }) {
  const { household } = await searchParams;
  return (
    <StaffGate params={params} household={household} title="Recognition">
      {async (ctx) => {
        const crumbs = [{ label: "My work", href: ctx.staffBase }, { label: "Recognition" }];
        const r = await getStaffRecognition(ctx.campId);
        if (!r.ok) return hcProblem(ctx, r.problem, "Recognition", { breadcrumbs: crumbs, errorTitle: "We couldn’t load your recognition" });
        return (
          <>
            <PageHeader title="Recognition" description="Thank-yous from the households you work for." breadcrumbs={crumbs} />
            <StaffNav ctx={ctx} active="recognition" />
            {r.data.length ? <RecognitionList items={r.data} showStaff={false} /> : <EmptyState icon={AwardIcon} title="No recognition yet" description="When a household thanks you, it shows here." />}
          </>
        );
      }}
    </StaffGate>
  );
}
