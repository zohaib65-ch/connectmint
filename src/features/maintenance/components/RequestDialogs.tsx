"use client";

// StatusUpdateDialog, AssignDialog, ScheduleDialog, EscalateDialog, ReopenDialog, priority, edit details, add photos
// and confirmations, behind one hook so MNT-03, MNT-04 and MNT-05 open the same dialogs. Never optimistic.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import { useForm, useWatch, type Control, type FieldValues } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { PersonField, RadioCardField } from "@/components/forms/fields-choice";
import { FileField } from "@/components/forms/fields-more";
import type { UploadedFile } from "@/components/forms/file-validation";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { CrewMember, MaintenanceRequest, Priority, RequestStatus } from "@/lib/api/domains/maintenance/types";
import type { Problem } from "@/lib/api/problem";
import { localDateInZone } from "@/lib/format/date";
import { makeUploader } from "@/lib/uploads/upload";
import {
  addPhotosAction,
  assignAction,
  bulkAssignAction,
  cancelRequestAction,
  closeAction,
  confirmResolvedAction,
  editRequestAction,
  escalateAction,
  reopenAction,
  statusAction,
  triageAction,
  type ActionResult,
} from "../actions";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_TYPES, priorities, statusLabels } from "../labels";
import { assignSchema, editDetailsSchema, escalateSchema, prioritySchema, reopenSchema, scheduleSchema, statusSchema } from "../schemas";
import { AccessTimesField, remapProblem, toAccessTimes } from "./AccessTimesField";

export type DialogKind =
  | { kind: "status"; preset?: RequestStatus }
  | { kind: "assign" }
  | { kind: "bulk"; items: { requestId: string; version: number }[] }
  | { kind: "priority" }
  | { kind: "schedule" }
  | { kind: "escalate" }
  | { kind: "reopen" }
  | { kind: "edit" }
  | { kind: "photos" }
  | { kind: "cancel" }
  | { kind: "confirm" }
  | { kind: "close" }
  | { kind: "clear" };

type Ctx = { campId: string; timeZone: string; crew: CrewMember[] };

/** Copy for a 409/412 conflict: the server's detail, then the page refetches. */
export function conflictMessage(p: Problem): string | null {
  if (p.status === 412 || p.code === "invalid_transition")
    return p.detail ?? "This request changed while you were working. Review and try again.";
  return null;
}

export function useRequestDialogs(ctx: Ctx, onConflict?: (message: string, request?: MaintenanceRequest) => void) {
  const router = useRouter();
  const [state, setState] = useState<{ d: DialogKind; request?: MaintenanceRequest } | null>(null);
  const open = (d: DialogKind, request?: MaintenanceRequest) => setState({ d, request });
  const close = () => setState(null);
  const done = (title: string) => {
    toast.add({ title, type: "success" });
    close();
    router.refresh();
  };
  /** Shared answer handling: conflicts close the dialog, show the alert and refetch; other errors stay in the dialog. */
  const settle = <T,>(res: ActionResult<T>, success: string, onError: (p: Problem) => void) => {
    if (res.ok) return done(success);
    const msg = conflictMessage(res.problem);
    if (msg) {
      close();
      onConflict?.(msg, state?.request);
      if (!onConflict) toast.add({ title: "This request changed", description: msg, type: "error" });
      router.refresh();
      return;
    }
    onError(res.problem);
  };
  const r = state?.request;
  const props = { ctx, request: r!, onClose: close, settle };
  const element: ReactNode = !state ? null : state.d.kind === "bulk" ? (
    <BulkAssignDialog ctx={ctx} items={state.d.items} onClose={close} onDone={() => router.refresh()} />
  ) : !r ? null : state.d.kind === "status" ? (
    <StatusDialog {...props} preset={state.d.preset} />
  ) : state.d.kind === "assign" ? (
    <AssignDialog {...props} />
  ) : state.d.kind === "priority" ? (
    <PriorityDialog {...props} />
  ) : state.d.kind === "schedule" ? (
    <ScheduleDialog {...props} />
  ) : state.d.kind === "escalate" || state.d.kind === "reopen" ? (
    <ReasonDialog {...props} mode={state.d.kind} />
  ) : state.d.kind === "edit" ? (
    <EditDialog {...props} />
  ) : state.d.kind === "photos" ? (
    <PhotosDialog {...props} />
  ) : (
    <ConfirmAction {...props} mode={state.d.kind} />
  );
  return { open, element };
}

