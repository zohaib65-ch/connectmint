import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { getJob, getMembers, getResources } from "@/features/businesses/api";
import { BookingsNav, JobDetail } from "@/features/businesses/components/JobScreens";

export const metadata: Metadata = { title: "Job" };

/** One work order: status flow, dispatch, QR check-in, forms, invoice, audit history. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string, jobId: string }>; searchParams: Promise<{ code?: string }> }) {
  return (
    <BusinessGate params={params} title="Job" permission="bookings.view" module="bookings">
      {async ({ business, base }) => {
        const { jobId } = await params;
        const [sp, j] = await Promise.all([searchParams, getJob(business.id, jobId)]);
        if (!j.ok) return <BusinessProblem base={base} problem={j.problem} title="Job" business={business} />;
        const manage = can(business, "bookings.manage");
        const [members, resources] = await Promise.all([manage ? getMembers(business.id, null) : null, manage ? getResources(business.id, null) : null]);
        return (
          <div>
            <PageHeader title={`${j.data.number} · ${j.data.title}`} description={j.data.clientName} />
            <BookingsNav business={business} active="jobs" />
            <JobDetail business={business} job={j.data} members={members && members.ok ? members.data : []} resources={resources && resources.ok ? resources.data : []} scannedCode={sp.code} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
