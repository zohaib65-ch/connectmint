import { Suspense, type ReactNode } from "react";
import { SectionGate } from "@/components/layout/SectionGate";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getInbox } from "@/features/messaging/api";
import { InboxPanel, InboxSkeleton } from "@/features/messaging/components/InboxPanel";
import { MessagesShell } from "@/features/messaging/components/MessagesShell";

async function Inbox({ campId, slug, timeZone }: { campId: string; slug: string; timeZone: string }) {
  const result = await getInbox(campId, { tab: "all" });
  if (!result.ok) {
    if (result.problem.status === 403)
      return <PermissionDenied reason="Your access to this community has ended. Contact the camp admin if this is a mistake." />;
    return (
      <div className="p-4">
        <ErrorState title="We couldn't load your messages" description="Check your connection and try again." requestId={result.problem.requestId} />
      </div>
    );
  }
  return <InboxPanel campId={campId} base={`/c/${slug}/messages`} timeZone={timeZone} initial={result.data} accountHref={`/c/${slug}/account/notifications`} />;
}

/** MSG-01 two-pane layout: the inbox stays on the left while conversations open on the right (desktop). */
export default function MessagesLayout({ params, children }: { params: Promise<{ camp: string }>; children: ReactNode }) {
  return (
    <SectionGate params={params} section="messages">
      {({ camp }) => (
        <MessagesShell
          base={`/c/${camp.slug}/messages`}
          inbox={
            <Suspense fallback={<InboxSkeleton />}>
              <Inbox campId={camp.campId} slug={camp.slug} timeZone={camp.timeZone} />
            </Suspense>
          }
        >
          {children}
        </MessagesShell>
      )}
    </SectionGate>
  );
}