type DialogProps = {
  ctx: Ctx;
  request: MaintenanceRequest;
  onClose: () => void;
  settle: <T>(res: ActionResult<T>, success: string, onError: (p: Problem) => void) => void;
};

function Shell({
  title,
  description,
  onClose,
  formId,
  pending,
  submitLabel,
  destructive,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  formId: string;
  pending: boolean;
  submitLabel: string;
  destructive?: boolean;
  children: ReactNode;
}) {
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={pending} variant={destructive ? "destructive" : "default"}>
            {submitLabel}
          </SubmitButton>
        </>
      }
    >
      {children}
    </ResponsiveDialog>
  );
}

function Unmapped({ text }: { text: string | null }) {
  return text ? (
    <Alert variant="destructive" className="bg-destructive-soft">
      <AlertDescription className="text-foreground">{text}</AlertDescription>
    </Alert>
  ) : null;
}

function useDialogForm<V extends FieldValues>(schema: Parameters<typeof zodResolver>[0], defaults: V) {
  const formId = useId();
  const [alert, setAlert] = useState<string | null>(null);
  const form = useForm<V>({ resolver: zodResolver(schema as never) as never, defaultValues: defaults as never });
  const fail = (p: Problem, map?: Record<string, string>) => {
    const unmapped = applyServerErrors(form, map ? remapProblem(p, map) : p);
    setAlert(unmapped.length ? unmapped.join(" ") : null);
  };
  return { formId, form, alert, setAlert, fail, c: form.control as unknown as Control<FieldValues> };
}

const toastFor: Partial<Record<RequestStatus, string>> = { completed: "Request marked complete", in_progress: "Job started" };

