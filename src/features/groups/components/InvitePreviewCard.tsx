"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import type { InvitePreview } from "@/lib/api/domains/groups/types";
import { newKey } from "../../messaging/adapters";
import { acceptInviteAction, declineInviteAction } from "../actions";
import { GROUP_LIMITS_NOTE } from "../labels";
import { GroupAvatar, GroupBadges, memberLabel } from "./GroupBits";

/** GRP-07: what the invite is for, who sent it, and Join. */
export function InvitePreviewCard({ campId, base, code, preview }: { campId: string; base: string; code: string; preview: InvitePreview }) {
  const router = useRouter();
  const online = useOnline();
  const [key] = useState(newKey);
  const [busy, setBusy] = useState<"join" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { group } = preview;
  const groupHref = `${base}/groups/${group.id}`;

  async function accept() {
    setBusy("join");
    setError(null);
    const r = await acceptInviteAction({ campId, code, idempotencyKey: key });
    setBusy(null);
    if (!r.ok) return setError(r.problem.detail ?? "Couldn't join the group. Try again.");
    router.push(`${base}/groups/${r.data.groupId}`);
  }

  async function decline() {
    setBusy("decline");
    const r = await declineInviteAction({ campId, code });
    setBusy(null);
    if (!r.ok) return setError(r.problem.detail ?? "Couldn't decline the invitation.");
    router.push(`${base}/groups`);
  }

  return (
    <div className="mx-auto w-full max-w-[480px] space-y-4">
      <OfflineBanner message="You're offline. Connect to join this group." />
      <section className="space-y-4 rounded-card border bg-card p-6 text-center shadow-card">
        <div className="flex justify-center">
          <GroupAvatar group={group} size={72} />
        </div>
        <div className="space-y-1">
          {preview.invitedBy ? <p className="text-sm text-muted-foreground">{preview.invitedBy.name} invited you to join</p> : <p className="text-sm text-muted-foreground">You&apos;re invited to join</p>}
          <h1 className="text-xl font-semibold">{group.name}</h1>
          <p className="text-sm text-muted-foreground">
            {group.category.label} · {memberLabel(group.memberCount)}
          </p>
          <div className="flex justify-center pt-1">
            <GroupBadges group={group} showRole={false} />
          </div>
        </div>
        {group.description ? <p className="text-sm">{group.description}</p> : null}
        {error ? (
          <Alert variant="destructive" className="text-start">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {preview.alreadyMember ? (
          <>
            <p className="text-sm">You&apos;re already a member.</p>
            <ButtonLink href={groupHref} className="h-11 w-full">
              Open group
            </ButtonLink>
          </>
        ) : preview.canJoin ? (
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button className="h-11 flex-1" disabled={!online || busy !== null} onClick={() => void accept()}>
              {busy === "join" ? <Spinner aria-hidden /> : null}
              Join group
            </Button>
            {preview.invitedBy ? (
              <Button variant="outline" className="h-11 flex-1" disabled={!online || busy !== null} onClick={() => void decline()}>
                {busy === "decline" ? <Spinner aria-hidden /> : null}
                Decline
              </Button>
            ) : (
              <ButtonLink href={`${base}/groups`} variant="outline" className="h-11 flex-1">
                Not now
              </ButtonLink>
            )}
          </div>
        ) : (
          <>
            <Alert className="text-start">
              <AlertDescription>{preview.blockedReason ?? "You can't join this group."}</AlertDescription>
            </Alert>
            <ButtonLink href={`${base}/groups`} variant="outline" className="h-11 w-full">
              Back to groups
            </ButtonLink>
          </>
        )}
        <p className="text-xs text-muted-foreground">{GROUP_LIMITS_NOTE}</p>
      </section>
    </div>
  );
}
