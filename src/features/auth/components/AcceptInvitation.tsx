"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import { acceptInvitationAction, signOutQuietAction } from "../actions";
import { isServerProblem } from "../lib/problems";
import { FormAlert } from "./ServerAlert";

const OFFLINE = "You're offline. Connect to accept your invitation.";

/** AUTH-04 for a signed-in user: accept with {} and handle the email mismatch. Never optimistic. */
export function AcceptInvitation({
  token,
  campName,
  email,
  invitedEmail,
}: {
  token: string;
  campName: string;
  email: string;
  invitedEmail: string;
}) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [signingOut, startSignOut] = useTransition();
  const [problem, setProblem] = useState<Problem | null>(null);

  const accept = () =>
    startTransition(async () => {
      setProblem(null);
      const result = await acceptInvitationAction(token, null);
      if (result.ok) {
        toast.add({ title: `Welcome to ${campName}`, type: "success" });
        if (result.to) router.replace(result.to);
      } else setProblem(result.problem);
    });

  return (
    <div className="space-y-4">
      <p>
        You&apos;re signed in as <span className="font-medium break-all">{email}</span>.
      </p>
      {problem?.code === "email_mismatch" ? (
        <FormAlert
          title="This invitation is for another email"
          message={`This invitation was sent to ${invitedEmail}, but you're signed in as ${email}. Sign out, then open the invitation link again.`}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={signingOut || !online}
            onClick={() =>
              startSignOut(async () => {
                await signOutQuietAction();
                try {
                  sessionStorage.removeItem("cm_join_code");
                } catch {}
                router.refresh();
              })
            }
          >
            {signingOut ? <Spinner aria-hidden /> : null}
            Sign out
          </Button>
        </FormAlert>
      ) : problem ? (
        <FormAlert
          title={isServerProblem(problem) ? "No response" : "We couldn't accept the invitation"}
          message={
            isServerProblem(problem)
              ? "We couldn't accept your invitation because the server didn't respond. Try again."
              : (problem.detail ?? problem.title)
          }
          problem={problem}
        />
      ) : null}
      <div className="[&>span]:flex [&>span]:w-full [&_button]:w-full">
        <SubmitButton type="button" pending={pending} size="lg" onClick={accept} disabledReason={online ? undefined : OFFLINE}>
          Accept invitation
        </SubmitButton>
      </div>
    </div>
  );
}
