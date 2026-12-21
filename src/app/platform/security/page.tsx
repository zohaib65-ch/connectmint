import type { Metadata } from "next";
import { PlatformFrame, requireSession } from "@/features/platform/shell";
import { getMfaStatus } from "@/features/security/api";
import { MfaCard } from "@/features/security/components/SecurityScreens";

export const metadata: Metadata = { title: "Security" };

/** Two-step verification for CollabMint staff (required). */
export default async function PlatformSecurityPage() {
  await requireSession("/platform/security");
  const result = await getMfaStatus();
  return (
    <PlatformFrame active="security" title="Security" description="Two-step verification is required for platform staff." result={result}>
      {(s) => (
        <div className="max-w-[720px]">
          <MfaCard status={s} />
        </div>
      )}
    </PlatformFrame>
  );
}
