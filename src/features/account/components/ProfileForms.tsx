"use client";

import { useRouter } from "next/navigation";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { CorrectionRequestDialog, InterestsForm, PrivacySettingsForm } from "@/features/profile-forms";
import type { HouseholdMember } from "@/lib/api/domains/account/types";
import type { Interest } from "@/lib/api/domains/interests/types";
import type { ChildrenVisibility, PrivacySettings } from "@/lib/api/domains/privacy/types";
import { requestCorrectionAction, saveInterestsAction, savePrivacyAction } from "../actions";
import { StickySave } from "./StickySave";
import { success } from "./toast";

// My Account's wiring of the shared profile forms: its own actions, StickySave footers, toast + refresh on success.

/** ACC-02 */
export function AccountPrivacyForm(props: { campId: string; privacy: PrivacySettings; childrenVisibility: ChildrenVisibility | null }) {
  const router = useRouter();
  return (
    <PrivacySettingsForm
      {...props}
      action={savePrivacyAction}
      onSaved={() => {
        success("Privacy settings saved");
        router.refresh();
      }}
      footer={({ pending, online }) => (
        <StickySave>
          <SubmitButton pending={pending} disabledReason={online ? undefined : "You're offline. Connect to change your privacy settings."}>
            Save privacy settings
          </SubmitButton>
        </StickySave>
      )}
    />
  );
}

/** ACC-03 */
export function AccountInterestsForm(props: { campId: string; catalog: Interest[]; selected: string[] }) {
  const router = useRouter();
  return (
    <InterestsForm
      {...props}
      action={saveInterestsAction}
      onSaved={() => {
        success("Interests saved");
        router.refresh();
      }}
      footer={({ pending, online }) => (
        <StickySave>
          <SubmitButton pending={pending} disabledReason={online ? undefined : "You're offline. Connect to save your interests."}>
            Save interests
          </SubmitButton>
        </StickySave>
      )}
    />
  );
}

/** ACC-05 "Request correction" button and dialog. */
export function AccountCorrectionRequest({ campId, members }: { campId: string; members: HouseholdMember[] }) {
  const router = useRouter();
  return <CorrectionRequestDialog campId={campId} members={members} action={requestCorrectionAction} onSent={() => router.refresh()} />;
}
