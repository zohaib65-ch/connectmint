"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import { checkResetTokenAction, resetPasswordAction } from "../actions";
import { isServerProblem } from "../lib/problems";
import { resetSchema, type ResetValues } from "../schemas";
import { AuthCard } from "./AuthCard";
import { PasswordField } from "./PasswordField";
import { FormAlert } from "./ServerAlert";

type Phase =
  | { kind: "checking" }
  | { kind: "missing" }
  | { kind: "invalid"; reason: "expired" | "used" | "invalid" }
  | { kind: "error"; problem: Problem }
  | { kind: "ready" };

const invalidCopy = {
  expired: { title: "This reset link has expired", body: "Ask for a new one and use it within the time shown in the email." },
  used: { title: "This reset link was already used", body: "If that wasn't you, reset your password again." },
  invalid: { title: "This reset link isn't valid", body: "Check you opened the full link from your email." },
};

function reasonFor(problem: Problem): "expired" | "used" | "invalid" | null {
  if (problem.status === 410) return "expired";
  if (problem.status === 409) return "used";
  if (problem.status === 404) return "invalid";
  return null;
}

const HINT = "Use at least 12 characters. A short phrase is easier to remember.";

/** AUTH-03. The token is read once, removed from the address bar (rule 4) and kept in memory only. */
export function ResetPasswordForm() {
  const router = useRouter();
  const online = useOnline();
  const started = useRef(false);
  const [token, setToken] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const [submitProblem, setSubmitProblem] = useState<Problem | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirm: "" },
    mode: "onTouched",
  });

  const check = (value: string) =>
    startTransition(async () => {
      setPhase({ kind: "checking" });
      const result = await checkResetTokenAction(value);
      if (result.ok) return setPhase({ kind: "ready" });
      const reason = reasonFor(result.problem);
      setPhase(reason ? { kind: "invalid", reason } : { kind: "error", problem: result.problem });
    });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    const value = url.searchParams.get("token") ?? "";
    if (url.searchParams.has("token")) {
      url.searchParams.delete("token");
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
    void Promise.resolve().then(() => {
      setToken(value);
      if (!value) setPhase({ kind: "missing" });
      else check(value);
    });
  }, []);

  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setSubmitProblem(null);
      const result = await resetPasswordAction(token, values.password);
      if (result.ok) {
        toast.add({ title: "Password reset. Sign in with your new password.", type: "success" });
        router.replace("/login");
        return;
      }
      const reason = reasonFor(result.problem);
      if (reason) return setPhase({ kind: "invalid", reason });
      const fieldError = result.problem.errors?.find((e) => e.field === "password");
      if (fieldError) {
        form.setError("password", { type: "server", message: fieldError.message });
        form.setFocus("password");
      } else setSubmitProblem(result.problem);
    }),
  );

  if (phase.kind === "checking")
    return (
      <div
        role="status"
        aria-label="Checking your reset link"
        className="w-full space-y-6 rounded-card border bg-card p-4 md:p-6 lg:max-w-[400px] shadow-card"
      >
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );

  if (phase.kind === "missing" || phase.kind === "invalid") {
    const copy =
      phase.kind === "missing"
        ? {
            title: "Open the link from your email",
            body: "This page needs the link from your reset email. Ask for a new link if you can't find it.",
          }
        : invalidCopy[phase.reason];
    return (
      <div className="w-full lg:max-w-[400px]">
        <h1 className="sr-only">Reset password</h1>
        <EmptyState
          icon={LinkIcon}
          title={copy.title}
          description={copy.body}
          action={<ButtonLink href="/forgot-password">Send a new link</ButtonLink>}
        />
      </div>
    );
  }

  if (phase.kind === "error")
    return (
      <AuthCard title="Choose a new password">
        <FormAlert
          title="No response"
          message="We couldn't check your reset link because the server didn't respond. Try again."
          problem={phase.problem}
        >
          <Button type="button" variant="outline" size="sm" onClick={() => check(token)}>
            Try again
          </Button>
        </FormAlert>
      </AuthCard>
    );

  return (
    <AuthCard title="Choose a new password">
      <form noValidate onSubmit={submit} className="space-y-6">
        {submitProblem ? (
          <FormAlert
            title="No response"
            message={
              isServerProblem(submitProblem)
                ? "We couldn't reset your password because the server didn't respond. Try again."
                : (submitProblem.detail ?? submitProblem.title)
            }
            problem={submitProblem}
          />
        ) : null}
        <FieldGroup>
          <PasswordField name="password" control={form.control} label="New password" autoComplete="new-password" description={HINT} />
          <PasswordField name="confirm" control={form.control} label="Confirm new password" autoComplete="new-password" />
        </FieldGroup>
        <div className="[&>span]:flex [&>span]:w-full [&_button]:w-full">
          <SubmitButton pending={pending} size="lg" disabledReason={online ? undefined : "You're offline. Connect to reset your password."}>
            Reset password
          </SubmitButton>
        </div>
      </form>
    </AuthCard>
  );
}
