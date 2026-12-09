import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { getIdea } from "@/features/feedback/api";
import { IdeaView } from "@/features/feedback/components/IdeaView";
import { getEmergencyContacts } from "@/features/guide/api";

export const metadata: Metadata = { title: "Idea" };

const UNAVAILABLE = "This idea isn't available. It may have been withdrawn or is waiting for review.";

/** FBK-02 Idea detail, votes and comments. */
export default function IdeaPage({ params }: { params: Promise<{ camp: string; ideaId: string }> }) {
  return (
    <SectionGate params={params} section="feedback">
      {async (ctx) => {
        const { ideaId } = await params;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "Feedback", href: `${base}/feedback` }];
        const [res, emergencyContacts] = await Promise.all([getIdea(ctx.camp.campId, ideaId), getEmergencyContacts(ctx.camp.campId)]);
        if (!res.ok)
          return (
            <ProblemView ctx={ctx} problem={res.problem} title="Idea" breadcrumbs={crumbs} feature="feedback" featureName="Feedback" denied={UNAVAILABLE} notFound={UNAVAILABLE} errorTitle="We couldn't load this idea. Try again." backHref={`${base}/feedback`} backLabel="Back to feedback" />
          );
        return (
          <>
            <PageHeader title={res.data.idea.title} breadcrumbs={crumbs} />
            <IdeaView ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, viewerId: ctx.me.id }} idea={res.data.idea} comments={res.data.comments.items} settings={res.data.settings} emergencyContacts={emergencyContacts} />
          </>
        );
      }}
    </SectionGate>
  );
}
