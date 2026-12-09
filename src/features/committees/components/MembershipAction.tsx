"use client";

import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { CommitteeSummary } from "@/lib/api/domains/committees/types";
import { cn } from "@/lib/utils";
import { cancelRequestAction, joinCommitteeAction, requestMembershipAction, respondInvitationAction } from "../actions";
import { roleLabels } from "../copy";

const OFFLINE = "Connect to join committees.";

/**
 * One control that follows `myMembership` and visibility: Join, Request membership, Cancel request,
 * Accept or decline an invitation, or the member's role. Never optimistic.
 */
export function MembershipAction({
  campId,
  committee,
  isVerifiedAdult,
  fullWidth = false,
  size = "sm",
}: {
  campId: string;
  committee: Pick<CommitteeSummary, "id" | "name" | "visibility" | "status" | "myMembership">;
  isVerifiedAdult: boolean;
  fullWidth?: boolean;
  size?: "sm" | "default";
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [requestOpen, setRequestOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mine = committee.myMembership;
  const w = fullWidth ? "w-full sm:w-auto" : "";

  const disabledReason =
    committee.status === "archived"
      ? "This committee is archived."
      : committee.status === "paused"
        ? "This committee isn't taking new members right now"
        : !isVerifiedAdult
          ? "Verify your household to join committees"
          : null;

  if (mine.status === "member")
    return (
      <Badge variant="secondary" className="gap-1">
        <CheckIcon aria-hidden className="size-3" />
        {mine.role && mine.role !== "member" ? roleLabels[mine.role] : "Member"}
      </Badge>
    );

  const join = () =>
    start(async () => {
      const r = await joinCommitteeAction(campId, committee.id);
      if (r.ok) toast.add({ title: `You joined ${committee.name}`, type: "success" });
      else if (r.problem.code !== "already_member") toast.add({ title: "Couldn't join", description: r.problem.detail, type: "error" });
      router.refresh();
    });

  const respond = (accept: boolean) =>
    start(async () => {
      if (!mine.invitationId) return;
      const r = await respondInvitationAction(campId, committee.id, mine.invitationId, accept);
      if (r.ok) toast.add({ title: accept ? "Invitation accepted" : "Invitation declined", type: "success" });
      else toast.add({ title: "Couldn't answer the invitation", description: r.problem.detail, type: "error" });
      router.refresh();
    });

  if (mine.status === "invited")
    return (
      <div className={cn("flex gap-2", w)}>
        <OnlineOnly reason={OFFLINE}>
          <Button size={size} onClick={() => respond(true)} disabled={pending} className={fullWidth ? "flex-1 sm:flex-none" : ""}>
            {pending ? <Spinner aria-hidden /> : null}
            Accept invitation
          </Button>
        </OnlineOnly>
        <OnlineOnly reason={OFFLINE}>
          <Button size={size} variant="outline" onClick={() => respond(false)} disabled={pending}>
            Decline
          </Button>
        </OnlineOnly>
      </div>
    );

  if (mine.status === "pending")
    return (
      <OnlineOnly reason={OFFLINE}>
        <ConfirmDialog
          trigger={
            <Button size={size} variant="outline" className={w}>
              Cancel request
            </Button>
          }
          title={`Cancel your request to join ${committee.name}?`}
          description="You can ask again later."
          confirmLabel="Cancel request"
          cancelLabel="Keep request"
          onConfirm={async () => {
            const r = await cancelRequestAction(campId, committee.id);
            if (r.ok) toast.add({ title: "Request cancelled", type: "success" });
            else toast.add({ title: "Couldn't cancel", description: r.problem.detail, type: "error" });
            router.refresh();
          }}
        />
      </OnlineOnly>
    );

  if (committee.visibility === "public")
    return (
      <span className={cn("inline-flex flex-col items-start gap-1", w)}>
        <OnlineOnly reason={OFFLINE}>
          <Button size={size} onClick={join} disabled={pending || !!disabledReason} className={w}>
            {pending ? <Spinner aria-hidden /> : null}
            Join committee
          </Button>
        </OnlineOnly>
        {disabledReason ? <span className="text-[13px] text-muted-foreground">{disabledReason}</span> : null}
      </span>
    );

  const submitRequest = () =>
    start(async () => {
      if (message.length > 500) {
        setError("Keep your message under 500 characters.");
        return;
      }
      const r = await requestMembershipAction(campId, committee.id, message.trim());
      if (r.ok) {
        toast.add({ title: "Membership requested", type: "success" });
        setRequestOpen(false);
        setMessage("");
      } else if (r.problem.code === "request_pending") {
        toast.add({ title: "You already asked to join. The committee will reply soon.", type: "info" });
        setRequestOpen(false);
      } else if (r.problem.status === 422) setError(r.problem.errors?.[0]?.message ?? "Keep your message under 500 characters.");
      else {
        setError(r.problem.detail ?? "We couldn't send your request. Try again.");
        return;
      }
      router.refresh();
    });

  return (
    <span className={cn("inline-flex flex-col items-start gap-1", w)}>
      <OnlineOnly reason={OFFLINE}>
        <Button size={size} variant="outline" onClick={() => setRequestOpen(true)} disabled={!!disabledReason} className={w}>
          Request membership
        </Button>
      </OnlineOnly>
      {disabledReason ? <span className="text-[13px] text-muted-foreground">{disabledReason}</span> : null}
      <ResponsiveDialog
        open={requestOpen}
        onOpenChange={(o) => {
          setRequestOpen(o);
          setError(null);
        }}
        title={`Ask to join ${committee.name}`}
        description="The committee's managers will review your request."
        footer={
          <>
            <Button variant="outline" onClick={() => setRequestOpen(false)}>
              Cancel
            </Button>
            <OnlineOnly reason={OFFLINE}>
              <Button onClick={submitRequest} disabled={pending}>
                {pending ? <Spinner aria-hidden /> : null}
                Send request
              </Button>
            </OnlineOnly>
          </>
        }
      >
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor={`req-msg-${committee.id}`}>Message to the committee (optional)</FieldLabel>
          <Textarea placeholder="Tell the committee why you’d like to join"
            id={`req-msg-${committee.id}`}
            rows={4}
            value={message}
            aria-invalid={!!error}
            onChange={(e) => {
              setMessage(e.target.value);
              if (error && e.target.value.length <= 500) setError(null);
            }}
          />
          <FieldDescription className="tabular">{message.length} of 500 characters</FieldDescription>
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
      </ResponsiveDialog>
    </span>
  );
}
