import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getSurvey } from "@/features/feedback/api";
import { SurveyView } from "@/features/feedback/components/SurveyView";

export const metadata: Metadata = { title: "Survey" };

const UNAVAILABLE = "This survey isn't available to you. It may be for a different group of residents.";

/** FBK-03 Survey (Questionnaire). */
export default function SurveyPage({ params }: { params: Promise<{ camp: string; surveyId: string }> }) {
  return (
    <SectionGate params={params} section="feedback">
      {async (ctx) => {
        const { surveyId } = await params;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [
          { label: "Feedback", href: `${base}/feedback` },
          { label: "Surveys", href: `${base}/feedback?tab=surveys` },
        ];
        const res = await getSurvey(ctx.camp.campId, surveyId);
        if (!res.ok)
          return (
            <ProblemView ctx={ctx} problem={res.problem} title="Survey" breadcrumbs={crumbs} feature="feedback" featureName="Feedback" denied={UNAVAILABLE} notFound={UNAVAILABLE} errorTitle="We couldn't load this survey. Try again." backHref={`${base}/feedback?tab=surveys`} backLabel="Back to feedback" />
          );
        return (
          <>
            <PageHeader title={res.data.title} breadcrumbs={crumbs} />
            <SurveyView ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, viewerId: ctx.me.id }} survey={res.data} />
          </>
        );
      }}
    </SectionGate>
  );
}
