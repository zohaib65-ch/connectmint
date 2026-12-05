"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFieldArray } from "react-hook-form";
import { ArrowDownIcon, ArrowUpIcon, ClipboardListIcon, FileTextIcon, ListChecksIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { PersonField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ActionItem, AttendanceStatus, MeetingDetail as Detail, Minutes } from "@/lib/api/domains/meetings/types";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { useOnline } from "@/hooks/use-online";
import {
  addActionItemAction,
  addAddendumAction,
  approveMinutesAction,
  completeActionItemAction,
  saveAgendaAction,
  saveAttendanceAction,
  saveMinutesAction,
} from "../actions";
import { actionItemSchema, addendumSchema, agendaSchema, type AgendaValues } from "../schemas";
import { DialogShell, Unmapped, newKey, useDialogForm } from "./common";
import { pickerDate } from "./MeetingDialog";

type Tab = "agenda" | "attendance" | "minutes" | "actions";
type Ctx = { campId: string; committeeId: string; timeZone: string };

const OFFLINE = "You're offline. Connect to edit this meeting.";

function conflictToast(detail?: string) {
  toast.add({ title: "Someone else updated this", description: detail ?? "Review the latest version, then save again.", type: "error" });
}

/** COM-09 Meeting: agenda, attendance, minutes and action items. */
export function MeetingDetail({ ctx, meeting, initialTab }: { ctx: Ctx; meeting: Detail; initialTab?: Tab }) {
  const online = useOnline();
  const tab: Tab = initialTab ?? (meeting.started ? "minutes" : "agenda");
  const where = meeting.place;
  return (
    <div className="flex w-full max-w-[960px] flex-col gap-4">
      <OfflineBanner />
      <div className="flex flex-col gap-2">
        <StatusBadge status={meeting.status} className="self-start" />
        <MetaList
          items={[
            { label: "Date", value: <DateText value={meeting.startsAt} format="dateLong" timeZone={ctx.timeZone} /> },
            { label: "Time", value: <DateText value={meeting.startsAt} end={meeting.endsAt} format="timeRange" timeZone={ctx.timeZone} /> },
            ...(where ? [{ label: "Place", value: where }] : []),
            ...(meeting.onlineUrl
              ? [
                  {
                    label: "Online link",
                    value: (
                      <a href={meeting.onlineUrl} target="_blank" rel="noreferrer" className="break-all text-primary underline-offset-4 hover:underline">
                        {meeting.onlineUrl}
                      </a>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>
      {meeting.status === "cancelled" ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertTitle>
            This meeting was cancelled
            {meeting.cancelledAt ? <> on {formatInZone(meeting.cancelledAt, "weekday", ctx.timeZone)}</> : null}.
          </AlertTitle>
          {meeting.cancelReason ? <AlertDescription className="text-foreground">Reason: {meeting.cancelReason}</AlertDescription> : null}
        </Alert>
      ) : null}
      {!online ? (
        <Alert>
          <AlertDescription>{OFFLINE}</AlertDescription>
        </Alert>
      ) : null}
      <Tabs defaultValue={tab}>
        <div className="-mx-4 overflow-x-auto px-4">
          <TabsList>
            <TabsTrigger value="agenda" className="min-h-10">Agenda</TabsTrigger>
            <TabsTrigger value="attendance" className="min-h-10">Attendance</TabsTrigger>
            <TabsTrigger value="minutes" className="min-h-10">Minutes</TabsTrigger>
            <TabsTrigger value="actions" className="min-h-10">Action items</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="agenda" className="pt-4">
          <AgendaTab ctx={ctx} meeting={meeting} />
        </TabsContent>
        <TabsContent value="attendance" className="pt-4">
          <AttendanceTab ctx={ctx} meeting={meeting} />
        </TabsContent>
        <TabsContent value="minutes" className="pt-4">
          <MinutesTab ctx={ctx} meeting={meeting} />
        </TabsContent>
        <TabsContent value="actions" className="pt-4">
          <ActionsTab ctx={ctx} meeting={meeting} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------- agenda ----------

const minuteOptions = ["5", "10", "15", "20", "30", "45", "60"].map((m) => ({ value: m, label: `${m} minutes` }));

function AgendaTab({ ctx, meeting }: { ctx: Ctx; meeting: Detail }) {
  const editable = meeting.viewer.canManage && meeting.status === "scheduled";
  const [editing, setEditing] = useState(false);
  if (!editable || (!editing && meeting.agenda.length > 0)) {
    return (
      <div className="flex flex-col gap-3">
        {meeting.agenda.length === 0 ? (
          <EmptyState icon={ClipboardListIcon} title="The agenda shows here" description="No items have been added yet." />
        ) : (
          <ol className="flex flex-col divide-y rounded-card border bg-card shadow-card">
            {meeting.agenda.map((a, i) => (
              <li key={a.id} className="flex gap-3 p-3">
                <span className="w-6 shrink-0 font-heading tabular">{i + 1}.</span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{a.title}</span>
                  <span className="text-sm text-muted-foreground">
                    {[a.presenter?.name, a.minutes ? `${a.minutes} minutes` : null].filter(Boolean).join(", ")}
                  </span>
                  {a.notes ? <span className="text-sm">{a.notes}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        )}
        {editable ? (
          <Button variant="outline" className="h-11 self-start" onClick={() => setEditing(true)}>
            {meeting.agenda.length ? "Edit agenda" : (
              <>
                <PlusIcon aria-hidden />
                Add agenda item
              </>
            )}
          </Button>
        ) : null}
      </div>
    );
  }
  return <AgendaEditor ctx={ctx} meeting={meeting} onDone={() => setEditing(false)} />;
}

function AgendaEditor({ ctx, meeting, onDone }: { ctx: Ctx; meeting: Detail; onDone: () => void }) {
  const router = useRouter();
  const online = useOnline();
  const defaults: AgendaValues = {
    items: meeting.agenda.length
      ? meeting.agenda.map((a) => ({ id: a.id, title: a.title, presenterId: a.presenter?.id ?? "", minutes: a.minutes ? String(a.minutes) : "", notes: a.notes ?? "" }))
      : [{ title: "", presenterId: "", minutes: "", notes: "" }],
  };
  const { formId, form, alert, fail, c } = useDialogForm(agendaSchema, defaults);
  const items = useFieldArray({ control: form.control, name: "items" });
  const people = meeting.members.map((p) => ({ id: p.id, name: p.name }));
  const submit = form.handleSubmit(async (raw) => {
    const v = raw as AgendaValues;
    const res = await saveAgendaAction(
      ctx.campId,
      ctx.committeeId,
      meeting.id,
      v.items.map((i) => ({ id: i.id, title: i.title.trim(), presenterId: i.presenterId || undefined, minutes: i.minutes ? Number(i.minutes) : undefined, notes: i.notes.trim() || undefined })),
      meeting.agendaVersion,
    );
    if (res.ok) {
      toast.add({ title: "Agenda saved", type: "success" });
      onDone();
      router.refresh();
    } else if (res.problem.status === 412) {
      toast.add({ title: "Agenda not saved", description: "Someone else updated the agenda. Review the latest version, then save again.", type: "error" });
      onDone();
      router.refresh();
    } else if (res.problem.status === 409) {
      conflictToast(res.problem.detail);
      router.refresh();
    } else fail(res.problem);
  });
  return (
    <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
      <ol className="flex flex-col gap-4">
        {items.fields.map((f, i) => (
          <li key={f.id} className="flex flex-col gap-3 rounded-card border bg-card p-3 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <span className="font-heading tabular">Item {i + 1}</span>
              <span className="flex gap-1">
                <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Move item ${i + 1} up`} disabled={i === 0} onClick={() => items.move(i, i - 1)}>
                  <ArrowUpIcon aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Move item ${i + 1} down`}
                  disabled={i === items.fields.length - 1}
                  onClick={() => items.move(i, i + 1)}
                >
                  <ArrowDownIcon aria-hidden />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove item ${i + 1}`} onClick={() => items.remove(i)}>
                  <Trash2Icon aria-hidden />
                </Button>
              </span>
            </div>
            <TextField name={`items.${i}.title`} control={c} label="Agenda item title" />
            <div className="grid gap-3 sm:grid-cols-2">
              <PersonField name={`items.${i}.presenterId`} control={c} label="Presenter" people={people} />
              <SelectField name={`items.${i}.minutes`} control={c} label="Minutes allotted" options={minuteOptions} />
            </div>
            <TextareaField name={`items.${i}.notes`} control={c} label="Item notes" />
          </li>
        ))}
      </ol>
      {items.fields.length < 20 ? (
        <Button type="button" variant="outline" className="h-11 self-start" onClick={() => items.append({ title: "", presenterId: "", minutes: "", notes: "" })}>
          <PlusIcon aria-hidden />
          Add agenda item
        </Button>
      ) : null}
      <Unmapped text={alert} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton form={formId} className="h-11" pending={form.formState.isSubmitting} disabledReason={online ? undefined : OFFLINE}>
          Save agenda
        </SubmitButton>
        <Button type="button" variant="outline" className="h-11" onClick={onDone} disabled={form.formState.isSubmitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

// ---------- attendance ----------

const statusLabel: Record<Exclude<AttendanceStatus, "unrecorded">, string> = { present: "Present", apologies: "Apologies", absent: "Absent" };

function AttendanceTab({ ctx, meeting }: { ctx: Ctx; meeting: Detail }) {
  const router = useRouter();
  const online = useOnline();
  const [values, setValues] = useState<Record<string, AttendanceStatus>>(() => Object.fromEntries(meeting.attendance.map((a) => [a.membershipId, a.status])));
  const [pending, setPending] = useState(false);
  if (!meeting.attendanceOpen) return <p className="rounded-card border bg-card p-4 text-sm text-muted-foreground shadow-card">Attendance opens on the meeting day.</p>;
  const editable = meeting.viewer.canManage && meeting.status !== "cancelled";
  const count = (s: AttendanceStatus) => Object.values(values).filter((v) => v === s).length;
  const save = async () => {
    setPending(true);
    const entries = Object.entries(values)
      .filter((e): e is [string, Exclude<AttendanceStatus, "unrecorded">] => e[1] !== "unrecorded")
      .map(([membershipId, status]) => ({ membershipId, status }));
    const res = await saveAttendanceAction(ctx.campId, ctx.committeeId, meeting.id, entries, meeting.attendanceVersion);
    setPending(false);
    if (res.ok) toast.add({ title: "Attendance saved", type: "success" });
    else if (res.problem.status === 412 || res.problem.status === 409) conflictToast(res.problem.detail);
    else toast.add({ title: "Attendance not saved", description: res.problem.detail, type: "error" });
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="tabular text-sm" aria-live="polite">
        {count("present")} present, {count("apologies")} apologies, {count("absent")} absent
      </p>
      <ul className="flex flex-col divide-y rounded-card border bg-card shadow-card">
        {meeting.attendance.map((a) => {
          const labelId = `att-${a.membershipId.replace(/[^a-z0-9]/gi, "-")}`;
          return (
            <li key={a.membershipId} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <span id={labelId} className="font-medium">
                {a.person.name}
              </span>
              {editable ? (
                <ToggleGroup
                  variant="outline"
                  aria-labelledby={labelId}
                  value={values[a.membershipId] && values[a.membershipId] !== "unrecorded" ? [values[a.membershipId]!] : []}
                  onValueChange={(next: string[]) => setValues((v) => ({ ...v, [a.membershipId]: (next[0] as AttendanceStatus) ?? "unrecorded" }))}
                  disabled={!online}
                  className="grid w-full grid-cols-3 sm:w-auto"
                >
                  {(["present", "apologies", "absent"] as const).map((s) => (
                    <ToggleGroupItem key={s} value={s} className="min-h-11">
                      {statusLabel[s]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              ) : (
                <span className="text-sm text-muted-foreground">{values[a.membershipId] === "unrecorded" ? "Not recorded" : statusLabel[values[a.membershipId] as "present"]}</span>
              )}
            </li>
          );
        })}
      </ul>
      {editable ? (
        <SubmitButton type="button" className="h-11 self-start" pending={pending} onClick={save} disabledReason={online ? undefined : OFFLINE}>
          Save attendance
        </SubmitButton>
      ) : null}
    </div>
  );
}

// ---------- minutes ----------

const draftKey = (meetingId: string, personId: string) => `cm:minutes:${meetingId}:${personId}`;

function MinutesTab({ ctx, meeting }: { ctx: Ctx; meeting: Detail }) {
  const { minutes, viewer } = meeting;
  const [started, setStarted] = useState(minutes.status !== "none");
  const [prefill, setPrefill] = useState<string | null>(null);
  if (minutes.status === "approved") return <ApprovedMinutes ctx={ctx} meeting={meeting} prefill={prefill} onPrefillUsed={() => setPrefill(null)} />;
  if (!viewer.canDraftMinutes) {
    return minutes.status === "draft" && minutes.body ? (
      <div className="flex flex-col gap-2">
        <StatusBadge status="draft" />
        <p className="measure whitespace-pre-wrap rounded-card border bg-card p-4 shadow-card">{minutes.body}</p>
      </div>
    ) : (
      <EmptyState icon={FileTextIcon} title="Minutes show here after the meeting" description="No one has started them yet." />
    );
  }
  if (!started)
    return (
      <EmptyState
        icon={FileTextIcon}
        title="Minutes show here after the meeting"
        description="No one has started them yet."
        action={
          <Button className="h-11" onClick={() => setStarted(true)}>
            Start minutes
          </Button>
        }
      />
    );
  return <MinutesEditor key={minutes.version} ctx={ctx} meeting={meeting} onApprovedElsewhere={(text) => setPrefill(text)} />;
}

function MinutesEditor({ ctx, meeting, onApprovedElsewhere }: { ctx: Ctx; meeting: Detail; onApprovedElsewhere: (text: string) => void }) {
  const router = useRouter();
  const online = useOnline();
  const [body, setBody] = useState(meeting.minutes.body ?? "");
  const [version, setVersion] = useState(meeting.minutes.version);
  const [savedAt, setSavedAt] = useState<string | undefined>(meeting.minutes.savedAt);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [restore, setRestore] = useState<{ body: string; at: string } | null>(null);
  const [lastSaved, setLastSaved] = useState(meeting.minutes.body ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = draftKey(meeting.id, meeting.viewer.personId);

  // Offer back a local draft kept while offline.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const d = JSON.parse(raw) as { body: string; at: string };
        if (d.body !== (meeting.minutes.body ?? "")) void Promise.resolve().then(() => setRestore(d));
        else window.localStorage.removeItem(key);
      }
    } catch {
      // storage unavailable
    }
  }, [key, meeting.minutes.body]);

  const save = useCallback(
    async (manual: boolean) => {
      if (timer.current) clearTimeout(timer.current);
      if (body.length > 20000) {
        setError("Minutes can be up to 20,000 characters.");
        return;
      }
      if (!manual && body === lastSaved) return;
      if (!navigator.onLine) {
        window.localStorage.setItem(key, JSON.stringify({ body, at: new Date().toISOString() }));
        return;
      }
      setState("saving");
      const res = await saveMinutesAction(ctx.campId, ctx.committeeId, meeting.id, body, version);
      if (res.ok) {
        setLastSaved(body);
        setVersion(res.data.version);
        setSavedAt(res.data.savedAt);
        setState("idle");
        setError(null);
        window.localStorage.removeItem(key);
        if (manual) toast.add({ title: "Minutes saved", type: "success" });
        return;
      }
      setState("idle");
      if (res.problem.code === "minutes_approved") {
        toast.add({ title: "Minutes already approved", description: "These minutes were approved while you were editing. Add an addendum instead.", type: "error" });
        onApprovedElsewhere(body);
        router.refresh();
        return;
      }
      if (res.problem.status === 412) {
        conflictToast(res.problem.detail);
        router.refresh();
        return;
      }
      if (res.problem.status === 422) {
        setError(res.problem.errors?.[0]?.message ?? res.problem.detail ?? null);
        return;
      }
      setState("failed");
    },
    [body, version, lastSaved, ctx.campId, ctx.committeeId, meeting.id, key, onApprovedElsewhere, router],
  );

  const onChange = (next: string) => {
    setBody(next);
    if (state === "failed") setState("idle");
    if (!navigator.onLine) {
      window.localStorage.setItem(key, JSON.stringify({ body: next, at: new Date().toISOString() }));
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(false), 3000);
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const approve = async () => {
    const res = await approveMinutesAction(ctx.campId, ctx.committeeId, meeting.id, version, newKey());
    if (res.ok) {
      toast.add({ title: "Minutes approved", type: "success" });
    } else if (res.problem.code === "already_decided" || res.problem.status === 412) {
      conflictToast(res.problem.detail);
    } else {
      toast.add({ title: "Minutes not approved", description: res.problem.detail, type: "error" });
    }
    router.refresh();
  };

  const dirty = body !== lastSaved;
  const canApprove = meeting.viewer.canApproveMinutes;
  const emptyBody = !body.trim();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <StatusBadge status="draft" />
        <span className="text-sm text-muted-foreground" aria-live="polite">
          {state === "saving" ? "Saving" : savedAt && !dirty ? `Draft saved at ${formatInZone(savedAt, "time", ctx.timeZone)}` : dirty ? "Unsaved changes" : null}
        </span>
      </div>
      {restore ? (
        <Alert>
          <AlertTitle>You have unsaved minutes from {formatInZone(restore.at, "time", ctx.timeZone)}. Restore them?</AlertTitle>
          <AlertDescription className="flex gap-2 pt-2">
            <Button
              size="sm"
              onClick={() => {
                setBody(restore.body);
                setRestore(null);
              }}
            >
              Restore
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                window.localStorage.removeItem(key);
                setRestore(null);
              }}
            >
              Discard
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="minutes-body">Minutes</FieldLabel>
        <Textarea
          id="minutes-body"
          value={body}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => void save(false)}
          aria-invalid={!!error}
          className="min-h-[50vh] font-normal"
          readOnly={false}
        />
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      {state === "failed" ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertDescription className="text-foreground">Draft not saved. We&apos;ll retry when you keep typing, or select Save draft.</AlertDescription>
        </Alert>
      ) : null}
      <div className="sticky bottom-0 flex flex-wrap items-start gap-2 border-t bg-background py-3">
        <SubmitButton type="button" variant="outline" className="h-11" pending={state === "saving"} onClick={() => void save(true)} disabledReason={online ? undefined : OFFLINE}>
          Save draft
        </SubmitButton>
        {canApprove ? (
          !meeting.started ? (
            <SubmitButton type="button" className="h-11" pending={false} disabledReason="You can approve minutes after the meeting.">
              Approve minutes
            </SubmitButton>
          ) : emptyBody || dirty ? (
            <SubmitButton
              type="button"
              className="h-11"
              pending={state === "saving"}
              disabledReason={online ? undefined : OFFLINE}
              onClick={() => {
                if (emptyBody) setError("Write the minutes before approving them.");
                else void save(true);
              }}
            >
              {emptyBody ? "Approve minutes" : "Save, then approve"}
            </SubmitButton>
          ) : (
            <ConfirmDialog
              trigger={
                <Button className="h-11" disabled={!online}>
                  Approve minutes
                </Button>
              }
              title="Approve these minutes?"
              description="Approved minutes can't be edited. Later corrections are added as addenda."
              confirmLabel="Approve minutes"
              onConfirm={approve}
            />
          )
        ) : null}
      </div>
    </div>
  );
}

function ApprovedMinutes({ ctx, meeting, prefill, onPrefillUsed }: { ctx: Ctx; meeting: Detail; prefill: string | null; onPrefillUsed: () => void }) {
  const m: Minutes = meeting.minutes;
  const [open, setOpen] = useState(prefill !== null && meeting.viewer.canApproveMinutes);
  const online = useOnline();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status="approved" />
        {m.approvedBy && m.approvedAt ? (
          <span className="text-sm text-muted-foreground">
            Approved by {m.approvedBy.name} on {formatInZone(m.approvedAt, "weekday", ctx.timeZone)}
          </span>
        ) : null}
      </div>
      <p className="measure whitespace-pre-wrap rounded-card border bg-card p-4 shadow-card">{m.body}</p>
      {prefill !== null && !meeting.viewer.canApproveMinutes ? (
        <Alert>
          <AlertTitle>Your unsaved text</AlertTitle>
          <AlertDescription>
            <p>These minutes were approved while you were editing. Ask the chair to add your correction as an addendum.</p>
            <Textarea readOnly value={prefill} className="mt-2" aria-label="Your unsaved text" />
          </AlertDescription>
        </Alert>
      ) : null}
      {m.addenda.length ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-base">Addenda</h3>
          <ul className="flex flex-col gap-2">
            {m.addenda.map((a) => (
              <li key={a.id} className="rounded-card border bg-card p-3 shadow-card">
                <p className="measure whitespace-pre-wrap">{a.body}</p>
                <p className="text-sm text-muted-foreground">
                  {a.author.name}, <DateText value={a.createdAt} format="date" timeZone={ctx.timeZone} />
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {meeting.viewer.canApproveMinutes ? (
        <span className="inline-flex flex-col items-start gap-1">
          <Button variant="outline" className="h-11" disabled={!online} onClick={() => setOpen(true)}>
            Add addendum
          </Button>
          {!online ? <span className="text-[13px] text-muted-foreground">{OFFLINE}</span> : null}
        </span>
      ) : null}
      {open ? (
        <AddendumDialog
          ctx={ctx}
          meetingId={meeting.id}
          initial={prefill ?? ""}
          onClose={() => {
            setOpen(false);
            onPrefillUsed();
          }}
        />
      ) : null}
    </div>
  );
}

function AddendumDialog({ ctx, meetingId, initial, onClose }: { ctx: Ctx; meetingId: string; initial: string; onClose: () => void }) {
  const router = useRouter();
  const { formId, form, alert, fail, c } = useDialogForm(addendumSchema, { body: initial });
  const submit = form.handleSubmit(async (v) => {
    const res = await addAddendumAction(ctx.campId, ctx.committeeId, meetingId, (v as { body: string }).body.trim());
    if (res.ok) {
      toast.add({ title: "Addendum added", type: "success" });
      onClose();
      router.refresh();
    } else fail(res.problem);
  });
  return (
    <DialogShell title="Add addendum" description="Addenda are listed below the approved minutes with your name and the date." onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Add addendum">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="body" control={c} label="Addendum" rows={5} />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

// ---------- action items ----------

function ActionsTab({ ctx, meeting }: { ctx: Ctx; meeting: Detail }) {
  const router = useRouter();
  const online = useOnline();
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState(false);
  const tick = async (item: ActionItem, done: boolean) => {
    setOverrides((o) => ({ ...o, [item.id]: done }));
    const res = await completeActionItemAction(ctx.campId, ctx.committeeId, item.id, done, newKey());
    if (!res.ok) {
      setOverrides((o) => ({ ...o, [item.id]: item.done }));
      toast.add({ title: "Action item not updated", description: res.problem.detail, type: "error" });
    }
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-3">
      {meeting.actionItems.length === 0 ? (
        <EmptyState icon={ListChecksIcon} title="Action items from this meeting show here" description="None were recorded." />
      ) : (
        <ul className="flex flex-col divide-y rounded-card border bg-card shadow-card">
          {meeting.actionItems.map((a) => {
            const done = overrides[a.id] ?? a.done;
            const canTick = online && (a.assignee.id === meeting.viewer.personId || meeting.viewer.canManage);
            const labelId = `ai-${a.id}`;
            return (
              <li key={a.id} className="flex min-h-11 items-start gap-3 p-3">
                <Checkbox checked={done} disabled={!canTick} aria-labelledby={labelId} onCheckedChange={(v) => void tick(a, v === true)} className="mt-1" />
                <span className="flex flex-col gap-0.5">
                  <span id={labelId} className={done ? "text-muted-foreground line-through" : "font-medium"}>
                    {a.title}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {a.assignee.id === meeting.viewer.personId ? "You" : a.assignee.name}
                    {a.dueDate ? (
                      <>
                        {", due "}
                        <DateText value={a.dueDate} format="date" timeZone="UTC" />
                      </>
                    ) : null}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {meeting.viewer.canManage ? (
        <span className="inline-flex flex-col items-start gap-1">
          <Button variant="outline" className="h-11" disabled={!online} onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden />
            Add action item
          </Button>
          {!online ? <span className="text-[13px] text-muted-foreground">{OFFLINE}</span> : null}
        </span>
      ) : null}
      {adding ? <ActionItemDialog ctx={ctx} meeting={meeting} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function ActionItemDialog({ ctx, meeting, onClose }: { ctx: Ctx; meeting: Detail; onClose: () => void }) {
  const router = useRouter();
  const meetingDate = localDateInZone(meeting.startsAt, ctx.timeZone);
  const { formId, form, alert, fail, c } = useDialogForm(actionItemSchema(meetingDate), { title: "", assigneeId: "", dueDate: "" });
  const submit = form.handleSubmit(async (raw) => {
    const v = raw as { title: string; assigneeId: string; dueDate: string };
    const res = await addActionItemAction(ctx.campId, ctx.committeeId, meeting.id, { title: v.title.trim(), assigneeId: v.assigneeId, dueDate: v.dueDate || undefined });
    if (res.ok) {
      toast.add({ title: "Action item added", type: "success" });
      onClose();
      router.refresh();
    } else fail(res.problem);
  });
  return (
    <DialogShell title="Add action item" onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Add action item">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="title" control={c} label="Action item title" />
        <PersonField name="assigneeId" control={c} label="Assignee" people={meeting.members.map((p) => ({ id: p.id, name: p.name }))} />
        <DateField name="dueDate" control={c} label="Due date (optional)" disabled={(d) => pickerDate(d) < meetingDate} />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
