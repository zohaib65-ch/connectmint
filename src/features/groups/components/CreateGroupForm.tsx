"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { CheckCircle2Icon } from "lucide-react";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { RadioCardField } from "@/components/forms/fields-choice";
import { FileField } from "@/components/forms/fields-more";
import type { UploadedFile } from "@/components/forms/file-validation";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { QrCodeCard } from "@/components/shared/media/QrCodeCard";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { useOnline } from "@/hooks/use-online";
import type { CreateGroupResult, GroupCategory } from "@/lib/api/domains/groups/types";
import type { Recipient } from "@/lib/api/domains/messaging/types";
import { makeUploader } from "@/lib/uploads/upload";
import { RecipientPicker } from "../../messaging/components/RecipientPicker";
import { newKey } from "../../messaging/adapters";
import { createGroupAction } from "../actions";
import { GROUP_LIMITS_NOTE, visibilityOptions } from "../labels";
import { createGroupSchema } from "../schemas";
import { GroupAvatar } from "./GroupBits";

type FormValues = {
  name: string;
  description: string;
  avatar: UploadedFile[];
  categoryId: string;
  visibility: "public" | "private" | "invite_only";
  inviteLink: boolean;
  invitees: Recipient[];
};

/** GRP-02: create a group instantly. No approval step; the creator becomes its first admin. */
export function CreateGroupForm({ campId, base, categories }: { campId: string; base: string; categories: GroupCategory[] }) {
  const router = useRouter();
  const online = useOnline();
  const [key] = useState(newKey);
  const [limited, setLimited] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreateGroupResult | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const form = useForm<FormValues>({
    defaultValues: { name: "", description: "", avatar: [], categoryId: "", visibility: "public", inviteLink: true, invitees: [] },
  });
  const avatar = useWatch({ control: form.control, name: "avatar" });
  const visibility = useWatch({ control: form.control, name: "visibility" });
  const watchedName = useWatch({ control: form.control, name: "name" });
  const watchedCategory = useWatch({ control: form.control, name: "categoryId" });
  const groupsBase = `${base}/groups`;

  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    const parsed = createGroupSchema.safeParse({
      name: values.name,
      description: values.description || undefined,
      avatarUploadId: values.avatar.find((f) => f.status === "done")?.uploadId,
      categoryId: values.categoryId,
      visibility: values.visibility,
      inviteLink: values.inviteLink,
      inviteeIds: values.invitees.map((r) => r.id),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] === "inviteeIds" ? "invitees" : (issue.path[0] as keyof FormValues);
        form.setError(field, { message: issue.message });
      }
      return;
    }
    const r = await createGroupAction({ campId, idempotencyKey: key, values: parsed.data });
    if (!r.ok) {
      const p = r.problem;
      if (p.status === 429) setLimited(p.detail ?? "You've created several groups recently. Try again later.");
      else if (p.status === 422 && p.errors?.length)
        for (const e of p.errors) form.setError((e.field === "name" ? "name" : "description") as keyof FormValues, { message: e.message });
      else if (p.status === 403) setServerError(p.detail ?? "You can't create groups right now.");
      else setServerError("We couldn't create the group. Your details are still here. Try again.");
      return;
    }
    setCreated(r.data);
  });

  if (created) {
    const link = created.inviteUrl
      ? typeof window !== "undefined"
        ? `${window.location.origin}${created.inviteUrl}`
        : created.inviteUrl
      : null;
    return (
      <div className="w-full space-y-5">
        <div className="flex items-center gap-3 rounded-card border bg-card p-4 shadow-card" role="status">
          <GroupAvatar group={created.group} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2Icon aria-hidden className="size-5 text-success" />
              {created.group.name} is ready
            </p>
            <p className="text-sm text-muted-foreground">
              You&apos;re the admin. Invite people now or any time from the group&apos;s settings.
            </p>
          </div>
        </div>
        {link && created.qrImageUrl ? (
          <QrCodeCard
            imageUrl={created.qrImageUrl}
            value={link}
            title="Invite link"
            description="Share the link or let people scan the code. Anyone in the camp with it can join."
          />
        ) : (
          <Alert>
            <AlertDescription>The invite link is off. Turn it on in the group&apos;s settings when you need it.</AlertDescription>
          </Alert>
        )}
        {created.invited.length ? (
          <p className="text-sm">Invited: {created.invited.map((p) => p.name).join(", ")}. They&apos;ll get a notification.</p>
        ) : null}
        {created.notInvited.length ? (
          <Alert>
            <AlertTitle>Some people weren&apos;t invited</AlertTitle>
            <AlertDescription>
              {created.notInvited.map((p) => p.name).join(", ")} can&apos;t join groups. Groups are for verified adult residents.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <ButtonLink href={groupsBase} variant="outline" className="h-11">
            Back to groups
          </ButtonLink>
          <ButtonLink href={`${groupsBase}/${created.group.id}`} className="h-11">
            Open group
          </ButtonLink>
        </div>
      </div>
    );
  }

  const dirty = form.formState.isDirty;
  const previewName = (watchedName ?? "").trim();
  const previewCategory = categories.find((c) => c.id === watchedCategory)?.label;
  const previewVisibility = visibilityOptions.find((o) => o.value === visibility)?.title;

  return (
    <div className="w-full">
      <OfflineBanner message="You're offline. Connect to create a group." />
      <form noValidate onSubmit={submit} className="space-y-6 pb-24 sm:pb-0">
        {limited ? (
          <Alert variant="destructive">
            <AlertTitle>Slow down a little</AlertTitle>
            <AlertDescription>{limited}</AlertDescription>
          </Alert>
        ) : null}
        {serverError ? (
          <Alert variant="destructive">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}
        <fieldset disabled={!online} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
            <section aria-labelledby="cg-about" className="rounded-card border bg-card p-4 shadow-card sm:p-6">
              <h2 id="cg-about" className="mb-4 text-lg font-semibold text-primary">
                About the group
              </h2>
              <FieldGroup>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <TextField name="name" control={form.control} label="Group name" placeholder="Saturday runners" />
                  <SelectField
                    name="categoryId"
                    control={form.control}
                    label="Category"
                    options={categories.map((c) => ({ value: c.id, label: c.label }))}
                  />
                </div>
                <TextareaField
                  name="description"
                  control={form.control}
                  label="Description (optional)"
                  rows={4}
                  description="What's the group for? Up to 500 characters."
                />
              </FieldGroup>
            </section>
            <section aria-labelledby="cg-access" className="rounded-card border bg-card p-4 shadow-card sm:p-6">
              <h2 id="cg-access" className="mb-4 text-lg font-semibold text-primary">
                Who can join
              </h2>
              <FieldGroup>
                <RadioCardField
                  name="visibility"
                  control={form.control}
                  label="Visibility"
                  columns="md:grid-cols-3"
                  options={visibilityOptions}
                />
                <SwitchField
                  name="inviteLink"
                  control={form.control}
                  label="Create an invite link and QR code"
                  description={visibility === "public" ? "Members can share it." : "Only admins and moderators see it."}
                />
              </FieldGroup>
            </section>
            <section aria-labelledby="cg-people" className="rounded-card border bg-card p-4 shadow-card sm:p-6">
              <h2 id="cg-people" className="mb-4 text-lg font-semibold text-primary">
                Invite people
              </h2>
              <Controller
                name="invitees"
                control={form.control}
                render={({ field, fieldState }) => (
                  <FieldSet>
                    <FieldLegend variant="label">Add people now (optional)</FieldLegend>
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="invitees" className="sr-only">
                        People to invite
                      </FieldLabel>
                      <RecipientPicker
                        campId={campId}
                        id="invitees"
                        value={field.value}
                        onChange={field.onChange}
                        invalid={fieldState.invalid}
                        disabled={!online}
                      />
                      <FieldDescription>They get an invitation and choose whether to join. Up to 50 people.</FieldDescription>
                      {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
                    </Field>
                  </FieldSet>
                )}
              />
            </section>
          </div>
          <aside className="flex flex-col gap-6 lg:sticky lg:top-20 lg:col-span-4">
            <section aria-label="Preview" className="overflow-hidden rounded-card border bg-card shadow-card">
              <div className="h-16 bg-primary" />
              <div className="-mt-8 flex flex-col items-start gap-2 px-5 pb-5">
                <span className="rounded-card ring-4 ring-card">
                  <GroupAvatar group={{ name: previewName || "Group", avatarUrl: avatar[0]?.url }} size={64} />
                </span>
                <p className="text-lg font-semibold break-words">{previewName || "Your group name"}</p>
                <div className="flex flex-wrap gap-1.5">
                  {previewCategory ? <Badge variant="secondary">{previewCategory}</Badge> : null}
                  {previewVisibility ? <Badge variant="outline">{previewVisibility}</Badge> : null}
                </div>
                <p className="text-sm text-muted-foreground">You&apos;ll be the admin of this group.</p>
              </div>
            </section>
            <section className="rounded-card border bg-card p-4 shadow-card sm:p-6">
              <FileField
                name="avatar"
                control={form.control}
                label="Group picture (optional)"
                description="A square photo works best. JPG or PNG, up to 5 MB."
                accept={["image/jpeg", "image/png", "image/webp"]}
                maxSizeBytes={5 * 1024 * 1024}
                maxFiles={1}
                uploader={makeUploader(campId, "avatar")}
              />
            </section>
            <p className="rounded-card bg-accent px-4 py-3 text-sm text-accent-foreground">{GROUP_LIMITS_NOTE}</p>
          </aside>
        </fieldset>
        <div className="fixed inset-x-0 bottom-0 z-10 flex gap-2 border-t bg-card p-4 sm:static sm:justify-end sm:rounded-card sm:border sm:p-4 sm:shadow-card">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => (dirty ? setConfirmCancel(true) : router.push(groupsBase))}
          >
            Cancel
          </Button>
          <SubmitButton
            type="submit"
            className="h-11 flex-1 sm:flex-none"
            pending={form.formState.isSubmitting}
            disabled={!online || Boolean(limited) || avatar.some((f) => f.status === "uploading")}
          >
            Create group
          </SubmitButton>
        </div>
      </form>
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Discard this group?"
        description="What you've entered will be lost."
        confirmLabel="Discard"
        tone="destructive"
        onConfirm={() => router.push(groupsBase)}
      />
    </div>
  );
}
