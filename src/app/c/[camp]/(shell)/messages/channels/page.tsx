import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { getAudienceOptions, getChannels } from "@/features/messaging/api";
import { ChannelsScreen } from "@/features/messaging/components/ChannelsScreen";

export const metadata: Metadata = { title: "Channels" };

/** MSG-04: channels and announcements. */
export default function ChannelsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="messages">
      {async ({ camp }) => {
        const [result, options] = await Promise.all([getChannels(camp.campId), getAudienceOptions(camp.campId)]);
        if (!result.ok)
          return (
            <div className="p-4">
              <ErrorState title="We couldn't load channels" description="Try again." requestId={result.problem.requestId} />
            </div>
          );
        return (
          <ChannelsScreen
            campId={camp.campId}
            base={`/c/${camp.slug}/messages`}
            timeZone={camp.timeZone}
            channels={result.data.channels}
            announcements={result.data.announcements}
            committees={options.committees}
            households={options.households}
          />
        );
      }}
    </SectionGate>
  );
}
