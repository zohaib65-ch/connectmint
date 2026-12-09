import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getSchoolNotice } from "@/features/school/api";
import { SchoolNoticeView } from "@/features/school/components/SchoolNoticeView";

export const metadata: Metadata = { title: "School notice" };

const UNAVAILABLE = "This notice isn't available to you. It may have been withdrawn, or it was sent to a different group.";

/** SCH-02 School notice. */
export default function SchoolNoticePage({ params }: { params: Promise<{ camp: string; noticeId: string }> }) {
  return (
    <SectionGate params={params} section="school">
      {async (ctx) => {
        const { noticeId } = await params;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "School", href: `${base}/school` }, { label: "Notices", href: `${base}/school` }];
        const res = await getSchoolNotice(ctx.camp.campId, noticeId);
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="School notice"
              breadcrumbs={crumbs}
              feature="school"
              featureName="School hub"
              denied={UNAVAILABLE}
              notFound={UNAVAILABLE}
              errorTitle="We couldn't load this notice. Try again in a moment."
              backHref={`${base}/school`}
              backLabel="Back to School"
            />
          );
        return (
          <>
            <PageHeader title={res.data.title} breadcrumbs={crumbs} />
            <SchoolNoticeView ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone }} notice={res.data} />
          </>
        );
      }}
    </SectionGate>
  );
}
