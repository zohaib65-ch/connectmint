"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LockKeyholeIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { MoneyField, TimeField } from "@/components/forms/fields-advanced";
import { ComboboxField, PersonField, RadioCardField, ToggleGroupField } from "@/components/forms/fields-choice";
import { FileField } from "@/components/forms/fields-more";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import type { Uploader } from "@/components/forms/file-validation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useOnline } from "@/hooks/use-online";
import type { Committee, CommitteeFormOptions, CommitteeInput, CommitteePatch, MeetingSchedule } from "@/lib/api/domains/committees/types";
import type { Problem } from "@/lib/api/problem";
import { makeUploader } from "@/lib/uploads/upload";
import { createCommitteeAction, updateCommitteeAction } from "../actions";
import { committeeIcons, recurrenceLabels, typeLabels, weekdays } from "../copy";
import { committeeSchema, type CommitteeValues } from "../schemas";

const fieldLabels: Partial<Record<keyof CommitteeValues, string>> = {
  name: "Name",
  type: "Type",
  description: "Description",
  visibility: "Visibility",
  parentCommitteeId: "Parent committee",
  chairId: "Chair",
  coChairId: "Co-chair",
  secretaryId: "Secretary",
  treasurerId: "Treasurer",
  recurrence: "Meeting schedule",
  startTime: "Meeting time",
  place: "Meeting place",
  status: "Status",
};

function valuesFrom(c: Committee | undefined): CommitteeValues {
  const s = c?.meetingSchedule;
  return {
    mode: c ? "edit" : "create",
    originalStatus: c?.status ?? "active",
    name: c?.name ?? "",
    type: c?.type ?? "",
    description: c?.description ?? "",
    iconKind: c?.icon.kind ?? "icon",
    iconKey: c?.icon.kind === "icon" ? c.icon.key : "users",
    existingLogoUrl: c?.icon.kind === "logo" ? c.icon.url : "",
    logo: [],
    visibility: c?.visibility ?? "",
    parentCommitteeId: c?.parent?.id ?? "",
    chairId: c && c.chair.id !== "none" ? c.chair.id : "",
    coChairId: c?.coChair?.id ?? "",
    secretaryId: c?.secretary?.id ?? "",
    treasurerId: c?.treasurer?.id ?? "",
    initialMemberIds: [],
    goals: (c?.goals ?? []).map((value) => ({ value })),
    recurrence: s?.recurrence ?? "none",
    weekday: String(s?.weekday ?? 2),
    dayOfMonth: String(s?.dayOfMonth ?? 1),
    startTime: s?.startTime ?? "",
    durationMinutes: s ? String(s.durationMinutes) : "60",
    place: s?.place ?? "",
    budget: c?.budget?.allocated.amountMinor ?? null,
    status: c?.status ?? "active",
    statusReason: "",
  };
}

/** Wraps the shared uploader with the 256 by 256 pixel minimum for logos. */
function logoUploader(campId: string): Uploader {
  const upload = makeUploader(campId, "logo");
  return async (file, onProgress) => {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) throw new Error("Upload a PNG, JPG or WebP logo.");
    const small = bitmap.width < 256 || bitmap.height < 256;
    bitmap.close();
    if (small) throw new Error("Use an image at least 256 by 256 pixels.");
    return upload(file, onProgress);
  };
}

type Confirm = { title: string; lines: string[] };

