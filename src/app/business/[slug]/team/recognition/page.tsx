import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRecognition } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { RecognitionScreen, type RecognitionTab } from "@/features/businesses/components/RecognitionScreen";

export const metadata: Metadata = { title: "Recognition" };

const TABS: RecognitionTab[] = ["feed", "rewards", "history"];

/** Recognition and reward points (`?tab=rewards|history`, `?give=1`). Every staff role; not customers. */
export default function BusinessRecognitionPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string; give?: string }> }) {
  return (
    <BusinessGate params={params} title="Recognition" anyOf={["team.view", "tasks.view", "schedule.view"]}>
      {async ({ business, base }) => {
        const [sp, r] = await Promise.all([searchParams, getRecognition(business.id)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Recognition" business={business} />;
        const tab = TABS.includes(sp.tab as RecognitionTab) ? (sp.tab as RecognitionTab) : "feed";
        return (
          <div className="space-y-6">
            <PageHeader title="Recognition" description="Thank colleagues for great work. Points add up to rewards." breadcrumbs={[{ label: "Team", href: `${base}/team` }]} />
            <RecognitionScreen business={business} board={r.data} tab={tab} giving={sp.give === "1"} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
