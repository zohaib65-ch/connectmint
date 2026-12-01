import { HouseChip } from "@/components/shared/display/HouseChip";
import type { InvitationSummary as Summary } from "@/lib/api/domains/onboarding/types";
import { CampAvatar } from "./CampAvatar";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** Camp logo and name, role, house, masked email and expiry. */
export function InvitationSummary({ invitation }: { invitation: Summary }) {
  const { camp } = invitation;
  return (
    <div className="space-y-3 rounded-card border bg-muted/40 p-4">
      <div className="flex items-center gap-3">
        <CampAvatar camp={camp} />
        <p className="font-heading text-lg font-semibold">{camp.name}</p>
      </div>
      <p>
        You&apos;re invited to join {camp.name} as {invitation.roleLabel.toLowerCase()}.
      </p>
      {invitation.household ? <HouseChip number={invitation.household.houseNumber} /> : null}
      <dl className="grid gap-1 text-sm text-muted-foreground">
        <div>
          <dt className="sr-only">Sent to</dt>
          <dd>Sent to {invitation.invitedEmail}</dd>
        </div>
        <div>
          <dt className="sr-only">Expires</dt>
          <dd>Expires {dateFmt.format(new Date(invitation.expiresAt))}</dd>
        </div>
      </dl>
    </div>
  );
}
