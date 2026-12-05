"use client";

import { HandshakeIcon, UserPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnline } from "@/hooks/use-online";
import type { InviteTarget, PersonProfile } from "@/lib/api/domains/directory/types";
import { formatInZone } from "@/lib/format/date";
import { toast } from "@/components/ui/toast";
import { unblockPersonAction } from "../actions";
import { IntroductionDialog } from "./IntroductionDialog";
import { InviteDialog } from "./InviteDialog";
import { MessageAction } from "./MessageAction";

/** Message, Invite and Request introduction, each mirrored from the profile's `can*` flags and `blocked[]`. */
export function ContactActions({
  campId,
  base,
  timeZone,
  person,
  viewer,
  targets,
}: {
  campId: string;
  base: string;
  timeZone: string;
  person: { id: string; name: string };
  viewer: PersonProfile["viewer"];
  targets: InviteTarget[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [invite, setInvite] = useState(false);
  const [intro, setIntro] = useState(false);
  const [invitesOff, setInvitesOff] = useState(false);
  const offline = online ? null : `You're offline. Connect to contact ${person.name}.`;
  const blockedReason = viewer.blocked.find((b) => b.key === "messages.send")?.reason;

  const [unblocking, setUnblocking] = useState(false);

  // Shared camp block list: the profile stays visible, with Unblock and no Message, Invite or introduction.
  if (viewer.youBlocked) {
    return (
      <div className="flex flex-col gap-2">
        <Alert>
          <AlertDescription>
            You blocked this person. You don&apos;t see their posts or comments, and you can&apos;t message each other.
          </AlertDescription>
        </Alert>
        <Button
          variant="outline"
          className="h-11 w-full"
          disabled={Boolean(offline) || unblocking}
          aria-busy={unblocking}
          onClick={async () => {
            setUnblocking(true);
            const r = await unblockPersonAction({ campId, personId: person.id });
            setUnblocking(false);
            if (!r.ok) {
              toast.add({ title: "Not unblocked", description: r.problem.detail ?? "Try again.", type: "error" });
              return;
            }
            toast.add({ title: `${person.name} unblocked`, type: "success" });
            router.refresh();
          }}
        >
          Unblock
        </Button>
        {offline ? <p className="text-[13px] text-muted-foreground">{offline}</p> : null}
      </div>
    );
  }

  const showInvite = viewer.canInvite && targets.length > 0 && !invitesOff;
  const showIntro = !viewer.canMessage && viewer.canIntroduce;
  const retry = viewer.introductionRetryAfter ? formatInZone(`${viewer.introductionRetryAfter}T12:00:00Z`, "date", timeZone) : null;

  return (
    <div className="flex flex-col gap-2">
      {invitesOff ? (
        <Alert>
          <AlertDescription>{person.name} isn&apos;t accepting invitations right now.</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-2 lg:flex-col">
        {viewer.canMessage ? (
          <MessageAction
            href={`${base}/messages/new?to=${encodeURIComponent(person.id)}`}
            name={person.name}
            blocked={viewer.blocked}
            variant="full"
            className="w-full"
          />
        ) : null}
        {showInvite ? (
          <Button variant="outline" className="h-11 w-full" disabled={Boolean(offline)} onClick={() => setInvite(true)}>
            <UserPlusIcon aria-hidden />
            Invite
          </Button>
        ) : null}
        {showIntro && viewer.introductionStatus === "pending" ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  className="h-11 w-full cursor-not-allowed opacity-60"
                  aria-disabled
                  onClick={(e) => e.preventDefault()}
                />
              }
            >
              <HandshakeIcon aria-hidden />
              Introduction requested
            </TooltipTrigger>
            <TooltipContent>Waiting for {person.name} to reply.</TooltipContent>
          </Tooltip>
        ) : null}
        {showIntro && viewer.introductionStatus === "declined" ? (
          <>
            <Button variant="outline" className="h-11 w-full" disabled>
              <HandshakeIcon aria-hidden />
              Request introduction
            </Button>
            <p className="text-[13px] text-muted-foreground">You can ask again after {retry}.</p>
          </>
        ) : null}
        {showIntro && !viewer.introductionStatus ? (
          <Button
            variant={viewer.canMessage ? "outline" : "default"}
            className="h-11 w-full"
            disabled={Boolean(offline)}
            onClick={() => setIntro(true)}
          >
            <HandshakeIcon aria-hidden />
            Request introduction
          </Button>
        ) : null}
      </div>
      {blockedReason && viewer.canMessage ? <p className="text-[13px] text-muted-foreground">{blockedReason}</p> : null}
      {offline && (viewer.canMessage || showInvite || showIntro) ? <p className="text-[13px] text-muted-foreground">{offline}</p> : null}

      <InviteDialog
        open={invite}
        onOpenChange={setInvite}
        campId={campId}
        personId={person.id}
        name={person.name}
        targets={targets}
        onInvitesOff={() => {
          setInvitesOff(true);
          router.refresh();
        }}
      />
      <IntroductionDialog
        open={intro}
        onOpenChange={setIntro}
        campId={campId}
        personId={person.id}
        name={person.name}
        timeZone={timeZone}
        onDone={() => router.refresh()}
      />
    </div>
  );
}
