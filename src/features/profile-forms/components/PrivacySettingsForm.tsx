"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SwitchField } from "@/components/forms/fields";
import { RadioCardField } from "@/components/forms/fields-choice";
import { FieldDescription, FieldGroup, FieldLegend, FieldSeparator, FieldSet } from "@/components/ui/field";
import { useOnline } from "@/hooks/use-online";
import { VISIBLE_FIELDS, type ChildrenVisibility, type PrivacySettings } from "@/lib/api/domains/privacy/types";
import { privacySchema, type PrivacyValues } from "../schemas";
import type { FooterState, FormActionResult } from "../types";
import { ChildVisibilityForm } from "./ChildVisibilityForm";
import { AttentionAlert, FormAlert } from "./FormAlert";

const STALE = "Your settings changed on another device. Review them and save again.";

export type PrivacyEtags = { privacy: string; children: string | null };

export type PrivacySettingsFormProps = {
  campId: string;
  privacy: PrivacySettings;
  /** Null for non-guardians: the child section is absent. */
  childrenVisibility: ChildrenVisibility | null;
  /** The feature's own Server Action (My Account saves; onboarding also marks its step complete). */
  action: (campId: string, values: PrivacyValues, etags: PrivacyEtags) => Promise<FormActionResult>;
  /** After a successful save: toast + refresh (account) or go to the next step (onboarding). */
  onSaved: () => void;
  /** The save area; must contain a submit button. */
  footer: (state: FooterState) => ReactNode;
  /** Alert text for non-validation server errors (shown with the request id). Without it the problem's own text shows. */
  serverErrorText?: string;
};

/**
 * ACC-02 / ONB-02: directory listing, visible fields, message policy and (guardians) children's visibility, saved
 * together with If-Match. A 412 refetches and shows "changed on another device"; offline disables the form.
 */
export function PrivacySettingsForm(props: PrivacySettingsFormProps) {
  const [stale, setStale] = useState(false);
  // Remount with fresh defaults whenever the server sends new etags (after a save or a 412 refetch).
  const key = `${props.privacy.etag}|${props.childrenVisibility?.etag ?? ""}`;
  return (
    <div className="space-y-6">
      {stale ? <AttentionAlert>{STALE}</AttentionAlert> : null}
      <Inner key={key} {...props} onStale={() => setStale(true)} onFresh={() => setStale(false)} />
    </div>
  );
}

function Inner({
  campId,
  privacy,
  childrenVisibility,
  action,
  onSaved,
  footer,
  serverErrorText,
  onStale,
  onFresh,
}: PrivacySettingsFormProps & { onStale: () => void; onFresh: () => void }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [alert, setAlert] = useState<{ messages: string[]; requestId?: string }>({ messages: [] });
  const form = useForm<PrivacyValues>({
    resolver: zodResolver(privacySchema),
    defaultValues: {
      directory: privacy.directory,
      fields: privacy.fields,
      messageAudience: privacy.messageAudience,
      children: (childrenVisibility?.children ?? []).map(({ childId, showName, showAge }) => ({ childId, showName, showAge })),
    },
  });
  const directory = useWatch({ control: form.control, name: "directory" });

  const onSubmit = (values: PrivacyValues) =>
    startTransition(async () => {
      setAlert({ messages: [] });
      const result = await action(campId, values, {
        privacy: privacy.etag,
        children: childrenVisibility ? childrenVisibility.etag : null,
      });
      if (!result.ok) {
        const p = result.problem;
        if (p.status === 412) {
          onStale();
          router.refresh();
          return;
        }
        if (p.status !== 422 && serverErrorText) setAlert({ messages: [serverErrorText], requestId: p.requestId });
        else setAlert({ messages: applyServerErrors(form, p) });
        return;
      }
      onFresh();
      onSaved();
    });

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
      <FormAlert messages={alert.messages} requestId={alert.requestId} />
      <fieldset disabled={!online || pending} className="min-w-0 space-y-8">
        <RadioCardField
          name="directory"
          control={form.control}
          label="Directory"
          options={[
            { value: "listed", title: "Listed", description: "Verified residents can find you in the directory." },
            { value: "hidden", title: "Hidden", description: "Only admins and people you message can see you." },
          ]}
        />
        {directory === "listed" ? (
          <FieldSet>
            <FieldLegend>What others see</FieldLegend>
            <FieldDescription>Your name is always shown when you&apos;re listed.</FieldDescription>
            <FieldGroup className="gap-3 rounded-card border bg-card p-4 shadow-card">
              {VISIBLE_FIELDS.map((f) => (
                <SwitchField key={f.key} name={`fields.${f.key}`} control={form.control} label={f.label} />
              ))}
            </FieldGroup>
          </FieldSet>
        ) : null}
        <RadioCardField
          name="messageAudience"
          control={form.control}
          label="Who can message me"
          description="Camp admins and coordinators acting for the camp can always message you."
          options={[
            { value: "everyone", title: "Any verified resident" },
            { value: "groups", title: "People in my groups and committees" },
            { value: "admins", title: "Only camp admins and coordinators" },
          ]}
        />
        {childrenVisibility ? (
          <>
            <FieldSeparator />
            <ChildVisibilityForm control={form.control} items={childrenVisibility.children} />
          </>
        ) : null}
      </fieldset>
      {footer({ pending, online })}
    </form>
  );
}
