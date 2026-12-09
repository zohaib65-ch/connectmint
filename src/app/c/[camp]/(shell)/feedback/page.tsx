import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { oneOf, pageParam, str, type SP } from "@/features/common/params";
import { PAGE_SIZE, getFeedback } from "@/features/feedback/api";
import { FeedbackHub } from "@/features/feedback/components/FeedbackHub";
import type { IdeaStatus } from "@/lib/api/domains/feedback/types";
import { can } from "@/lib/permissions/access";
import { sectionById } from "@/lib/permissions/sections";
import { ButtonLink } from "@/components/shared/ButtonLink";

export const metadata: Metadata = { title: sectionById("feedback").title };

const STATUSES = ["", "open", "under_review", "planned", "in_progress", "done", "declined", "merged"] as const;

/** FBK-01 Feedback. `?tab=ideas|polls|surveys`, ideas `?sort=top|new&q&status&category&mine&page`. */
export default function FeedbackPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="feedback">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const tab = oneOf(sp.tab, ["ideas", "polls", "surveys"] as const, "ideas");
        const sort = oneOf(sp.sort, ["top", "new"] as const, "top");
        const page = pageParam(sp.page);
        const f = { q: str(sp.q, 80), status: (oneOf(sp.status, STATUSES, "") || undefined) as IdeaStatus | undefined, category: str(sp.category, 60), mine: sp.mine === "1" };
        const res = await getFeedback(ctx.camp.campId, tab, { sort, page, ...f });
        if (!res.ok)
          return <ProblemView ctx={ctx} problem={res.problem} title="Feedback" breadcrumbs={[]} feature="feedback" featureName="Feedback" denied="Feedback is for residents." errorTitle="We couldn't load feedback. Try again." />;
        return (
          <>
            <PageHeader
              title="Feedback"
              description="Ideas, polls and surveys for your camp."
              actions={
                can(ctx.access, "feedback.manage") ? (
                  <ButtonLink href={`${base}/feedback/manage`} variant="outline">
                    Manage feedback
                  </ButtonLink>
                ) : undefined
              }
            />
            <FeedbackHub ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, viewerId: ctx.me.id }} tab={tab} {...res.data} query={{ sort, page, pageSize: PAGE_SIZE, filtered: Boolean(f.q || f.status || f.category || f.mine) }} />
          </>
        );
      }}
    </SectionGate>
  );
}
