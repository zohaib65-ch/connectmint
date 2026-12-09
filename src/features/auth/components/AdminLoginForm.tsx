"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRoundIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { useOnline } from "@/hooks/use-online";
import { adminSignInAction } from "../actions";
import { ADMIN_LOGINS, type AdminPortal } from "../lib/admin-login";
import { signInSchema, type SignInValues } from "../schemas";
import { PasswordField } from "./PasswordField";
import { FormAlert } from "./ServerAlert";

/** Admin portals: email + password for one fixed account. No sign-up or reset links. */
export function AdminLoginForm({ portal }: { portal: AdminPortal }) {
  const ADMIN_LOGIN = ADMIN_LOGINS[portal];
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "", remember: false },
    mode: "onTouched",
  });

  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setError(null);
      const r = await adminSignInAction(portal, values);
      if (r.ok) {
        if (r.to) router.replace(r.to);
        return;
      }
      if (r.problem.status === 422) {
        const rest = applyServerErrors(form, r.problem);
        if (rest.length) setError(rest.join(" "));
      } else setError(r.problem.detail ?? "We couldn't sign you in. Try again.");
    }),
  );

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      {error ? <FormAlert title="We couldn't sign you in" message={error} /> : null}
      <div className="flex items-start gap-3 rounded-card border bg-accent/40 p-3 text-sm">
        <KeyRoundIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-medium">{ADMIN_LOGIN.label}</p>
          <p className="truncate text-muted-foreground">{ADMIN_LOGIN.email}</p>
          <p className="text-muted-foreground">
            Password: <span className="tabular text-foreground">{ADMIN_LOGIN.password}</span>
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            form.setValue("email", ADMIN_LOGIN.email, { shouldValidate: true });
            form.setValue("password", ADMIN_LOGIN.password, { shouldValidate: true });
          }}
        >
          Fill in
        </Button>
      </div>
      <FieldGroup>
        <TextField name="email" control={form.control} label="Admin email" type="email" autoComplete="username" inputMode="email" />
        <PasswordField name="password" control={form.control} label="Password" autoComplete="current-password" />
      </FieldGroup>
      <div className="[&>span]:flex [&>span]:w-full [&_button]:w-full">
        <SubmitButton pending={pending} size="lg" disabledReason={online ? undefined : "You're offline. Connect to sign in."}>
          Sign in as admin
        </SubmitButton>
      </div>
    </form>
  );
}
