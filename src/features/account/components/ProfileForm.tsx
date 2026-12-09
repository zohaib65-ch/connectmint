"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { TextareaField, TextField } from "@/components/forms/fields";
import { FileField } from "@/components/forms/fields-more";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useOnline } from "@/hooks/use-online";
import type { Profile } from "@/lib/api/domains/account/types";
import { makeUploader } from "@/lib/uploads/upload";
import { removePhotoAction, saveProfileAction } from "../actions";
import { profileSchema, type ProfileValues } from "../schemas";
import { displayableAvatar } from "./avatar-url";
import { success } from "./toast";

const OFFLINE = "You're offline. Connect to edit your profile.";

export function ProfileForm({ campId, profile }: { campId: string; profile: Profile }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const uploader = useMemo(() => makeUploader(campId, "avatar"), [campId]);
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: profile.name, phone: profile.phone ?? "", bio: profile.bio ?? "", photo: [] },
    mode: "onTouched",
  });
  const photo = useWatch({ control: form.control, name: "photo" });
  const uploading = photo.some((f) => f.status === "uploading");
  const avatar = displayableAvatar(profile.avatarUrl);

  const onSubmit = (values: ProfileValues) =>
    startTransition(async () => {
      setErrors([]);
      const result = await saveProfileAction(campId, values);
      if (!result.ok) {
        setErrors(applyServerErrors(form, result.problem));
        return;
      }
      form.reset({ ...values, photo: [] });
      success("Profile saved");
      router.refresh();
    });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-6 rounded-card border bg-card p-4 shadow-card sm:p-6"
      aria-labelledby="profile-title"
    >
      <h2 id="profile-title" className="text-lg font-semibold text-primary">
        Profile
      </h2>
      <p className="text-sm text-muted-foreground">Your profile is the same in all your communities.</p>
      {errors.length ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertDescription>
            {errors.map((e) => (
              <p key={e} className="text-foreground">
                {e}
              </p>
            ))}
          </AlertDescription>
        </Alert>
      ) : null}
      <fieldset disabled={!online || pending} className="min-w-0 space-y-6">
        <div className="flex items-center gap-4">
          <Avatar className="size-16">
            {avatar ? <AvatarImage src={avatar} alt="" /> : null}
            <AvatarFallback className="bg-secondary text-lg font-medium">
              <PersonPlaceholder className="text-primary" />
            </AvatarFallback>
          </Avatar>
          <div className="space-y-1 text-sm">
            <p className="font-medium">{profile.avatarUrl ? "Your photo is set" : "No photo yet"}</p>
            {profile.avatarUrl ? (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 px-2"
                onClick={() =>
                  startTransition(async () => {
                    const result = await removePhotoAction(campId, profile.name);
                    if (result.ok) {
                      success("Photo removed");
                      router.refresh();
                    } else setErrors([result.problem.detail ?? result.problem.title]);
                  })
                }
              >
                Remove photo
              </Button>
            ) : null}
          </div>
        </div>
        <FieldGroup>
          <div id="photo" className="scroll-mt-24" />
          <FileField
            name="photo"
            control={form.control}
            label="Photo"
            dropLabel={profile.avatarUrl ? "Choose a new photo" : "Choose a photo"}
            description="We remove location data from photos."
            accept={["image/jpeg", "image/png", "image/webp"]}
            maxSizeBytes={5 * 1024 * 1024}
            maxFiles={1}
            uploader={uploader}
          />
          <TextField name="name" control={form.control} label="Full name" autoComplete="name" />
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" value={profile.email} readOnly aria-describedby="email-help" className="bg-muted" />
            <FieldDescription id="email-help">Your email is used to sign in.</FieldDescription>
          </Field>
          <TextField name="phone" control={form.control} label="Phone" type="tel" autoComplete="tel" inputMode="tel" />
          <TextareaField name="bio" control={form.control} label="Bio" description="Up to 280 characters." rows={4} />
        </FieldGroup>
      </fieldset>
      <SubmitButton pending={pending} disabled={uploading} disabledReason={online ? undefined : OFFLINE}>
        Save profile
      </SubmitButton>
    </form>
  );
}
