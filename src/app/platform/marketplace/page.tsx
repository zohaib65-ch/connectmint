import type { Metadata } from "next";
import { getConnectModeration } from "@/features/connect/api";
import { ModerationScreen } from "@/features/connect/components/GrantScreens";
import { PlatformFrame, requireSession } from "@/features/platform/shell";

export const metadata: Metadata = { title: "Marketplace moderation" };

/** Connect Marketplace moderation for CollabMint staff: HomeConnect listings, camp reports, verification badge requests. */
export default async function PlatformMarketplacePage() {
  await requireSession("/platform/marketplace");
  const side = { suite: "platform" as const, tenantId: "platform" };
  const result = await getConnectModeration(side);
  return (
    <PlatformFrame active="marketplace" title="Marketplace moderation" description="Approve or hide listings, act on reports and verify providers." result={result}>
      {(d) => <ModerationScreen side={side} data={d} base="/platform/marketplace" />}
    </PlatformFrame>
  );
}
