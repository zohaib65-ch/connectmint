"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { CheckboxField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { FieldGroup } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import { acceptInvitationAction, registerAction } from "../actions";
import { isServerProblem } from "../lib/problems";
import { inviteRegisterSchema, registerSchema, type RegisterValues } from "../schemas";
import { PasswordField } from "./PasswordField";
import { FormAlert } from "./ServerAlert";

const HINT = "Use at least 12 characters. A short phrase is easier to remember.";

export type RegisterMode =
  { kind: "register"; next: string; submitLabel?: string; offlineReason?: string } | { kind: "invite"; token: string; campName: string };

/** Name, email, password and terms. AUTH-06, inline on AUTH-05, and without the email field on AUTH-04. */
export function RegisterForm({ mode }: { mode: RegisterMode }) {
  const router = useRouter();
  const online = useOnline();
  const invite = mode.kind === "invite";
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  const form = useForm<RegisterValues>({
    resolver: zodResolver(invite ? inviteRegisterSchema : registerSchema) as unknown as Resolver<RegisterValues>,
    defaultValues: { name: "", email: "", password: "", acceptTerms: false },
    mode: "onTouched",
  });

  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setProblem(null);
      setExtra([]);
      const result = invite
        ? await acceptInvitationAction(mode.token, { name: values.name, password: values.password, acceptTerms: values.acceptTerms })
        : await registerAction(values, mode.next);
      if (result.ok) {
        if (invite) toast.add({ title: `Welcome to ${mode.campName}`, type: "success" });
        if (result.to) router.replace(result.to);
        return;
      }
      if (result.problem.errors?.length) setExtra(applyServerErrors(form, result.problem));
      else setProblem(result.problem);
    }),
  );

  const emailTaken = form.formState.errors.email?.type === "server";
  const offline = invite
    ? "You're offline. Connect to accept your invitation."
    : (mode.offlineReason ?? "You're offline. Connect to create your account.");
  const label = invite ? "Create account and join" : (mode.submitLabel ?? "Create account");

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      {problem?.code === "account_exists" ? (
        <FormAlert
          title="You already have an account"
          message="You already have a ConnectMint account with this email. Sign in to accept the invitation."
        >
          <ButtonLink href={`/login?next=${encodeURIComponent(`/invite/${invite ? mode.token : ""}`)}`} variant="outline" size="sm">
            Sign in
          </ButtonLink>
        </FormAlert>
      ) : problem ? (
        <FormAlert
          title={isServerProblem(problem) ? "No response" : "We couldn't create your account"}
          message={
            isServerProblem(problem)
              ? "We couldn't create your account because the server didn't respond. Try again."
              : (problem.detail ?? problem.title)
          }
          problem={problem}
        />
      ) : null}
      {extra.length ? <FormAlert title="We couldn't create your account" message={extra.join(" ")} /> : null}
      <FieldGroup>
        <TextField name="name" control={form.control} label="Full name" autoComplete="name" />
        {invite ? null : (
          <TextField
            name="email"
            control={form.control}
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            description={
              emailTaken ? (
                <Link href="/login" className="text-[var(--spruce)] underline underline-offset-4">
                  Sign in instead
                </Link>
              ) : undefined
            }
          />
        )}
        <PasswordField name="password" control={form.control} label="Password" autoComplete="new-password" description={HINT} />
        <CheckboxField name="acceptTerms" control={form.control} label="I agree to the Terms of Service and Privacy Policy" />
      </FieldGroup>
      <div className="[&>span]:flex [&>span]:w-full [&_button]:w-full">
        <SubmitButton pending={pending} size="lg" disabledReason={online ? undefined : offline}>
          {label}
        </SubmitButton>
      </div>
    </form>
  );
}
