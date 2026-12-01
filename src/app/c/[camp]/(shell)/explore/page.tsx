import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { getExplore } from "@/features/explore/api";
import { ExploreTools } from "@/features/explore/components/ExploreTools";
import { RetryError } from "@/features/home/components/RetryError";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("explore").title };

/** EXP-01 — every tool the member can use, from the same table as the navigation. */
export default function ExplorePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="explore">
      {async ({ camp }) => {
        const result = await getExplore(camp.campId);
        return (
          <>
            <OfflineBanner />
            <PageHeader title="Explore" description={`Every tool you can use in ${camp.name}.`} />
            {!result.ok && result.problem.status >= 500 ? (
              <RetryError title="We couldn't load your tools. Try again." requestId={result.problem.requestId} />
            ) : (
              <PageState result={result}>{(feed) => <ExploreTools feed={feed} />}</PageState>
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
