import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { HouseholdGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";
import { can } from "@/features/households/labels";
import { getNotifyInbox } from "@/features/notify/api";
import { NotifyCenter, NotifyTabs } from "@/features/notify/components/NotifyScreens";

export const metadata: Metadata = { title: "Notifications" };

/** Shared notification centre (M4 Batch 6): this household only. */
export default function HouseholdNotificationsPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ filter?: string }> }) {
  return (
    <HouseholdGate params={params} title="Notifications">
      {async ({ household, base }) => {
        const raw = (await searchParams).filter;
        const filter = raw === "unread" || raw === "urgent" ? raw : "all";
        const side = { suite: "homeconnect" as const, tenantId: household.id };
        const r = await getNotifyInbox(side, filter);
        if (!r.ok) return <HouseholdProblem base={base} problem={r.problem} title="Notifications" household={household} />;
        return (
          <div className="space-y-6">
            <PageHeader title="Notifications" description={`Updates from ${household.name}, newest first.`} />
            <NotifyTabs base={`${base}/notifications`} active="inbox" admin={can(household, "staff.manage")} />
            <NotifyCenter side={side} appBase={base} pageBase={`${base}/notifications`} inbox={r.data} filter={filter} />
          </div>
        );
      }}
    </HouseholdGate>
  );
}
