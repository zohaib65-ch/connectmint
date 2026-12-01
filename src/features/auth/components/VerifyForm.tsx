"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { OtpField } from "@/components/forms/fields-more";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import { differentEmailAction, resendVerificationAction, verifyEmailAction } from "../actions";
import { useCooldown } from "../hooks/use-cooldown";
import { isServerProblem, minutesText, retryAfterSeconds } from "../lib/problems";
import { otpSchema, type OtpValues } from "../schemas";
import { ResendCodeButton } from "./ResendCodeButton";
import { FormAlert } from "./ServerAlert";

const OFFLINE = "You're offline. Connect to verify your email.";

/** AUTH-07: six-digit code, submits when complete; resend after a 60-second cooldown. */
export function VerifyForm({ next }: { next: string | null }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [resending, startResend] = useTransition();
  const [problem, setProblem] = useState<Problem | null>(null);
  const limit = useCooldown();
  const resend = useCooldown(60);
  const form = useForm<OtpValues>({ resolver: zodResolver(otpSchema), defaultValues: { code: "" }, mode: "onSubmit" });

  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setProblem(null);
      const result = await verifyEmailAction(values, next);
      if (result.ok) {
        toast.add({ title: "Email verified", type: "success" });
        if (result.to) router.replace(result.to);
        return;
      }
      const p = result.problem;
      if (p.code === "invalid_code" || p.status === 410) {
        form.setValue("code", "");
        form.setError("code", {
          type: "server",
          message:
            p.status === 410
              ? "This code has expired. Send a new code and enter it within 10 minutes."
              : "That code doesn't match. Check the latest email from us and try again.",
        });
        form.setFocus("code");
        return;
      }
      if (p.status === 429) limit.start(retryAfterSeconds(p));
      setProblem(p);
    }),
  );

  const sendNew = () =>
    startResend(async () => {
      setProblem(null);
      const result = await resendVerificationAction();
      if (result.ok) {
        resend.start(60);
        form.clearErrors("code");
        toast.add({ title: "New code sent", type: "success" });
        return;
      }
      if (result.problem.status === 429) limit.start(retryAfterSeconds(result.problem));
      setProblem(result.problem);
    });

  const blocked = limit.remaining > 0;
  const code = useWatch({ control: form.control, name: "code" });
  const lastAuto = useRef("");
  useEffect(() => {
    // Submits automatically once all six digits are in (once per value).
    if (/^\d{6}$/.test(code ?? "") && code !== lastAuto.current && online && !blocked && !pending) {
      lastAuto.current = code;
      void submit();
    }
  }, [code, online, blocked, pending, submit]);

  return (
    <div className="space-y-6">
      {problem ? (
        problem.status === 429 ? (
          <FormAlert
            title="Too many tries"
            message={blocked ? `Too many tries. Try again in ${minutesText(limit.remaining)}.` : "You can try again now."}
          />
        ) : (
          <FormAlert
            title={isServerProblem(problem) ? "No response" : "We couldn't check the code"}
            message={
              isServerProblem(problem)
                ? "We couldn't check the code because the server didn't respond. Try again."
                : (problem.detail ?? problem.title)
            }
            problem={problem}
          />
        )
      ) : null}
      <form noValidate onSubmit={submit} className="space-y-6">
        <OtpField name="code" control={form.control} label="Verification code" />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between [&>span]:w-full sm:[&>span]:w-auto [&>span>button]:w-full">
          <SubmitButton pending={pending} size="lg" disabled={blocked} disabledReason={online ? undefined : OFFLINE}>
            Verify email
          </SubmitButton>
        </div>
      </form>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <ResendCodeButton
          label="Send a new code"
          waitingLabel="Send a new code in"
          remaining={Math.max(resend.remaining, limit.remaining)}
          pending={resending}
          disabled={!online}
          onClick={sendNew}
        />
        <form noValidate action={differentEmailAction}>
          <Button type="submit" variant="link" className="min-h-11 px-0" disabled={!online}>
            Use a different email
          </Button>
        </form>
      </div>
    </div>
  );
}
