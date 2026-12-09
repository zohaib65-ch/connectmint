"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeftIcon, CheckCircle2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm, type Control } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { HouseNumberField } from "@/components/forms/fields-more";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { EnrollmentCheck } from "@/lib/api/domains/onboarding/types";
import type { Problem } from "@/lib/api/problem";
import { checkCodeAction, redeemCodeAction } from "../actions";
import { useCooldown } from "../hooks/use-cooldown";
import { isServerProblem, minutesText, retryAfterSeconds } from "../lib/problems";
import { codeSchema, houseSchema, type CodeValues, type HouseValues } from "../schemas";
import { AuthCard } from "./AuthCard";
import { CampAvatar } from "./CampAvatar";
import { RegisterForm } from "./RegisterForm";
import { FormAlert } from "./ServerAlert";

const STORAGE_KEY = "cm_join_code";
const MAX_AGE = 30 * 60_000;
const OFFLINE = "You're offline. Connect to join your community.";
const linkClass = "text-primary underline underline-offset-4";

/** Rule 5: the code is kept in sessionStorage for at most 30 minutes while the visitor signs in or registers. */
function readStoredCode(): string | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { code, savedAt } = JSON.parse(raw) as { code?: string; savedAt?: number };
    if (!code || !savedAt || Date.now() - savedAt > MAX_AGE) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return code;
  } catch {
    return null;
  }
}
function storeCode(code: string | null) {
  try {
    if (code) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ code, savedAt: Date.now() }));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage blocked: the visitor types the code again
  }
}

type Checked = { code: string; check: EnrollmentCheck };

