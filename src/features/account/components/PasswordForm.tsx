"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { FieldGroup } from "@/components/ui/field";
import { useOnline } from "@/hooks/use-online";
import { changePasswordAction } from "../actions";
import { passwordSchema, type PasswordValues } from "../schemas";
import { FormAlert } from "@/features/profile-forms";
import { success } from "./toast";

export const SECURITY_OFFLINE = "You're offline. Connect to change your security settings.";
const empty: PasswordValues = { currentPassword: "", newPassword: "", confirmPassword: "" };

export function PasswordForm() {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const form = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema), defaultValues: empty, mode: "onTouched" });

  const onSubmit = (values: PasswordValues) =>
    startTransition(async () => {
      setErrors([]);
      const result = await changePasswordAction(values);
      if (!result.ok) {
        if (result.problem.code === "invalid_password") {
          form.setError("currentPassword", { type: "server", message: "That's not your current password." });
          form.setFocus("currentPassword");
          return;
        }
        setErrors(applyServerErrors(form, result.problem));
        return;
      }
      form.reset(empty);
      success("Password changed. Other devices were signed out.");
      router.refresh();
    });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(onSubmit)}
      className="rounded-card border bg-card p-4 shadow-card sm:p-6 space-y-6"
      aria-labelledby="password-title"
    >
      <h2 id="password-title" className="text-lg font-semibold text-primary">
        Change password
      </h2>
      <FormAlert messages={errors} />
      <fieldset disabled={!online || pending} className="min-w-0">
        <FieldGroup>
          <TextField
            name="currentPassword"
            control={form.control}
            label="Current password"
            type="password"
            autoComplete="current-password"
          />
          <TextField
            name="newPassword"
            control={form.control}
            label="New password"
            type="password"
            autoComplete="new-password"
            description="At least 12 characters. Changing it signs out your other devices."
          />
          <TextField
            name="confirmPassword"
            control={form.control}
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
          />
        </FieldGroup>
      </fieldset>
      <SubmitButton pending={pending} disabledReason={online ? undefined : SECURITY_OFFLINE}>
        Change password
      </SubmitButton>
    </form>
  );
}
