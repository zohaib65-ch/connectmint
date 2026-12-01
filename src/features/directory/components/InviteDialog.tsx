"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { ComboboxField } from "@/components/forms/fields-choice";
import { TextareaField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { InviteTarget } from "@/lib/api/domains/directory/types";
import { inviteAction } from "../actions";
import { inviteSchema } from "../schemas";

type Values = { target: string; note: string };
const typeLabel = { group: "Group", committee: "Committee", event: "Event" } as const;
const order = { group: 0, committee: 1, event: 2 } as const;

export function InviteDialog({
  open,
  onOpenChange,
  campId,
  personId,
  name,
  targets,
  onInvitesOff,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campId: string;
  personId: string;
  name: string;
  targets: InviteTarget[];
  onInvitesOff: () => void;
}) {
  const formId = useId();
  const [alert, setAlert] = useState<string | null>(null);
  const schema = useMemo(() => inviteSchema(name), [name]);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { target: "", note: "" } });
  const note = useWatch({ control: form.control, name: "note" }) ?? "";
  const { reset } = form;
  const close = (next: boolean) => {
    if (!next) {
      reset();
      setAlert(null);
    }
    onOpenChange(next);
  };

  const options = [...targets]
    .sort((a, b) => order[a.type] - order[b.type] || a.name.localeCompare(b.name))
    .map((t) => ({
      value: `${t.type}:${t.id}`,
      label: `${t.name} (${typeLabel[t.type]})`,
    }));

  const submit = form.handleSubmit(async (values) => {
    setAlert(null);
    const [targetType, ...rest] = values.target.split(":");
    const target = targets.find((t) => t.type === targetType && t.id === rest.join(":"));
    if (!target) return;
    const res = await inviteAction({ campId, personId, targetType: target.type, targetId: target.id, note: values.note });
    if (res.ok) {
      toast.add({ title: "Invitation sent", type: "success" });
      close(false);
      return;
    }
    const p = res.problem;
    if (p.code === "already_member") return setAlert(`${name} is already a member of ${target.name}.`);
    if (p.code === "already_invited") return setAlert(`${name} already has an invitation to ${target.name}.`);
    if (p.code === "invites_off") {
      close(false);
      onInvitesOff();
      return;
    }
    const unmapped = applyServerErrors(form, p);
    if (unmapped.length) setAlert(unmapped.join(" "));
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={close}
      title={`Invite ${name}`}
      description="Choose a group, committee or event you manage."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => close(false)}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={form.formState.isSubmitting}>
            Send invitation
          </SubmitButton>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <ComboboxField
          name="target"
          control={form.control}
          label="Invite to"
          options={options}
          placeholder="Search groups, committees and events"
        />
        <TextareaField
          name="note"
          control={form.control}
          label="Note (optional)"
          rows={3}
          description={<span className="tabular">{note.trim().length} of 300 characters</span>}
        />
        {alert ? (
          <Alert variant="destructive">
            <AlertDescription>{alert}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}
