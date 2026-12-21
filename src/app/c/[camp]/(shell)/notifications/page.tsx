import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { getNotifyInbox } from "@/features/notify/api";
import { NotifyCenter, NotifyTabs } from "@/features/notify/components/NotifyScreens";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("notifications").title };

/** NTF-01 — the shared notification centre (same component and store as HomeConnect and BusinessConnect). */
export default function NotificationsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ filter?: string }> }) {
  return (
    <SectionGate params={params} section="notifications">
      {async ({ camp, access }) => {
        const raw = (await searchParams).filter;
        const filter = raw === "unread" || raw === "urgent" ? raw : "all";
        const side = { suite: "campconnect" as const, tenantId: camp.campId };
        const base = `/c/${camp.slug}`;
        const r = await getNotifyInbox(side, filter);
        return (
          <>
            <OfflineBanner />
            <PageHeader title="Notifications" description="Updates from your camp, newest first." />
            <div className="mb-6">
              <NotifyTabs base={`${base}/notifications`} active="inbox" admin={access.roles.some((x) => x.role === "camp_admin")} settingsHref={`${base}/account/notifications`} />
            </div>
            <PageState result={r}>{(inbox) => <NotifyCenter side={side} appBase={base} pageBase={`${base}/notifications`} inbox={inbox} filter={filter} />}</PageState>
          </>
        );
      }}
    </SectionGate>
  );
}
