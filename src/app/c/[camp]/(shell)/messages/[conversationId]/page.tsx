import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getConversation } from "@/features/messaging/api";
import { ThreadScreen } from "@/features/messaging/components/ThreadScreen";

export const metadata: Metadata = { title: "Conversation" };

/** MSG-02: conversation thread. Not a member, removed or another camp: the same 404 copy. */
export default function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string; conversationId: string }>;
  searchParams: Promise<{ around?: string }>;
}) {
  return (
    <SectionGate params={params} section="messages">
      {async ({ camp, me }) => {
        const base = `/c/${camp.slug}/messages`;
        const [{ conversationId }, { around }] = await Promise.all([params, searchParams]);
        const result = await getConversation(camp.campId, conversationId, around);
        if (!result.ok) {
          const { problem } = result;
          if (problem.status === 404 || problem.status === 403)
            return (
              <div className="p-4">
                <PermissionDenied reason="You can't open this conversation. It may be private or you may no longer be a member." backHref={base} backLabel="Back to messages" />
              </div>
            );
          return (
            <div className="p-4">
              <ErrorState title="We couldn't load this conversation" description="Try again." requestId={problem.requestId} />
            </div>
          );
        }
        return (
          <ThreadScreen
            key={conversationId}
            campId={camp.campId}
            base={base}
            timeZone={camp.timeZone}
            me={{ id: me.id, name: me.name }}
            conversation={result.data.conversation}
            page={result.data.page}
            around={around}
          />
        );
      }}
    </SectionGate>
  );
}