/** COM-02 Create committee and COM-04 Edit committee. */
export function CommitteeForm({
  campId,
  base,
  options,
  committee,
}: {
  campId: string;
  base: string;
  options: CommitteeFormOptions;
  committee?: Committee;
}) {
  const router = useRouter();
  const online = useOnline();
  const editing = !!committee;
  const viewer = committee?.viewer;
  const [initial, setInitial] = useState(() => valuesFrom(committee));
  const form = useForm<CommitteeValues>({ resolver: zodResolver(committeeSchema), defaultValues: initial });
  const goals = useFieldArray({ control: form.control, name: "goals" });
  const [pending, start] = useTransition();
  const [alert, setAlert] = useState<{ kind: "scope" | "error" | "conflict"; text: string } | null>(null);
  const [latest, setLatest] = useState<Committee | null>(null);
  const [changedFields, setChangedFields] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const uploader = useMemo(() => logoUploader(campId), [campId]);

  const [type, iconKind, recurrence, chairId] = useWatch({ control: form.control, name: ["type", "iconKind", "recurrence", "chairId"] });
  const people = options.candidates.map((p) => ({ id: p.id, name: p.name, houseNumber: p.houseNumber, avatarUrl: p.avatarUrl ?? undefined }));
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "this person";
  const typeOptions = [...new Set([...options.allowedTypes, ...(committee ? [committee.type] : [])])].map((t) => ({ value: t, label: typeLabels[t] }));
  const parentable = type === "childrens" || type === "youth";
  const hasSubs = (committee?.subcommittees.length ?? 0) > 0;
  const canChangeChair = !editing || !!viewer?.canAssignChair;
  const statusOptions = [
    { value: "active", label: "Active" },
    { value: "paused", label: "Paused" },
    { value: "archived", label: "Archived" },
  ];

  const toInput = (v: CommitteeValues) => {
    const logo = v.logo.find((f) => f.status === "done" && f.uploadId);
    const icon: CommitteeInput["icon"] =
      v.iconKind === "icon" ? { kind: "icon", key: v.iconKey } : logo?.uploadId ? { kind: "logo", uploadId: logo.uploadId } : { kind: "logo", url: v.existingLogoUrl };
    const schedule: MeetingSchedule | null =
      v.recurrence === "none"
        ? null
        : {
            recurrence: v.recurrence,
            startTime: v.startTime,
            durationMinutes: Number(v.durationMinutes),
            ...(v.place.trim() ? { place: v.place.trim() } : {}),
            ...(v.recurrence === "monthly_date" ? { dayOfMonth: Number(v.dayOfMonth) } : { weekday: Number(v.weekday) }),
          };
    const base: CommitteeInput = {
      name: v.name.trim(),
      type: v.type as CommitteeInput["type"],
      description: v.description.trim(),
      icon,
      visibility: v.visibility as CommitteeInput["visibility"],
      parentCommitteeId: parentable && v.parentCommitteeId ? v.parentCommitteeId : null,
      chairId: v.chairId,
      coChairId: v.coChairId || null,
      secretaryId: v.secretaryId || null,
      treasurerId: v.treasurerId || null,
      goals: v.goals.map((g) => g.value.trim()),
      meetingSchedule: schedule,
    };
    if (options.canAllocateBudget && v.budget !== null) base.budget = { amountMinor: v.budget, currency: options.currency };
    return base;
  };

  const handleProblem = (problem: Problem) => {
    if (problem.code === "name_taken") {
      form.setError("name", { type: "server", message: "Another committee already uses this name. Choose a different one." });
      form.setFocus("name");
      return;
    }
    if (problem.code === "out_of_scope") {
      setAlert({ kind: "scope", text: "You can create committees in your delegation area only. Pick a Children's or Youth type, or ask your camp admin." });
      return;
    }
    if (problem.status === 412) {
      const current = problem.current as Committee | undefined;
      setLatest(current ?? null);
      setAlert({ kind: "conflict", text: "Someone else changed this committee while you were editing. Review their changes, then save again." });
      return;
    }
    if (problem.code === "has_subcommittees") {
      form.setError("parentCommitteeId", { type: "server", message: "This committee has its own subcommittees, so it can't become a subcommittee." });
      return;
    }
    if (problem.code === "unarchive_admin_only") {
      form.setError("status", { type: "server", message: "Only a camp admin can reactivate an archived committee." });
      return;
    }
    if (problem.code === "chair_assign_forbidden") {
      form.setError("chairId", { type: "server", message: "Ask your camp admin to change the chair." });
      return;
    }
    if (problem.status === 422) {
      const unmapped = applyServerErrors(form, {
        ...problem,
        errors: problem.errors?.map((e) => (e.field === "budget" ? e : e)),
      });
      if (unmapped.length) setAlert({ kind: "error", text: unmapped.join(" ") });
      return;
    }
    setAlert({
      kind: "error",
      text: editing ? "We couldn't save your changes. They're still here. Try again." : "We couldn't create the committee. Your entries are kept. Try again.",
    });
  };

  const send = (v: CommitteeValues) =>
    start(async () => {
      setAlert(null);
      const input = toInput(v);
      if (!committee) {
        const r = await createCommitteeAction(campId, { ...input, initialMemberIds: v.initialMemberIds });
        if (!r.ok) return handleProblem(r.problem);
        toast.add({ title: "Committee created", type: "success" });
        router.push(`${base}/committees/${r.data.id}`);
        return;
      }
      const patch: CommitteePatch = { ...input };
      if (!canChangeChair) delete patch.chairId;
      if (v.status !== committee.status) {
        patch.status = v.status;
        patch.statusReason = v.statusReason.trim();
      }
      const r = await updateCommitteeAction(campId, committee.id, patch, latest?.version ?? committee.version);
      if (!r.ok) return handleProblem(r.problem);
      toast.add({ title: "Changes saved", type: "success" });
      router.push(`${base}/committees/${committee.id}`);
      router.refresh();
    });

  const onValid = (v: CommitteeValues) => {
    if (!committee) return send(v);
    const lines: string[] = [];
    let title = "";
    if (canChangeChair && v.chairId && v.chairId !== initial.chairId) {
      title ||= `Make ${nameOf(v.chairId)} chair?`;
      lines.push(`${committee.chair.name} becomes a member.`);
    }
    if (v.status === "archived" && committee.status !== "archived") {
      title ||= `Archive ${committee.name}?`;
      lines.push("It becomes read-only. Members keep access to its history.");
    }
    if (v.visibility === "private" && committee.visibility === "public") {
      title ||= "Make this committee private?";
      lines.push("Non-members will only see its name, description and chair.");
    }
    if (committee.parent && (!parentable || v.parentCommitteeId !== committee.parent.id)) {
      title ||= `Unlink from ${committee.parent.name}?`;
      lines.push("Events will no longer be shared, and approvals stop being coordinated.");
    }
    if (lines.length) setConfirm({ title, lines });
    else send(v);
  };

  const showLatest = () => {
    if (!latest) return;
    const next = valuesFrom(latest);
    const mine = form.getValues();
    const diffs = (Object.keys(fieldLabels) as (keyof CommitteeValues)[]).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(initial[k]));
    setChangedFields(diffs.map((k) => fieldLabels[k] ?? String(k)));
    setInitial(next);
    form.reset({ ...next, statusReason: mine.statusReason });
    setAlert(null);
  };

  const dirty = form.formState.isDirty;
  const cancelHref = committee ? `${base}/committees/${committee.id}` : `${base}/committees`;
  const legendCls = "xl:col-span-1";
  const groupCls = "grid gap-4 xl:grid-cols-[200px_1fr] xl:gap-8";
  const offlineReason = online ? undefined : editing ? "You're offline. Connect to save your changes." : "You're offline. Connect to create the committee.";

  return (
    <form onSubmit={form.handleSubmit(onValid)} noValidate className="max-w-[720px] space-y-8 pb-28 xl:max-w-[960px]">
      {changedFields.length ? (
        <Alert>
          <AlertTitle>Showing the latest version</AlertTitle>
          <AlertDescription>Changed by someone else: {changedFields.join(", ")}. Check these fields, then save again.</AlertDescription>
        </Alert>
      ) : null}

      <FieldSet className={groupCls}>
        <FieldLegend className={legendCls}>About</FieldLegend>
        <FieldGroup>
          <TextField name="name" control={form.control} label="Name" />
          <ComboboxField name="type" control={form.control} label="Type" options={typeOptions} placeholder="Choose a type" />
          <TextareaField name="description" control={form.control} label="Description" />
          <ToggleGroupField
            name="iconKind"
            control={form.control}
            label="Icon or logo"
            options={[
              { value: "icon", label: "Icon" },
              { value: "logo", label: "Logo" },
            ]}
          />
          {iconKind === "icon" ? (
            <IconPicker form={form} />
          ) : (
            <FileField
              name="logo"
              control={form.control}
              label="Logo"
              description={
                online ? "PNG, JPG or WebP, up to 2 MB, at least 256 by 256 pixels." : "You're offline. Connect to upload a logo."
              }
              accept={["image/png", "image/jpeg", "image/webp"]}
              maxSizeBytes={2 * 1024 * 1024}
              maxFiles={1}
              uploader={uploader}
              dropLabel="Choose a logo"
            />
          )}
        </FieldGroup>
      </FieldSet>

      <FieldSet className={groupCls}>
        <FieldLegend className={legendCls}>Who can see and join</FieldLegend>
        <FieldGroup>
          <RadioCardField
            name="visibility"
            control={form.control}
            label="Visibility"
            options={[
              { value: "public", title: "Public", description: "Anyone in the camp can see members and join." },
              { value: "private", title: "Private", description: "Only members see the workspace; others ask to join." },
            ]}
          />
          {parentable ? (
            hasSubs ? (
              <Field data-disabled>
                <FieldLabel htmlFor="parent-subs-input">Parent committee</FieldLabel>
                <Input id="parent-subs-input" disabled value="" placeholder="Not available" aria-describedby="parent-subs" />
                <FieldDescription id="parent-subs">This committee has its own subcommittees, so it can&apos;t become a subcommittee.</FieldDescription>
              </Field>
            ) : options.parents.length ? (
              <ComboboxField
                name="parentCommitteeId"
                control={form.control}
                label="Parent committee (optional)"
                description="Linked committees share events, and the parent chair also reviews event approvals."
                options={[{ value: "", label: "None, stands alone" }, ...options.parents.map((p) => ({ value: p.id, label: p.name }))]}
                placeholder="Choose a committee"
              />
            ) : (
              <Field data-disabled>
                <FieldLabel htmlFor="parent-none-input">Parent committee</FieldLabel>
                <Input id="parent-none-input" disabled value="" placeholder="No committee to link" aria-describedby="parent-none" />
                <FieldDescription id="parent-none">No committee to link yet. This committee will stand alone.</FieldDescription>
              </Field>
            )
          ) : null}
        </FieldGroup>
      </FieldSet>

      <FieldSet className={groupCls}>
        <FieldLegend className={legendCls}>People</FieldLegend>
        <FieldGroup>
          {canChangeChair ? (
            <PersonField name="chairId" control={form.control} label="Chair" people={people} />
          ) : (
            <Field>
              <FieldLabel htmlFor="chair-ro">Chair</FieldLabel>
              <Input id="chair-ro" readOnly value={committee?.chair.name ?? ""} aria-describedby="chair-ro-why" />
              <FieldDescription id="chair-ro-why">Ask your camp admin to change the chair.</FieldDescription>
              {form.formState.errors.chairId ? <FieldError errors={[form.formState.errors.chairId]} /> : null}
            </Field>
          )}
          <PersonField name="coChairId" control={form.control} label="Co-chair (optional)" people={people.filter((p) => p.id !== chairId)} />
          <PersonField name="secretaryId" control={form.control} label="Secretary (optional)" people={people.filter((p) => p.id !== chairId)} />
          <PersonField name="treasurerId" control={form.control} label="Treasurer (optional)" people={people.filter((p) => p.id !== chairId)} />
          {!editing ? (
            <PersonField
              name="initialMemberIds"
              control={form.control}
              label="Initial members (optional)"
              description="They get an invitation. Officers are added on their own."
              people={people}
              multiple
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Members are managed on the{" "}
              <Link className="underline underline-offset-4" href={`${cancelHref}/members`}>
                Members tab
              </Link>
              .
            </p>
          )}
        </FieldGroup>
      </FieldSet>

      <FieldSet className={groupCls}>
        <FieldLegend className={legendCls}>Plans</FieldLegend>
        <FieldGroup>
          <Field>
            <FieldLabel id="goals-label">Goals (optional)</FieldLabel>
            <div className="space-y-2" role="group" aria-labelledby="goals-label">
              {goals.fields.map((g, i) => (
                <div key={g.id} className="flex items-start gap-2">
                  <div className="flex-1">
                    <TextField name={`goals.${i}.value`} control={form.control} label={`Goal ${i + 1}`} />
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="mt-6 size-11" aria-label={`Remove goal ${i + 1}`} onClick={() => goals.remove(i)}>
                    <Trash2Icon aria-hidden />
                  </Button>
                </div>
              ))}
              {goals.fields.length < 10 ? (
                <Button type="button" variant="outline" onClick={() => goals.append({ value: "" })}>
                  <PlusIcon aria-hidden />
                  Add a goal
                </Button>
              ) : (
                <FieldDescription>You can list up to 10 goals.</FieldDescription>
              )}
              {form.formState.errors.goals?.message ? <FieldError>{form.formState.errors.goals.message}</FieldError> : null}
            </div>
          </Field>
          <SelectField
            name="recurrence"
            control={form.control}
            label="Meeting schedule"
            options={(Object.keys(recurrenceLabels) as (keyof typeof recurrenceLabels)[]).map((k) => ({ value: k, label: recurrenceLabels[k] }))}
          />
          {recurrence !== "none" ? (
            <>
              {recurrence === "monthly_date" ? (
                <SelectField
                  name="dayOfMonth"
                  control={form.control}
                  label="Day of the month"
                  options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                />
              ) : (
                <SelectField name="weekday" control={form.control} label="Day" options={weekdays.map((d, i) => ({ value: String(i), label: d }))} />
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <TimeField name="startTime" control={form.control} label="Meeting time" />
                <SelectField
                  name="durationMinutes"
                  control={form.control}
                  label="Meeting length"
                  options={["30", "45", "60", "90", "120"].map((m) => ({ value: m, label: `${m} minutes` }))}
                />
              </div>
              <TextField name="place" control={form.control} label="Meeting place (optional)" />
            </>
          ) : null}
          <BudgetRow committee={committee} options={options} form={form} base={base} />
        </FieldGroup>
      </FieldSet>

      {editing ? (
        <FieldSet className={groupCls}>
          <FieldLegend className={legendCls}>Status</FieldLegend>
          <FieldGroup>
            <SelectField
              name="status"
              control={form.control}
              label="Status"
              options={committee.status === "archived" && !viewer?.canUnarchive ? statusOptions.filter((o) => o.value === "archived") : statusOptions}
              description={committee.status === "archived" && !viewer?.canUnarchive ? "Only a camp admin can reactivate an archived committee." : undefined}
            />
            <StatusReason form={form} original={committee.status} />
            <p className="text-sm text-muted-foreground">
              Documents are in the{" "}
              <Link className="underline underline-offset-4" href={`${cancelHref}/documents`}>
                Documents tab
              </Link>
              , and event history is on the{" "}
              <Link className="underline underline-offset-4" href={`${base}/events?committeeId=${committee.id}`}>
                Events list
              </Link>
              .
            </p>
          </FieldGroup>
        </FieldSet>
      ) : null}

      {alert ? (
        <Alert variant={alert.kind === "conflict" ? "default" : "destructive"}>
          <AlertDescription>{alert.text}</AlertDescription>
          {alert.kind === "conflict" ? (
            <AlertAction>
              <Button type="button" size="sm" variant="outline" onClick={showLatest}>
                Show latest
              </Button>
            </AlertAction>
          ) : alert.kind === "error" ? (
            <AlertAction>
              <Button type="submit" size="sm" variant="outline">
                Try again
              </Button>
            </AlertAction>
          ) : null}
        </Alert>
      ) : null}

      <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-height,0px))] z-20 border-t bg-background/95 p-3 backdrop-blur md:sticky md:bottom-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {dirty ? (
            <ConfirmDialog
              trigger={
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              }
              title={editing ? "Discard your changes?" : "Discard this committee?"}
              description="Your changes won't be saved."
              confirmLabel="Discard"
              cancelLabel="Keep editing"
              tone="destructive"
              onConfirm={() => router.push(cancelHref)}
            />
          ) : (
            <ButtonLink href={cancelHref} variant="outline">
              Cancel
            </ButtonLink>
          )}
          <SubmitButton pending={pending} disabledReason={offlineReason} className="w-full sm:w-auto">
            {editing ? "Save changes" : "Create committee"}
          </SubmitButton>
        </div>
      </div>

      <ResponsiveDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.title ?? ""}
        description={confirm?.lines.join(" ")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)}>
              Keep editing
            </Button>
            <Button
              type="button"
              variant={form.getValues("status") === "archived" && committee?.status !== "archived" ? "destructive" : "default"}
              onClick={() => {
                setConfirm(null);
                send(form.getValues());
              }}
            >
              Save changes
            </Button>
          </>
        }
      >
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {confirm?.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </ResponsiveDialog>
    </form>
  );
}

