"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { FieldError } from "@/components/ui/field";
import { useOnline } from "@/hooks/use-online";
import type { Interest } from "@/lib/api/domains/interests/types";
import { interestsSchema, type InterestsValues } from "../schemas";
import type { FooterState, FormActionResult } from "../types";
import { InterestPicker } from "./InterestPicker";
import { AttentionAlert, FormAlert } from "./FormAlert";

const REMOVED = "Some interests were removed by your camp. Check your choices and save again.";

export type InterestsFormProps = {
  campId: string;
  catalog: Interest[];
  selected: string[];
  /** The feature's own Server Action; may return the saved selection. */
  action: (campId: string, values: InterestsValues) => Promise<FormActionResult<string[] | null>>;
  /** After a successful save: toast + refresh (account) or go to the next step (onboarding). */
  onSaved: () => void;
  /** The save area; must contain a submit button. */
  footer: (state: FooterState) => ReactNode;
  /** Another action in the footer is running (onboarding's Skip): the picker is disabled meanwhile. */
  busy?: boolean;
};

/**
 * ACC-03 / ONB-03 interests form. 422 `unknown_interest` drops the removed ids, refetches and shows the amber
 * notice; the 30-interest limit shows as a FieldError under the picker.
 */
export function InterestsForm({ campId, catalog, selected, action, onSaved, footer, busy = false }: InterestsFormProps) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [removed, setRemoved] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const form = useForm<InterestsValues>({ resolver: zodResolver(interestsSchema), defaultValues: { interests: selected } });

  const onSubmit = (values: InterestsValues) =>
    startTransition(async () => {
      setErrors([]);
      const result = await action(campId, values);
      if (!result.ok) {
        const codes = result.problem.errors?.map((e) => e.code) ?? [];
        if (codes.includes("unknown_interest")) {
          const known = new Set(catalog.map((i) => i.id));
          form.setValue(
            "interests",
            values.interests.filter((id) => known.has(id)),
          );
          setRemoved(true);
          router.refresh();
          return;
        }
        const tooMany = result.problem.errors?.find((e) => e.field === "interests");
        if (tooMany) form.setError("interests", { type: "server", message: tooMany.message });
        else setErrors([result.problem.detail ?? result.problem.title]);
        return;
      }
      setRemoved(false);
      form.reset({ interests: result.data ?? values.interests });
      onSaved();
    });

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      {removed ? <AttentionAlert>{REMOVED}</AttentionAlert> : null}
      <FormAlert messages={errors} />
      <Controller
        name="interests"
        control={form.control}
        render={({ field, fieldState }) => (
          <div className="space-y-3">
            <InterestPicker
              catalog={catalog}
              value={field.value}
              onChange={field.onChange}
              invalid={fieldState.invalid}
              disabled={pending || busy}
            />
            {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
          </div>
        )}
      />
      {footer({ pending, online })}
    </form>
  );
}
