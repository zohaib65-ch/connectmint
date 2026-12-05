"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch, type Control } from "react-hook-form";
import { SwitchField } from "@/components/forms/fields";
import { TimeField } from "@/components/forms/fields-advanced";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldDescription, FieldLegend, FieldSet } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOnline } from "@/hooks/use-online";
import type { NotificationPreferences } from "@/lib/api/domains/account/types";
import { saveNotificationPreferencesAction } from "../actions";
import { notificationSchema, type NotificationValues } from "../schemas";
import { FormAlert } from "@/features/profile-forms";
import { StickySave } from "./StickySave";
import { success } from "./toast";

const OFFLINE = "You're offline. Connect to change your notification settings.";
const LOCKED = "Safety alerts can't be turned off.";
const CHANNELS = [
  { key: "inApp", label: "In-app" },
  { key: "push", label: "Push" },
  { key: "email", label: "Email" },
] as const;

type Cat = NotificationPreferences["categories"][number];

function ChannelSwitch({
  control,
  index,
  channel,
  cat,
  disabled,
  withLabel,
}: {
  control: Control<NotificationValues>;
  index: number;
  channel: (typeof CHANNELS)[number];
  cat: Cat;
  disabled: boolean;
  withLabel?: boolean;
}) {
  const locked = Boolean(cat.locked) && channel.key !== "email";
  const id = `${withLabel ? "m" : "t"}-${cat.key}-${channel.key}`;
  return (
    <Controller
      name={`categories.${index}.${channel.key}`}
      control={control}
      render={({ field }) => (
        <span className="inline-flex min-h-11 items-center gap-3">
          <Switch
            id={id}
            checked={locked ? true : Boolean(field.value)}
            onCheckedChange={field.onChange}
            disabled={disabled || locked}
            aria-label={`${cat.label} by ${channel.label.toLowerCase()}`}
            aria-describedby={locked ? `${cat.key}-locked` : undefined}
          />
          {withLabel ? (
            <Label htmlFor={id} className="font-normal">
              {channel.label}
            </Label>
          ) : null}
        </span>
      )}
    />
  );
}

function MentionsSwitch({
  control,
  index,
  cat,
  disabled,
}: {
  control: Control<NotificationValues>;
  index: number;
  cat: Cat;
  disabled: boolean;
}) {
  if (cat.mentionsOnly === undefined) return null;
  return (
    <Controller
      name={`categories.${index}.mentionsOnly`}
      control={control}
      render={({ field }) => (
        <span className="inline-flex min-h-11 items-center gap-3">
          <Switch
            id={`mentions-${cat.key}`}
            checked={Boolean(field.value)}
            onCheckedChange={field.onChange}
            disabled={disabled}
            aria-label={`${cat.label}: mentions only`}
          />
          <Label htmlFor={`mentions-${cat.key}`} className="font-normal text-muted-foreground">
            Mentions only
          </Label>
        </span>
      )}
    />
  );
}

/** Category rows with In-app / Push / Email switches, mentions-only where allowed, and quiet hours. */
export function NotificationMatrix({ campId, prefs }: { campId: string; prefs: NotificationPreferences }) {
  const [stale, setStale] = useState(false);
  return (
    <div className="space-y-4">
      {stale ? (
        <Alert className="border-attention bg-attention-soft">
          <AlertDescription className="text-foreground">
            Your settings changed on another device. Review them and save again.
          </AlertDescription>
        </Alert>
      ) : null}
      <MatrixForm key={prefs.etag} campId={campId} prefs={prefs} onStale={setStale} />
    </div>
  );
}

function MatrixForm({ campId, prefs, onStale }: { campId: string; prefs: NotificationPreferences; onStale: (v: boolean) => void }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const form = useForm<NotificationValues>({
    resolver: zodResolver(notificationSchema),
    defaultValues: {
      categories: prefs.categories.map(({ key, inApp, push, email, mentionsOnly }) => ({
        key,
        inApp,
        push,
        email,
        ...(mentionsOnly !== undefined ? { mentionsOnly } : {}),
      })),
      quietHours: prefs.quietHours,
    },
  });
  const quiet = useWatch({ control: form.control, name: "quietHours.enabled" });
  const disabled = !online || pending;

  const onSubmit = (values: NotificationValues) =>
    startTransition(async () => {
      setErrors([]);
      const result = await saveNotificationPreferencesAction(campId, values, prefs.etag);
      if (!result.ok) {
        if (result.problem.status === 412) {
          onStale(true);
          router.refresh();
          return;
        }
        setErrors(applyServerErrors(form, result.problem));
        return;
      }
      onStale(false);
      success("Preferences saved");
      router.refresh();
    });

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
      <FormAlert messages={errors} />
      <section aria-labelledby="matrix-title" className="space-y-3">
        <h2 id="matrix-title" className="text-lg">
          How you hear about things
        </h2>

        {/* Desktop: one table row per category. */}
        <div className="hidden rounded-card border bg-card lg:block shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Category</TableHead>
                {CHANNELS.map((c) => (
                  <TableHead key={c.key} scope="col" className="w-24 text-center">
                    {c.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {prefs.categories.map((cat, i) => (
                <TableRow key={cat.key}>
                  <TableCell className="whitespace-normal">
                    <span className="font-medium">{cat.label}</span>
                    {cat.locked ? (
                      <span id={`${cat.key}-locked`} className="block text-[13px] text-muted-foreground">
                        {LOCKED}
                      </span>
                    ) : null}
                    <MentionsSwitch control={form.control} index={i} cat={cat} disabled={disabled} />
                  </TableCell>
                  {CHANNELS.map((c) => (
                    <TableCell key={c.key} className="text-center">
                      <ChannelSwitch control={form.control} index={i} channel={c} cat={cat} disabled={disabled} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Mobile: each category is a group with three labelled switches. */}
        <ul className="divide-y rounded-card border bg-card lg:hidden shadow-card">
          {prefs.categories.map((cat, i) => (
            <li key={cat.key} className="space-y-1 p-4">
              <p className="font-medium">{cat.label}</p>
              {cat.locked ? <p className="text-[13px] text-muted-foreground">{LOCKED}</p> : null}
              <div className="flex flex-col">
                {CHANNELS.map((c) => (
                  <ChannelSwitch key={c.key} control={form.control} index={i} channel={c} cat={cat} disabled={disabled} withLabel />
                ))}
                <MentionsSwitch control={form.control} index={i} cat={cat} disabled={disabled} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <FieldSet disabled={disabled}>
        <FieldLegend>Quiet hours</FieldLegend>
        <FieldDescription>Urgent and safety alerts still come through.</FieldDescription>
        <SwitchField name="quietHours.enabled" control={form.control} label="Use quiet hours" />
        {quiet ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TimeField name="quietHours.from" control={form.control} label="From" />
            <TimeField name="quietHours.to" control={form.control} label="To" />
          </div>
        ) : null}
      </FieldSet>

      <StickySave>
        <SubmitButton pending={pending} disabledReason={online ? undefined : OFFLINE}>
          Save preferences
        </SubmitButton>
      </StickySave>
    </form>
  );
}
