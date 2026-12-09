import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { ProblemView } from "@/features/common/ProblemView";
import { dateParam, oneOf, pageParam, str, type SP } from "@/features/common/params";
import { FeedbackManage } from "@/features/feedback/components/FeedbackManage";
import { MANAGE_PAGE_SIZE, getFeedbackManage } from "@/features/feedback/manage";
import type { IdeaStatus } from "@/lib/api/domains/feedback/types";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Manage feedback" };

const STATUSES = ["", "open", "under_review", "planned", "in_progress", "done", "declined", "merged"] as const;
const DENIED = "Managing feedback needs the feedback management permission. Ask your camp admin.";

/** FBK-04 Manage feedback (ADM, COO with feedback.manage). `?tab=ideas|polls|surveys|settings`; ideas `?status&category&from&to&sort&page`. */
export default function FeedbackManagePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="feedback">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "Feedback", href: `${base}/feedback` }];
        const header = (
          <PageHeader
            title="Manage feedback"
            breadcrumbs={crumbs}
            actions={
              can(ctx.access, "moderation.manage") ? (
                <ButtonLink href={`${base}/admin/moderation`} variant="outline">
                  Moderation queue
                </ButtonLink>
              ) : undefined
            }
          />
        );
        if (!can(ctx.access, "feedback.manage"))
          return (
            <>
              {header}
              <PermissionDenied reason={DENIED} backHref={`${base}/feedback`} backLabel="Go to Feedback" />
            </>
          );
        const tab = oneOf(sp.tab, ["ideas", "polls", "surveys", "settings"] as const, "ideas");
        const sort = oneOf(sp.sort, ["votes", "new"] as const, "votes");
        const page = pageParam(sp.page);
        const f = { status: (oneOf(sp.status, STATUSES, "") || undefined) as IdeaStatus | undefined, category: str(sp.category, 60), from: dateParam(sp.from), to: dateParam(sp.to) };
        const res = await getFeedbackManage(ctx.camp.campId, tab, { sort, page, ...f });
        if (!res.ok)
          return <ProblemView ctx={ctx} problem={res.problem} title="Manage feedback" breadcrumbs={crumbs} feature="feedback" featureName="Feedback" denied={DENIED} errorTitle="We couldn't load feedback management. Try again." />;
        return (
          <>
            {header}
            <FeedbackManage ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone }} tab={tab} {...res.data} query={{ page, pageSize: MANAGE_PAGE_SIZE, filtered: Boolean(f.status || f.category || f.from || f.to) }} />
          </>
        );
      }}
    </SectionGate>
  );
}
