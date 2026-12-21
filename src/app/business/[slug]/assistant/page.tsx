import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getAiCenter, getMembers } from "@/features/businesses/api";
import { AssistantScreen, type AssistantTab } from "@/features/businesses/components/AssistantScreens";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Assistant" };

const TABS: AssistantTab[] = ["suggestions", "summaries", "reminders"];

/** BusinessConnect AI: rota suggestions, summaries, tasks from messages and reminders. Business Pro, module ai. */
export default function BusinessAssistantPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <BusinessGate params={params} title="Assistant" anyOf={["team.view", "tasks.view", "schedule.view"]} module="ai">
      {async ({ business, base }) => {
        const [sp, r, members] = await Promise.all([searchParams, getAiCenter(business.id), can(business, "team.view") ? getMembers(business.id, null) : null]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Assistant" business={business} />;
        const tab = TABS.includes(sp.tab as AssistantTab) ? (sp.tab as AssistantTab) : "suggestions";
        return (
          <div className="space-y-6">
            <PageHeader title="Assistant" description="Suggestions, summaries and reminders. You confirm everything." />
            <AssistantScreen business={business} center={r.data} tab={tab} members={members && members.ok ? members.data : []} today={localDateInZone(new Date(), business.timeZone)} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