function StatusDialog({ ctx, request, onClose, settle, preset }: DialogProps & { preset?: RequestStatus }) {
  const options = request.allowedTransitions;
  const { formId, form, alert, fail, c } = useDialogForm(statusSchema, {
    to: preset && options.includes(preset) ? preset : options.length === 1 ? options[0]! : "",
    note: "",
    photos: [] as UploadedFile[],
  });
  const to = useWatch({ control: c, name: "to" }) as string;
  const uploader = useMemo(() => makeUploader(ctx.campId, "maintenance_photo"), [ctx.campId]);
  const submit = form.handleSubmit(async (v) => {
    const files = v.photos as UploadedFile[];
    if (files.some((f) => f.status === "uploading"))
      return fail({ status: 422, code: "x", title: "", detail: "Wait for photos to finish uploading." });
    const res = await statusAction(
      ctx.campId,
      request.id,
      {
        to: v.to as RequestStatus,
        note: v.note.trim() || undefined,
        photoUploadIds: files.filter((f) => f.uploadId).map((f) => f.uploadId!),
      },
      request.version,
    );
    const label = statusLabels[v.to as RequestStatus];
    settle(
      res,
      preset === "completed"
        ? "Request marked complete"
        : toastFor[v.to as RequestStatus] && preset
          ? toastFor[v.to as RequestStatus]!
          : `Status updated to ${label}`,
      (p) => fail(p),
    );
  });
  const noteLabel =
    to === "awaiting_parts_or_access" ? "What are you waiting for?" : to === "completed" ? "What did you do?" : "Note (optional)";
  return (
    <Shell
      title={preset === "completed" ? `Mark ${request.reference} complete` : `Update status of ${request.reference}`}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Update status"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <RadioCardField name="to" control={c} label="New status" options={options.map((s) => ({ value: s, title: statusLabels[s] }))} />
        <TextareaField name="note" control={c} label={noteLabel} rows={3} />
        {to === "completed" ? (
          <FileField
            name="photos"
            control={c}
            label="Completion photos (optional)"
            description="Location data is removed from photos."
            accept={PHOTO_TYPES}
            maxFiles={MAX_PHOTOS}
            maxSizeBytes={MAX_PHOTO_BYTES}
            uploader={uploader}
            dropLabel="Add photos"
          />
        ) : null}
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

const crewPeople = (crew: CrewMember[]) =>
  crew.map((m) => ({ id: m.id, name: `${m.name}${m.active ? ` (${m.open} open)` : " (inactive)"}` }));

function AssignDialog({ ctx, request, onClose, settle }: DialogProps) {
  const { formId, form, alert, fail, c } = useDialogForm(assignSchema, { assigneeId: request.assignee?.id ?? "", note: "" });
  const submit = form.handleSubmit(async (v) => {
    const res = await assignAction(ctx.campId, request.id, { assigneeId: v.assigneeId, note: v.note.trim() || undefined }, request.version);
    const name = ctx.crew.find((m) => m.id === v.assigneeId)?.name.split(" ")[0] ?? "the crew member";
    settle(res, `Request assigned to ${name}`, (p) => fail(p));
  });
  return (
    <Shell
      title={request.assignee ? `Reassign ${request.reference}` : `Assign ${request.reference}`}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Assign"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <PersonField name="assigneeId" control={c} label="Crew member" people={crewPeople(ctx.crew)} />
        <TextareaField name="note" control={c} label="Note to crew (optional)" rows={3} />
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

function BulkAssignDialog({
  ctx,
  items,
  onClose,
  onDone,
}: {
  ctx: Ctx;
  items: { requestId: string; version: number }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(assignSchema, { assigneeId: "", note: "" });
  const submit = form.handleSubmit(async (v) => {
    const res = await bulkAssignAction(ctx.campId, { assigneeId: v.assigneeId, note: v.note.trim() || undefined, items });
    if (!res.ok) return fail(res.problem);
    const ok = res.data.results.filter((x) => x.ok).length;
    const failed = res.data.results.filter((x) => !x.ok);
    if (ok) toast.add({ title: `${ok} request${ok === 1 ? "" : "s"} assigned`, type: "success" });
    onDone();
    if (failed.length) setAlert(`Not assigned: ${failed.map((f) => f.detail ?? f.reference).join("; ")}.`);
    else onClose();
  });
  return (
    <Shell
      title={`Assign ${items.length} selected request${items.length === 1 ? "" : "s"}`}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Assign selected"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <PersonField name="assigneeId" control={c} label="Crew member" people={crewPeople(ctx.crew)} />
        <TextareaField name="note" control={c} label="Note to crew (optional)" rows={3} />
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

function PriorityDialog({ ctx, request, onClose, settle }: DialogProps) {
  const { formId, form, alert, fail, c } = useDialogForm(prioritySchema, { priority: request.priority ?? "" });
  const submit = form.handleSubmit(async (v) => {
    const res = await triageAction(ctx.campId, request.id, { priority: v.priority as Priority }, request.version);
    settle(res, "Priority updated", (p) => fail(p));
  });
  return (
    <Shell
      title={`Prioritise ${request.reference}`}
      description="Priority is separate from the resident's urgency."
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Save priority"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <SelectField name="priority" control={c} label="Priority" options={priorities.map((p) => ({ value: p, label: p }))} />
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

const WINDOW_RANGE = { morning: ["08:00", "12:00"], afternoon: ["12:00", "17:00"], evening: ["17:00", "20:00"] } as const;
const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function outsidePreferred(r: MaintenanceRequest, date: string, start: string, end: string): boolean {
  if (r.accessTimes.anyTime || !date || !start || !end) return false;
  const day = WEEKDAY_KEYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
  return !r.accessTimes.slots.some(
    (s) => s.weekdays.includes(day) && start >= WINDOW_RANGE[s.window][0] && end <= WINDOW_RANGE[s.window][1],
  );
}

function ScheduleDialog({ ctx, request, onClose, settle }: DialogProps) {
  const [today] = useState(() => localDateInZone(new Date(), ctx.timeZone));
  const sv = request.scheduledVisit;
  const { formId, form, alert, fail, c } = useDialogForm(scheduleSchema(today), {
    date: sv?.date ?? "",
    start: sv?.start ?? "",
    end: sv?.end ?? "",
  });
  const [date, start, end] = useWatch({ control: c, name: ["date", "start", "end"] }) as string[];
  const submit = form.handleSubmit(async (v) => {
    const res = await triageAction(
      ctx.campId,
      request.id,
      { scheduledVisit: { date: v.date, start: v.start, end: v.end } },
      request.version,
    );
    settle(res, "Visit scheduled", (p) => fail(p));
  });
  return (
    <Shell
      title={`Schedule a visit for ${request.reference}`}
      description="The household and the crew are told."
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Schedule visit"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <DateField name="date" control={c} label="Visit date" disabled={(d) => d.toISOString().slice(0, 10) < today} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TimeField name="start" control={c} label="Visit window start" from="07:00" to="21:00" />
          <TimeField name="end" control={c} label="Visit window end" from="07:00" to="21:00" />
        </div>
        {outsidePreferred(request, date ?? "", start ?? "", end ?? "") ? (
          <Alert className="border-attention bg-attention-soft">
            <AlertDescription className="text-foreground">
              This is outside the household&apos;s preferred times. They&apos;ll be asked to confirm in the thread.
            </AlertDescription>
          </Alert>
        ) : null}
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

function ReasonDialog({ ctx, request, onClose, settle, mode }: DialogProps & { mode: "escalate" | "reopen" }) {
  const who = request.viewerRole === "household" ? "household" : "coordinator";
  const { formId, form, alert, fail, c } = useDialogForm(mode === "escalate" ? escalateSchema : reopenSchema(who), { reason: "" });
  const submit = form.handleSubmit(async (v) => {
    const res =
      mode === "escalate"
        ? await escalateAction(ctx.campId, request.id, v.reason, request.version)
        : await reopenAction(ctx.campId, request.id, v.reason, request.version);
    settle(res, mode === "escalate" ? "Request escalated" : "Request reopened", (p) => fail(p));
  });
  return (
    <Shell
      title={mode === "escalate" ? `Escalate ${request.reference}` : `Reopen ${request.reference}`}
      description={
        mode === "escalate" ? "Camp admins and the rule's escalation recipients are told." : "The request goes back to the crew."
      }
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel={mode === "escalate" ? "Escalate" : "Reopen request"}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField
          name="reason"
          control={c}
          label={mode === "escalate" ? "Escalation reason" : who === "household" ? "What still isn't working?" : "Reopen reason"}
          rows={3}
        />
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

function EditDialog({ ctx, request, onClose, settle }: DialogProps) {
  const { formId, form, alert, fail, c } = useDialogForm(editDetailsSchema, {
    description: request.description,
    locationDetails: request.location.details ?? "",
    anyTime: request.accessTimes.anyTime,
    slots:
      request.accessTimes.anyTime || !request.accessTimes.slots.length
        ? [{ weekdays: [], window: "" }]
        : request.accessTimes.slots.map((s) => ({ weekdays: [...s.weekdays], window: s.window as string })),
    someoneHome: request.someoneHome,
    accessNotes: request.accessNotes ?? "",
  });
  const submit = form.handleSubmit(async (v) => {
    const res = await editRequestAction(
      ctx.campId,
      request.id,
      {
        description: v.description,
        locationDetails: v.locationDetails,
        accessTimes: toAccessTimes(v),
        someoneHome: v.someoneHome,
        accessNotes: v.accessNotes,
      },
      request.version,
    );
    settle(res, "Request updated", (p) => fail(p, {}));
  });
  return (
    <Shell
      title={`Edit ${request.reference}`}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Save changes"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="description" control={c} label="Description" rows={4} />
        <TextField name="locationDetails" control={c} label="Location details (optional)" />
        <AccessTimesField control={form.control as never} />
        {request.location.type === "house" ? <SwitchField name="someoneHome" control={c} label="Someone must be home" /> : null}
        <TextareaField
          name="accessNotes"
          control={c}
          label="Access notes (optional)"
          rows={3}
          description="Don't include door, gate or alarm codes. The crew will arrange access in the thread."
        />
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

function PhotosDialog({ ctx, request, onClose, settle }: DialogProps) {
  const uploader = useMemo(() => makeUploader(ctx.campId, "maintenance_photo"), [ctx.campId]);
  const { formId, form, alert, fail, c } = useDialogForm(z.object({ photos: z.array(z.any()) }), { photos: [] as UploadedFile[] });
  const submit = form.handleSubmit(async (v) => {
    const files = v.photos as UploadedFile[];
    if (!files.length) return fail({ status: 422, code: "x", title: "", detail: "Add at least one photo." });
    if (files.some((f) => f.status === "uploading"))
      return fail({ status: 422, code: "x", title: "", detail: "Wait for photos to finish uploading." });
    const res = await addPhotosAction(
      ctx.campId,
      request.id,
      files.filter((f) => f.uploadId).map((f) => f.uploadId!),
    );
    settle(res, "Photos added", (p) => fail(p));
  });
  return (
    <Shell
      title={`Add photos to ${request.reference}`}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Add photos"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FileField
          name="photos"
          control={c}
          label="Photos"
          description="Location data is removed from photos."
          accept={PHOTO_TYPES}
          maxFiles={MAX_PHOTOS}
          maxSizeBytes={MAX_PHOTO_BYTES}
          uploader={uploader}
          dropLabel="Add photos"
        />
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}

const confirmCopy = {
  cancel: {
    title: "Cancel this request?",
    description: "The maintenance team will stop working on it.",
    label: "Cancel request",
    toast: "Request cancelled",
    destructive: true,
  },
  confirm: {
    title: "Confirm the problem is fixed?",
    description: "The request will close. You can reopen it within 14 days.",
    label: "Confirm fixed",
    toast: "Request closed",
    destructive: false,
  },
  close: {
    title: "",
    description: "The resident can still reopen it for 14 days after completion.",
    label: "Close request",
    toast: "Request closed",
    destructive: false,
  },
  clear: {
    title: "",
    description: "The request stays open with its crew.",
    label: "Clear escalation",
    toast: "Escalation cleared",
    destructive: false,
  },
} as const;

function ConfirmAction({ ctx, request, onClose, settle, mode }: DialogProps & { mode: "cancel" | "confirm" | "close" | "clear" }) {
  const formId = useId();
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const copy = confirmCopy[mode];
  const title =
    mode === "close" ? `Close ${request.reference}?` : mode === "clear" ? `Clear the escalation on ${request.reference}?` : copy.title;
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    const res: ActionResult<unknown> =
      mode === "cancel"
        ? await cancelRequestAction(ctx.campId, request.id, request.version)
        : mode === "confirm"
          ? await confirmResolvedAction(ctx.campId, request.id, request.version)
          : mode === "close"
            ? await closeAction(ctx.campId, request.id, request.version)
            : await triageAction(ctx.campId, request.id, { escalated: false }, request.version);
    setPending(false);
    settle(res, copy.toast, (p) => setAlert(p.detail ?? p.title));
  };
  return (
    <Shell
      title={title}
      description={copy.description}
      onClose={onClose}
      formId={formId}
      pending={pending}
      submitLabel={copy.label}
      destructive={copy.destructive}
    >
      <form id={formId} noValidate onSubmit={run}>
        <Unmapped text={alert} />
      </form>
    </Shell>
  );
}