/** AUTH-05: code check, camp preview, then house number (signed in) or account creation (signed out). */
export function EnrollmentCodeForm({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const online = useOnline();
  const [checking, startCheck] = useTransition();
  const [joining, startJoin] = useTransition();
  const [checked, setChecked] = useState<Checked | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [requested, setRequested] = useState<string | null>(null);
  const cooldown = useCooldown();
  const started = useRef(false);
  const codeForm = useForm<CodeValues>({ resolver: zodResolver(codeSchema), defaultValues: { code: "" }, mode: "onTouched" });
  const houseForm = useForm<HouseValues>({ resolver: zodResolver(houseSchema), defaultValues: { houseNumber: "" }, mode: "onTouched" });

  const check = (values: CodeValues) =>
    startCheck(async () => {
      setProblem(null);
      const code = values.code.trim().toUpperCase();
      const result = await checkCodeAction({ code });
      if (result.ok && result.data) {
        setChecked({ code, check: result.data });
        if (!signedIn) storeCode(code);
        return;
      }
      if (result.ok) return;
      if (result.problem.status === 429) {
        cooldown.start(retryAfterSeconds(result.problem));
        setProblem(result.problem);
      } else if (result.problem.errors?.length) {
        applyServerErrors(codeForm, result.problem);
      } else setProblem(result.problem);
    });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = new URLSearchParams(window.location.hash.slice(1)).get("code");
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    const code = hash ?? readStoredCode();
    if (code) {
      codeForm.setValue("code", code.toUpperCase());
      void codeForm.handleSubmit(check)();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const join = houseForm.handleSubmit((values) =>
    startJoin(async () => {
      if (!checked) return;
      setProblem(null);
      const result = await redeemCodeAction(checked.code, values);
      if (result.ok && result.data) {
        storeCode(null);
        if (result.data.status === "active") {
          toast.add({ title: `Welcome to ${result.data.campName}`, type: "success" });
          if (result.to) router.replace(result.to);
        } else setRequested(result.data.campName);
        return;
      }
      if (result.ok) return;
      const houseErrors = result.problem.errors?.filter((e) => e.field === "houseNumber");
      if (houseErrors?.length) applyServerErrors(houseForm, result.problem);
      else setProblem(result.problem);
    }),
  );

  if (requested)
    return (
      <AuthCard title="Request sent" wide>
        <div className="flex gap-3" aria-live="polite">
          <CheckCircle2Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
          <p>Request sent to {requested}. An admin will verify your household, and we&apos;ll email you when you can open the community.</p>
        </div>
        <ButtonLink href="/communities" className="w-full">
          Go to my communities
        </ButtonLink>
      </AuthCard>
    );

  const campName = checked?.check.camp.name ?? "";

  return (
    <AuthCard
      title="Join your community"
      description="Enter the enrollment code from your camp. You'll find it on a notice or QR code from your camp admin."
      wide
    >
      {problem ? <JoinProblem problem={problem} remaining={cooldown.remaining} campName={campName} /> : null}

      {checked ? (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>
            Code <span className="font-medium tabular">{checked.code}</span>
          </span>
          <Button
            type="button"
            variant="link"
            className="min-h-11 px-0"
            onClick={() => {
              setChecked(null);
              setProblem(null);
              storeCode(null);
            }}
          >
            Change<span className="sr-only"> code</span>
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={codeForm.handleSubmit(check)} className="space-y-4">
          <CodeInput control={codeForm.control} />
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/login" variant="ghost" className="min-h-11">
              <ArrowLeftIcon aria-hidden />
              Back to login
            </ButtonLink>
            <span className="flex-1" />
            <SubmitButton pending={checking} disabled={cooldown.remaining > 0} disabledReason={online ? undefined : OFFLINE}>
              Check code
            </SubmitButton>
          </div>
          {checking ? (
            <div role="status" aria-label="Checking the code" className="flex items-center gap-3">
              <Skeleton className="size-12 rounded-control" />
              <Skeleton className="h-5 w-40" />
            </div>
          ) : null}
        </form>
      )}

      {checked ? (
        <>
          <div className="flex items-center gap-3 rounded-card border bg-muted/40 p-4">
            <CampAvatar camp={checked.check.camp} />
            <div>
              <p className="font-heading text-lg font-semibold">{campName}</p>
              {checked.check.requiresApproval ? (
                <p className="text-sm text-muted-foreground">Admins at {campName} verify each new household.</p>
              ) : null}
            </div>
          </div>
          {signedIn ? (
            <form noValidate onSubmit={join} className="space-y-6">
              <HouseNumberField name="houseNumber" control={houseForm.control} label="House number" />
              <div className="[&>span]:flex [&>span]:w-full [&_button]:w-full">
                <SubmitButton pending={joining} size="lg" disabledReason={online ? undefined : OFFLINE}>
                  Join {campName}
                </SubmitButton>
              </div>
            </form>
          ) : (
            <>
              <Separator />
              <div className="space-y-4">
                <h2 className="text-lg">Create your account to join</h2>
                <p className="text-sm text-muted-foreground">
                  After you verify your email, you&apos;ll enter your house number to finish joining.
                </p>
                <RegisterForm mode={{ kind: "register", next: "/join", offlineReason: OFFLINE }} />
                <p className="text-sm">
                  Already have an account?{" "}
                  <Link href="/login?next=%2Fjoin" className={linkClass}>
                    Sign in
                  </Link>
                </p>
              </div>
            </>
          )}
        </>
      ) : null}
    </AuthCard>
  );
}

function CodeInput({ control }: { control: Control<CodeValues> }) {
  return (
    <Controller
      name="code"
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor="code">Enrollment code</FieldLabel>
          <Input
            placeholder="Enter your code"
            {...field}
            onChange={(e) => field.onChange(e.target.value.toUpperCase())}
            id="code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={fieldState.invalid}
            className="text-base uppercase tabular md:text-sm"
          />
          <FieldDescription>Letters, numbers and hyphens, as printed on the notice.</FieldDescription>
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

function JoinProblem({ problem, remaining, campName }: { problem: Problem; remaining: number; campName: string }) {
  if (problem.status === 429)
    return (
      <FormAlert
        title="Too many tries"
        message={remaining > 0 ? `Too many tries. Try again in ${minutesText(remaining)}.` : "You can try again now."}
      />
    );
  if (problem.code === "already_member")
    return (
      <FormAlert title="Already a member" message={`You're already a member of ${campName}.`}>
        <ButtonLink href="/communities" variant="outline" size="sm">
          Open community
        </ButtonLink>
      </FormAlert>
    );
  if (isServerProblem(problem))
    return (
      <FormAlert title="No response" message="We couldn't check the code because the server didn't respond. Try again." problem={problem} />
    );
  return <FormAlert title="We couldn't use this code" message={problem.detail ?? problem.title} problem={problem} />;
}
