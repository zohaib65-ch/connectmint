"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { TextareaField, TextField } from "@/components/forms/fields";
import { FileField } from "@/components/forms/fields-more";
import { SubmitButton } from "@/components/forms/SubmitButton";
import type { UploadedFile } from "@/components/forms/file-validation";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { useOnline } from "@/hooks/use-online";
import type { Recipient } from "@/lib/api/domains/messaging/types";
import { makeUploader } from "@/lib/uploads/upload";
import { createConversationAction } from "../actions";
import { newKey } from "../adapters";
import { newMessageSchema } from "../schemas";
import { RecipientPicker } from "./RecipientPicker";

type FormValues = { to: Recipient[]; title: string; body: string; files: UploadedFile[] };

const FILE_ACCEPT = ["image/*", "video/*", "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/plain"];

/** MSG-03: start a direct or group conversation with people the user may message. */
export function NewMessageForm({ campId, base, prefill }: { campId: string; base: string; prefill?: Recipient | null }) {
  const router = useRouter();
  const online = useOnline();
  const [key] = useState(newKey);
  const [serverError, setServerError] = useState<string | null>(null);
  const [invalidIds, setInvalidIds] = useState<string[]>([]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const form = useForm<FormValues>({ defaultValues: { to: prefill?.available ? [prefill] : [], title: "", body: "", files: [] } });
  const to = useWatch({ control: form.control, name: "to" });
  const files = useWatch({ control: form.control, name: "files" });
  const existing = to.length === 1 ? to[0]?.existingConversationId : undefined;

  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    const attachments = values.files.filter((f) => f.status === "done" && f.uploadId).map((f) => ({ uploadId: f.uploadId!, name: f.name, contentType: f.type, size: f.size }));
    const parsed = newMessageSchema.safeParse({ to: values.to.map((r) => r.id), title: values.title || undefined, body: values.body, attachments });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) form.setError((issue.path[0] === "to" ? "to" : issue.path[0] === "title" ? "title" : "body") as keyof FormValues, { message: issue.message });
      return;
    }
    const r = await createConversationAction({ campId, idempotencyKey: key, values: parsed.data });
    if (!r.ok) {
      if (r.problem.status === 403) {
        setInvalidIds(((r.problem.current as { ids?: string[] } | undefined)?.ids) ?? []);
        form.setError("to", { message: r.problem.detail ?? "Some people can't receive messages from you. Remove them to continue." });
      } else if (r.problem.status === 409) form.setError("to", { message: "Group conversations can have up to 50 people." });
      else setServerError("We couldn't send your message. Your text is still here. Try again.");
      return;
    }
    router.push(`${base}/${r.data.conversationId}`);
  });

  const dirty = Boolean(form.getValues("body")) || files.length > 0;

  return (
    <div className="mx-auto w-full max-w-[640px] p-4">
      <OfflineBanner message="You're offline. Connect to start a new conversation. You can still reply in conversations you already have." />
      <form noValidate onSubmit={submit} className="space-y-5 pb-24 sm:pb-0">
        <h1 className="text-xl">New message</h1>
        {serverError ? (
          <Alert variant="destructive">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}
        <fieldset disabled={!online} className="space-y-5">
          <FieldGroup>
            <Controller
              name="to"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="to">To</FieldLabel>
                  <RecipientPicker
                    campId={campId}
                    id="to"
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      setInvalidIds((ids) => ids.filter((i) => v.some((x) => x.id === i)));
                      form.clearErrors("to");
                    }}
                    invalidIds={invalidIds}
                    invalid={fieldState.invalid}
                    disabled={!online}
                  />
                  <FieldDescription>People only appear if they accept messages from you.</FieldDescription>
                  {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
                </Field>
              )}
            />
            {existing && to[0] ? (
              <Alert>
                <AlertDescription>You already have a conversation with {to[0].name}. Your message will go there.</AlertDescription>
              </Alert>
            ) : null}
            {to.length >= 2 ? <TextField name="title" control={form.control} label="Conversation name (optional)" /> : null}
            <TextareaField name="body" control={form.control} label="Message" rows={5} />
            <FileField
              name="files"
              control={form.control}
              label="Attachments"
              description="Up to 10 files, 25 MB each."
              accept={FILE_ACCEPT}
              maxSizeBytes={25 * 1024 * 1024}
              maxFiles={10}
              uploader={makeUploader(campId, "chat_media")}
            />
          </FieldGroup>
        </fieldset>
        <div className="fixed inset-x-0 bottom-0 z-10 flex gap-2 border-t bg-card p-4 sm:static sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
          <Button type="button" variant="outline" className="h-11" onClick={() => (dirty ? setConfirmCancel(true) : router.push(base))}>
            Cancel
          </Button>
          <SubmitButton type="submit" className="h-11 flex-1 sm:flex-none" pending={form.formState.isSubmitting} disabled={!online || files.some((f) => f.status === "uploading")}>
            Send message
          </SubmitButton>
        </div>
      </form>
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Discard this message?"
        description="What you've typed will be lost."
        confirmLabel="Discard"
        tone="destructive"
        onConfirm={() => router.push(base)}
      />
    </div>
  );
}
