"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import { forgotPasswordAction } from "../actions";
import { useCooldown } from "../hooks/use-cooldown";
import { isServerProblem, minutesText, retryAfterSeconds } from "../lib/problems";
import { forgotSchema, type ForgotValues } from "../schemas";
import { AuthCard } from "./AuthCard";
import { ResendCodeButton } from "./ResendCodeButton";
import { FormAlert } from "./ServerAlert";

const linkClass = "text-[var(--spruce)] underline underline-offset-4";
const OFFLINE = "You're offline. Connect to send a reset link.";

/** AUTH-02. Always shows the same confirmation (no account enumeration). */
export function ForgotPasswordForm() {
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const limit = useCooldown();
  const resend = useCooldown();
  const form = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" }, mode: "onTouched" });

  const send = (values: ForgotValues, again: boolean) =>
    startTransition(async () => {
      setProblem(null);
      const result = await forgotPasswordAction(values);
      if (result.ok) {
        setSentTo(values.email.trim());
        resend.start(60);
        if (again) toast.add({ title: "Reset link sent", type: "success" });
        return;
      }
      if (result.problem.status === 429) limit.start(retryAfterSeconds(result.problem));
      if (result.problem.status === 422) applyServerErrors(form, result.problem);
      else setProblem(result.problem);
    });

  const problemAlert = problem ? (
    problem.status === 429 ? (
      <FormAlert
        title="Too many requests"
        message={
          limit.remaining > 0
            ? `You've asked for several links. Try again in ${minutesText(limit.remaining)}.`
            : "You can ask for a link again now."
        }
      />
    ) : isServerProblem(problem) ? (
      <FormAlert title="No response" message="We couldn't send the link because the server didn't respond. Try again." problem={problem} />
    ) : (
      <FormAlert title="We couldn't send the link" message={problem.detail ?? problem.title} problem={problem} />
    )
  ) : null;

  if (sentTo)
    return (
      <AuthCard title="Check your email">
        <p aria-live="polite">
          If an account uses <span className="font-medium break-all">{sentTo}</span>, we&apos;ve sent a link to reset your password. It can
          take a few minutes to arrive, so check your spam folder too.
        </p>
        {problemAlert}
        <div className="flex flex-col gap-2">
          <ResendCodeButton
            label="Send again"
            waitingLabel="Send again in"
            remaining={Math.max(resend.remaining, limit.remaining)}
            pending={pending}
            disabled={!online}
            onClick={() => send({ email: sentTo }, true)}
          />
          {!online ? <p className="text-[13px] text-muted-foreground">{OFFLINE}</p> : null}
          <Link href="/login" className={`min-h-11 content-center text-sm ${linkClass}`}>
            Back to sign in
          </Link>
        </div>
      </AuthCard>
    );

  return (
    <AuthCard title="Reset your password" description="Enter the email you sign in with. We'll send you a link to choose a new password.">
      <form noValidate onSubmit={form.handleSubmit((v) => send(v, false))} className="space-y-6">
        {problemAlert}
        <TextField name="email" control={form.control} label="Email" type="email" autoComplete="username" inputMode="email" />
        <div className="[&>span]:flex [&>span]:w-full [&_button]:w-full">
          <SubmitButton pending={pending} size="lg" disabled={limit.remaining > 0} disabledReason={online ? undefined : OFFLINE}>
            Send reset link
          </SubmitButton>
        </div>
        <Link href="/login" className={`inline-block min-h-11 content-center text-sm ${linkClass}`}>
          Back to sign in
        </Link>
      </form>
    </AuthCard>
  );
}
