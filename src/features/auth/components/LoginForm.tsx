"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm, type Control } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SwitchField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { KeyRoundIcon } from "lucide-react";
import { DEMO_PASSWORD_HINT, RESIDENT_LOGINS } from "../lib/admin-login";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import { signInAction } from "../actions";
import { useCooldown } from "../hooks/use-cooldown";
import { safeClientNext } from "../lib/client-next";
import { isServerProblem, minutesText, retryAfterSeconds } from "../lib/problems";
import { signInSchema, type SignInValues } from "../schemas";
import { PasswordField } from "./PasswordField";
import { FormAlert } from "./ServerAlert";

const linkClass = "text-primary underline underline-offset-4";

/** Auth routes that set `next` themselves; any other `next` came from a redirect after the session ended. */
const OWN_NEXT = ["/invite/", "/join", "/verify", "/communities"];

export function LoginForm({ demo = false }: { demo?: boolean }) {
  const router = useRouter();
  const next = safeClientNext(useSearchParams().get("next"));
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  const cooldown = useCooldown();
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "", remember: false },
    mode: "onTouched",
  });

  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setProblem(null);
      setExtra([]);
      const result = await signInAction(values, next);
      if (result.ok) {
        if (result.to) router.replace(result.to);
        return;
      }
      if (result.problem.status === 429) cooldown.start(retryAfterSeconds(result.problem));
      if (result.problem.status === 422) setExtra(applyServerErrors(form, result.problem));
      else setProblem(result.problem);
    }),
  );

  const sessionEnded = next && !OWN_NEXT.some((p) => next.startsWith(p));
  const blocked = !online ? "You're offline. Connect to the internet to sign in." : undefined;

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      {sessionEnded ? (
        <Alert>
          <AlertDescription className="text-foreground">Your session ended. Sign in to continue.</AlertDescription>
        </Alert>
      ) : null}
      {problem ? <SignInProblem problem={problem} remaining={cooldown.remaining} onRetry={submit} /> : null}
      {extra.length ? <FormAlert title="We couldn't sign you in" message={extra.join(" ")} /> : null}
      {demo ? (
        <div className="rounded-card border bg-accent/40 p-3 text-sm">
          <p className="mb-2 flex items-center gap-2 font-medium">
            <KeyRoundIcon aria-hidden className="size-4 text-primary" />
            Demo accounts
          </p>
          <p className="mb-2 text-xs text-muted-foreground">Tap a role to fill in its email and password. Camp admin password: stephanie-admin.</p>
          <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1">
            {RESIDENT_LOGINS.map((acc) => (
              <Button
                key={acc.role}
                type="button"
                variant="outline"
                size="sm"
                title={acc.email}
                className="justify-start bg-card"
                onClick={() => {
                  form.setValue("email", acc.email, { shouldValidate: true });
                  form.setValue("password", "password" in acc ? acc.password : DEMO_PASSWORD_HINT, { shouldValidate: true });
                }}
              >
                <span className="truncate">{acc.role}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      <FieldGroup>
        <TextField name="email" control={form.control} label="Email" type="email" autoComplete="username" inputMode="email" />
        <PasswordFieldWithLink control={form.control} />
        <SwitchField name="remember" control={form.control} label="Keep me signed in on this device" />
      </FieldGroup>
      <div className="[&>span]:flex [&>span]:w-full [&_button]:w-full">
        <SubmitButton pending={pending} size="lg" disabled={cooldown.remaining > 0} disabledReason={blocked}>
          Sign in
        </SubmitButton>
      </div>
      <ul className="space-y-2 text-sm">
        <li>
          Have an enrollment code?{" "}
          <Link href="/join" className={linkClass}>
            Join your community
          </Link>
        </li>
        <li>
          Setting up a camp?{" "}
          <Link href="/register" className={linkClass}>
            Create an account
          </Link>
        </li>
        <li className="text-muted-foreground">Invited by your camp? Open the link in your invitation email.</li>
      </ul>
    </form>
  );
}

function PasswordFieldWithLink({ control }: { control: Control<SignInValues> }) {
  return (
    <PasswordField
      name="password"
      control={control}
      label="Password"
      autoComplete="current-password"
      labelAside={
        <Link href="/forgot-password" className={`text-sm ${linkClass}`}>
          Forgot password?
        </Link>
      }
    />
  );
}

function SignInProblem({ problem, remaining, onRetry }: { problem: Problem; remaining: number; onRetry: () => void }) {
  if (problem.status === 429)
    return (
      <FormAlert
        title="Too many attempts"
        message={remaining > 0 ? `Too many attempts. Try again in ${minutesText(remaining)}.` : "You can try again now."}
      />
    );
  if (problem.status === 423)
    return (
      <FormAlert title="Account locked" message={problem.detail}>
        <Link href="/forgot-password" className={linkClass}>
          Reset password
        </Link>
      </FormAlert>
    );
  if (isServerProblem(problem))
    return (
      <FormAlert
        title="No response"
        message="We couldn't sign you in because the server didn't respond. Try again in a moment."
        problem={problem}
      >
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </FormAlert>
    );
  return (
    <FormAlert
      title="We couldn't sign you in"
      message="That email and password don't match. Check them and try again, or reset your password."
    />
  );
}