function IconPicker({ form }: { form: ReturnType<typeof useForm<CommitteeValues>> }) {
  return (
    <Controller
      name="iconKey"
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel id="iconKey-label">Icon</FieldLabel>
          <ToggleGroup
            variant="outline"
            aria-labelledby="iconKey-label"
            value={field.value ? [field.value] : []}
            onValueChange={(next: string[]) => field.onChange(next[0] ?? "")}
            className="flex-wrap"
          >
            {committeeIcons.map((i) => (
              <ToggleGroupItem key={i.key} value={i.key} aria-label={i.label} aria-invalid={fieldState.invalid} className="size-11">
                <i.icon aria-hidden className="size-5" />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  );
}

function StatusReason({ form, original }: { form: ReturnType<typeof useForm<CommitteeValues>>; original: string }) {
  const status = useWatch({ control: form.control, name: "status" });
  if (status === original) return null;
  return <TextareaField name="statusReason" control={form.control} label="Reason for status change" description="Members see this in the history." rows={3} />;
}

function BudgetRow({
  committee,
  options,
  form,
  base,
}: {
  committee?: Committee;
  options: CommitteeFormOptions;
  form: ReturnType<typeof useForm<CommitteeValues>>;
  base: string;
}) {
  if (!options.financeEnabled) {
    if (!committee?.budgetPlanLocked && !options.canAllocateBudget) return null;
    return (
      <Alert>
        <LockKeyholeIcon aria-hidden />
        <AlertTitle>Fiscal-year budget is part of the Plus plan</AlertTitle>
        <AlertDescription>Any amount saved earlier is kept and comes back when the camp upgrades.</AlertDescription>
      </Alert>
    );
  }
  if (options.canAllocateBudget)
    return (
      <MoneyField
        name="budget"
        control={form.control}
        label="Fiscal-year budget (optional)"
        currency={options.currency}
        description={
          <>
            Left to allocate this year: <MoneyText value={options.unallocated} />
          </>
        }
      />
    );
  if (committee?.budget)
    return (
      <Field>
        <FieldLabel>Fiscal-year budget</FieldLabel>
        <p>
          <MoneyText value={committee.budget.allocated} emphasis />
        </p>
        <FieldDescription>
          Set by finance.{" "}
          <Link className="underline underline-offset-4" href={`${base}/finance?committeeId=${committee.id}`}>
            See the budget in Finance
          </Link>
        </FieldDescription>
      </Field>
    );
  return null;
}
