import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { api } from "@/lib/api";
import type { InvitationStatus } from "@/lib/api/domains/setup/types";
import { load } from "@/features/setup/api";
import { InviteStep } from "@/features/setup/components/InviteStep";
import { SetupWizard } from "@/features/setup/components/SetupWizard";

export const metadata: Metadata = { title: "Setup: invite residents" };

const statuses: InvitationStatus[] = ["held", "sent", "accepted", "expired", "revoked"];

/** SET-04: invitations by CSV, secure link or enrollment code (wizard step 5). */
export default function SetupInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string }>;
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  return (
    <SetupWizard params={params} step="invite" errorText="We couldn't load invitations. Try again.">
      {async ({ camp }, state) => {
        const sp = await searchParams;
        const status = statuses.find((s) => s === sp.status);
        const page = Math.max(1, Number(sp.page) || 1);
        const data = await load(async (s) => {
          const [roles, invitations, codes] = await Promise.all([
            api.setupAssignableRoles(s, camp.campId),
            api.setupInvitations(s, camp.campId, { status, page }),
            api.setupEnrollmentCodes(s, camp.campId),
          ]);
          return { roles, invitations, codes };
        });
        if (!data.ok) return <ErrorState description="We couldn't load invitations. Try again." requestId={data.problem.requestId} />;
        return (
          <Suspense>
            <InviteStep campId={camp.campId} slug={camp.slug} state={state} status={status} {...data.data} />
          </Suspense>
        );
      }}
    </SetupWizard>
  );
}
