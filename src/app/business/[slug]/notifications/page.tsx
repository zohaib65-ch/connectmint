import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { getNotifyInbox } from "@/features/notify/api";
import { NotifyCenter, NotifyTabs } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notifications" };

/** Shared notification centre (M4 Batch 6): this business only. */
export default function BusinessNotificationsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ filter?: string }> }) {
  return (
    <BusinessGate params={params} title="Notifications">
      {async ({ business, base }) => {
        const raw = (await searchParams).filter;
        const filter = raw === "unread" || raw === "urgent" ? raw : "all";
        const side = { suite: "businessconnect" as const, tenantId: business.id };
        const r = await getNotifyInbox(side, filter);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Notifications" business={business} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Notifications" description={`Updates from ${business.name}, newest first.`} />
            <NotifyTabs base={`${base}/notifications`} active="inbox" admin={can(business, "workspace.manage")} />
            <NotifyCenter side={side} appBase={base} pageBase={`${base}/notifications`} inbox={r.data} filter={filter} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
