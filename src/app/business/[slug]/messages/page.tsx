import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getMembers, getThread, getThreads } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { MessagesScreen } from "@/features/businesses/components/MessagesScreen";
import { can } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Messages" };

/** Team channels, groups, location threads and direct messages. `?thread=` opens one (and marks it read). */
export default function BusinessMessagesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ thread?: string }> }) {
  return (
    <BusinessGate params={params} title="Messages" permission="messages.use" module="messaging">
      {async ({ business, base }) => {
        const [sp, threads, members] = await Promise.all([searchParams, getThreads(business.id), can(business, "team.view") ? getMembers(business.id, null) : Promise.resolve(null)]);
        if (!threads.ok) return <BusinessProblem base={base} problem={threads.problem} title="Messages" business={business} />;
        const detail = sp.thread ? await getThread(business.id, sp.thread) : null;
        if (detail && !detail.ok) return <BusinessProblem base={base} problem={detail.problem} title="Messages" business={business} />;
        // Opening a thread marks it read; show the list without its badge.
        const list = detail?.ok ? threads.data.map((t) => (t.id === detail.data.thread.id ? { ...t, unread: 0 } : t)) : threads.data;
        return (
          <div className="space-y-6">
            <PageHeader title="Messages" description="Team channels, groups and direct messages. Only people in this business see them." />
            <MessagesScreen business={business} base={base} threads={list} detail={detail?.ok ? detail.data : null} members={members && members.ok ? members.data : []} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
