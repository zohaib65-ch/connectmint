import type { Metadata } from "next";
import { getMember } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { MemberProfile, type ProfileTab } from "@/features/businesses/components/MemberProfile";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Team member" };

const TABS: ProfileTab[] = ["profile", "onboarding", "training", "documents", "leave", "performance"];

/** Employee profile: details, onboarding, training, documents, leave and performance. People see their own; managers their team. */
export default function BusinessMemberPage({ params, searchParams }: { params: Promise<{ slug: string; memberId: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <BusinessGate params={params} title="Team member">
      {async ({ business, base }) => {
        const [{ memberId }, sp] = await Promise.all([params, searchParams]);
        const m = await getMember(business.id, memberId);
        if (!m.ok) return <BusinessProblem base={base} problem={m.problem} title="Team member" business={business} breadcrumbs={[{ label: "Team", href: `${base}/team` }]} />;
        const tab = TABS.includes(sp.tab as ProfileTab) ? (sp.tab as ProfileTab) : "profile";
        return <MemberProfile business={business} member={m.data} tab={tab} today={localDateInZone(new Date(), business.timeZone)} />;
      }}
    </BusinessGate>
  );
}
