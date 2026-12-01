import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { RetryError } from "@/features/home/components/RetryError";
import { getNotifications, type NotificationFilter } from "@/features/notifications/api";
import { NotificationCenter } from "@/features/notifications/components/NotificationCenter";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("notifications").title };

/** NTF-01 — notification centre. */
export default function NotificationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string }>;
  searchParams: Promise<{ filter?: string }>;
}) {
  return (
    <SectionGate params={params} section="notifications">
      {async ({ camp }) => {
        const raw = (await searchParams).filter;
        const filter: NotificationFilter = raw === "unread" || raw === "urgent" ? raw : "all";
        const result = await getNotifications(camp.campId, filter);
        return (
          <>
            <OfflineBanner />
            <div className="mx-auto max-w-[720px]">
              <PageHeader title="Notifications" description="Updates from your camp, newest first." />
            </div>
            {!result.ok && result.problem.status >= 500 ? (
              <RetryError title="We couldn't load your notifications. Try again." requestId={result.problem.requestId} />
            ) : (
              <PageState result={result}>
                {(page) => (
                  <NotificationCenter
                    key={filter}
                    campId={camp.campId}
                    base={`/c/${camp.slug}`}
                    filter={filter}
                    initial={page}
                    timeZone={camp.timeZone}
                  />
                )}
              </PageState>
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
