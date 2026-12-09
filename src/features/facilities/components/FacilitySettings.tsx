"use client";

import { z } from "zod";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch, type Control, type FieldValues } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDownIcon, MoreVerticalIcon, PackageIcon, PlusIcon } from "lucide-react";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, TimeSelect } from "@/components/forms/fields-advanced";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import type { Equipment, Facility, FacilityAuditEntry, FacilityStatus, OpeningHours } from "@/lib/api/domains/facilities/types";
import type { Problem } from "@/lib/api/problem";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { makeUploader } from "@/lib/uploads/upload";
import { DialogShell, OnlineOnlyPage, Unmapped, problemText, useAction, useDialogForm } from "../../common/client";
import { deleteEquipmentAction, saveEquipmentAction, setHoursAction, setStatusAction, updateFacilityAction } from "../actions";
import {
  WEEKDAYS,
  approvalExpiryOptions,
  bufferOptions,
  cutoffOptions,
  durationOptions,
  equipmentStatusBadge,
  equipmentStatusOptions,
  facilityStatusBadge,
  facilityTypeOptions,
  minNoticeOptions,
  slotOptions,
} from "../labels";

export type SettingsTab = "details" | "hours" | "rules" | "equipment";
type Ctx = { campId: string; base: string; timeZone: string; today: string };

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Unsaved-changes guard for closing or reloading the tab. */
function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}

/** A 412 means someone else saved first: say so and reload the latest values. */
function staleText(p: Problem) {
  return p.status === 412 ? "Someone else changed this facility. We loaded the latest version; check it and save again." : problemText(p);
}

/** FAC-04 Facilities tab, one facility (formerly FAC-05): details, opening hours, booking rules, equipment, status and activity for one facility. */
export function FacilitySettings({ ctx, tab, facility: f, activity }: { ctx: Ctx; tab: SettingsTab; facility: Facility; activity: FacilityAuditEntry[] }) {
  const href = (t: SettingsTab) => `${ctx.base}/facilities/manage?tab=facilities&facility=${f.id}&section=${t}`;
  const missing = [!f.setup.hoursSet && "opening hours", !f.setup.rulesSet && "booking rules"].filter(Boolean) as string[];
  return (
    <OnlineOnlyPage title="Facility settings need a connection" description="Changes save straight to the server. Reconnect to edit this facility.">
      <div className="flex flex-col gap-4">
        {f.status === "inactive" && missing.length ? (
          <Alert>
            <AlertTitle>Finish setup to open for booking</AlertTitle>
            <AlertDescription>Add {missing.join(" and ")}. Residents can&apos;t see this facility until you open it.</AlertDescription>
          </Alert>
        ) : null}
        <StatusPanel ctx={ctx} facility={f} />
        <NavTabs
          label="Facility settings"
          scroll
          active={tab}
          tabs={[
            { id: "details", label: "Details", href: href("details") },
            { id: "hours", label: "Opening hours", href: href("hours") },
            { id: "rules", label: "Booking rules", href: href("rules") },
            { id: "equipment", label: "Equipment", href: href("equipment"), count: f.equipment.length },
          ]}
        />
        {tab === "details" ? <DetailsForm key={f.version} ctx={ctx} facility={f} /> : null}
        {tab === "hours" ? <HoursForm key={f.version} ctx={ctx} facility={f} /> : null}
        {tab === "rules" ? <RulesForm key={f.version} ctx={ctx} facility={f} /> : null}
        {tab === "equipment" ? <EquipmentTab ctx={ctx} facility={f} /> : null}
        <Collapsible className="rounded-card border bg-card shadow-card">
          <CollapsibleTrigger render={<Button variant="ghost" className="w-full justify-between rounded-card px-4 py-3" />}>
            <span className="font-semibold text-primary">Activity</span>
            <ChevronDownIcon aria-hidden className="size-4" />
          </CollapsibleTrigger>
          <CollapsibleContent className="px-4 pb-4">
            {activity.length ? (
              <AuditTimeline
                timeZone={ctx.timeZone}
                entries={activity.map((a) => ({ id: a.id, actor: a.actor.name, action: a.action, at: a.at, reason: a.detail }))}
              />
            ) : (
              <p className="text-sm text-muted-foreground">No changes yet.</p>
            )}
          </CollapsibleContent>
        </Collapsible>
      </div>
    </OnlineOnlyPage>
  );
}

// ---------------------------------------------------------------- status

function StatusPanel({ ctx, facility: f }: { ctx: Ctx; facility: Facility }) {
  const { exec, pending } = useAction();
  const [dialog, setDialog] = useState<null | "close" | "deactivate">(null);
  const badge = facilityStatusBadge[f.status];
  const set = (status: FacilityStatus, success: string) =>
    exec("status", () => setStatusAction({ campId: ctx.campId, facilityId: f.id, version: f.version, status }), {
      success,
      onProblem: (p) => {
        toast.add({ title: staleText(p), type: "error" });
        return true;
      },
    });
  const blurb: Record<FacilityStatus, string> = {
    active: "Open for booking.",
    limited: "Open, with some equipment out of service.",
    closed_maintenance: f.reopensOn ? `Closed for maintenance until ${f.reopensOn}.` : "Closed for maintenance.",
    inactive: "Draft. Residents can't see it.",
  };
  return (
    <SectionCard
      title="Status"
      action={
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={pending} />}>
            Change status
            <ChevronDownIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {f.status !== "active" ? <DropdownMenuItem onClick={() => set("active", "Facility open for booking.")}>Open for booking</DropdownMenuItem> : null}
            {f.status === "active" ? <DropdownMenuItem onClick={() => set("limited", "Marked as partly working.")}>Mark partly working</DropdownMenuItem> : null}
            {f.status !== "closed_maintenance" && f.status !== "inactive" ? <DropdownMenuItem onClick={() => setDialog("close")}>Close for maintenance</DropdownMenuItem> : null}
            {f.status !== "inactive" ? (
              <DropdownMenuItem variant="destructive" onClick={() => setDialog("deactivate")}>
                Deactivate
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge status={badge.status} label={badge.label} />
        <span className="text-muted-foreground">{blurb[f.status]}</span>
      </div>
      {f.maintenanceNote ? <p className="mt-2 text-sm">{f.maintenanceNote}</p> : null}
      {dialog === "close" ? <CloseDialog ctx={ctx} facility={f} onClose={() => setDialog(null)} /> : null}
      <ConfirmDialog
        open={dialog === "deactivate"}
        onOpenChange={(o) => setDialog(o ? "deactivate" : null)}
        title={`Deactivate ${f.name}?`}
        description="Residents won't see it and can't book it. Cancel its future bookings first."
        confirmLabel="Deactivate"
        tone="destructive"
        onConfirm={async () => {
          await exec("status", () => setStatusAction({ campId: ctx.campId, facilityId: f.id, version: f.version, status: "inactive" }), {
            success: "Facility deactivated.",
            onProblem: (p) => {
              toast.add({
                title: p.code === "has_future_bookings" ? (p.detail ?? "Cancel its future bookings first.") : staleText(p),
                description: p.code === "has_future_bookings" ? "Use Facility management, Bookings, to cancel them." : undefined,
                type: "error",
              });
              return true;
            },
          });
          setDialog(null);
        }}
      />
    </SectionCard>
  );
}

function CloseDialog({ ctx, facility: f, onClose }: { ctx: Ctx; facility: Facility; onClose: () => void }) {
  const { exec } = useAction();
  const { formId, form, alert, fail, c } = useDialogForm(
    z
      .object({ note: z.string().trim().min(5, "Tell residents why it's closed.").max(280, "Keep the note under 280 characters."), reopensOn: z.string() })
      .refine((v) => !v.reopensOn || v.reopensOn > ctx.today, { path: ["reopensOn"], message: "Pick a reopening date after today." }),
    { note: "", reopensOn: "" },
  );
  const submit = form.handleSubmit(async (v) => {
    const r = await exec(
      "close",
      () => setStatusAction({ campId: ctx.campId, facilityId: f.id, version: f.version, status: "closed_maintenance", maintenanceNote: v.note, reopensOn: v.reopensOn || undefined }),
      { success: "Closed for maintenance. Residents see your note.", onProblem: (p) => (fail(p), p.status === 422) },
    );
    if (r.ok) onClose();
  });
  return (
    <DialogShell title="Close for maintenance" description="New bookings stop. Existing bookings stay; cancel them from Facility management if needed." onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Close facility">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="note" control={c} label="Note for residents" placeholder="For example: Resurfacing the court" />
        <DateField name="reopensOn" control={c} label="Expected to reopen (optional)" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

// ---------------------------------------------------------------- details

const detailsSchema = z.object({
  name: z.string().trim().min(2, "Enter a name between 2 and 80 characters.").max(80, "Enter a name between 2 and 80 characters."),
  type: z.string().min(1, "Pick a facility type."),
  description: z.string().max(1000, "Keep the description under 1000 characters."),
  location: z.string().max(120, "Keep the location under 120 characters."),
  capacity: z.string().regex(/^\d{1,4}$/, "Enter capacity as a whole number of people.").refine((v) => Number(v) >= 1 && Number(v) <= 1000, "Enter capacity from 1 to 1000."),
  maxGuests: z.string().regex(/^\d{1,4}$/, "Enter guests as a whole number.").refine((v) => Number(v) >= 1 && Number(v) <= 1000, "Enter guests from 1 to 1000."),
});
type DetailsValues = z.infer<typeof detailsSchema>;

function DetailsForm({ ctx, facility: f }: { ctx: Ctx; facility: Facility }) {
  const { exec } = useAction();
  const [photo, setPhoto] = useState<UploadedFile[]>([]);
  const [alert, setAlert] = useState<string | null>(null);
  const uploader = useMemo(() => makeUploader(ctx.campId, "facility_photo"), [ctx.campId]);
  const form = useForm<DetailsValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { name: f.name, type: f.type, description: f.description ?? "", location: f.location ?? "", capacity: String(f.capacity), maxGuests: String(f.maxGuests) },
  });
  const c = form.control as unknown as Control<FieldValues>;
  const capacity = Number(useWatch({ control: form.control, name: "capacity" }));
  const uploading = photo.some((p) => p.status === "uploading");
  useLeaveGuard(form.formState.isDirty || photo.length > 0);
  const submit = form.handleSubmit(async (v) => {
    if (Number(v.maxGuests) > Number(v.capacity)) return form.setError("maxGuests", { message: "Guests can't be more than the capacity." });
    setAlert(null);
    const done = photo.find((p) => p.status === "done");
    await exec(
      "details",
      () =>
        updateFacilityAction({
          campId: ctx.campId,
          facilityId: f.id,
          version: f.version,
          patch: { name: v.name, type: v.type, description: v.description, location: v.location, capacity: Number(v.capacity), maxGuests: Number(v.maxGuests), photoUploadId: done?.uploadId },
        }),
      {
        success: (d) => (d.bookingsAffected ? `Details saved. ${d.bookingsAffected} existing bookings are over the new capacity; they stay as booked.` : "Details saved."),
        onProblem: (p) => {
          const unmapped = applyServerErrors(form, p);
          setAlert(unmapped.length ? unmapped.join(" ") : p.errors?.length ? null : staleText(p));
          return true;
        },
      },
    );
  });
  return (
    <SectionCard title="Details">
      <form noValidate onSubmit={submit} className="flex max-w-2xl flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="name" control={c} label="Name" placeholder="For example: Community hall" />
          <SelectField name="type" control={c} label="Type" options={facilityTypeOptions} placeholder="Pick a type" />
        </div>
        <TextareaField name="description" control={c} label="Description" placeholder="What it's good for and anything residents should know" />
        <TextField name="location" control={c} label="Location" placeholder="For example: Next to the main gate" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="capacity" control={c} label="Capacity" inputMode="numeric" placeholder="Number of people" />
          <TextField name="maxGuests" control={c} label="Most guests per booking" inputMode="numeric" placeholder={capacity ? `Up to ${capacity}` : "Number of guests"} />
        </div>
        <Field>
          <FieldLabel>Photo</FieldLabel>
          {f.photoUrl && !photo.length ? <p className="text-sm text-muted-foreground">A photo is set. Upload a new one to replace it.</p> : null}
          <FileDropzone accept={PHOTO_TYPES} maxSizeBytes={10 * 1024 * 1024} maxFiles={1} value={photo} onChange={setPhoto} uploader={uploader} label="Drop a photo here or browse" description="JPG, PNG or WebP, up to 10 MB." />
        </Field>
        <Unmapped text={alert} />
        <div className="flex gap-2">
          <Button type="submit" disabled={form.formState.isSubmitting || uploading}>
            {form.formState.isSubmitting ? "Saving…" : "Save details"}
          </Button>
          <Button type="button" variant="outline" disabled={!form.formState.isDirty && !photo.length} onClick={() => (form.reset(), setPhoto([]), setAlert(null))}>
            Discard changes
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------- hours

function HoursForm({ ctx, facility: f }: { ctx: Ctx; facility: Facility }) {
  const { exec, pending } = useAction();
  const initial = useMemo<OpeningHours[]>(
    () => Array.from({ length: 7 }, (_, i) => f.hours.find((h) => h.weekday === i + 1) ?? { weekday: i + 1, closed: true }),
    [f.hours],
  );
  const [rows, setRows] = useState(initial);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  useLeaveGuard(dirty);
  const patch = (weekday: number, p: Partial<OpeningHours>) => setRows((rs) => rs.map((r) => (r.weekday === weekday ? { ...r, ...p } : r)));
  const copyMonday = () => setRows((rs) => rs.map((r) => (r.weekday <= 5 ? { ...rs[0]!, weekday: r.weekday } : r)));
  const save = async () => {
    const errs: Record<number, string> = {};
    for (const r of rows) if (!r.closed && (!r.opens || !r.closes || r.closes <= r.opens)) errs[r.weekday] = "Pick an opening time and a later closing time.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    await exec(
      "hours",
      () => setHoursAction({ campId: ctx.campId, facilityId: f.id, version: f.version, hours: rows.map((r) => (r.closed ? { weekday: r.weekday, closed: true } : r)) }),
      {
        success: "Opening hours saved.",
        onProblem: (p) => {
          toast.add({ title: staleText(p), type: "error" });
          return true;
        },
      },
    );
  };
  return (
    <SectionCard
      title="Opening hours"
      action={
        <Button variant="ghost" size="sm" onClick={copyMonday}>
          Copy Monday to weekdays
        </Button>
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">Times are in the camp time zone ({ctx.timeZone}). Changes don&apos;t cancel existing bookings.</p>
      <ul className="flex max-w-2xl flex-col divide-y">
        {rows.map((r) => {
          const id = `hours-${r.weekday}`;
          return (
            <li key={r.weekday} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <div className="flex w-44 items-center gap-3">
                <Switch id={id} checked={!r.closed} onCheckedChange={(on) => patch(r.weekday, on ? { closed: false, opens: r.opens ?? "08:00", closes: r.closes ?? "20:00" } : { closed: true })} />
                <label htmlFor={id} className="text-sm font-medium">
                  {WEEKDAYS[r.weekday - 1]}
                </label>
              </div>
              {r.closed ? (
                <span className="text-sm text-muted-foreground">Closed</span>
              ) : (
                <Field data-invalid={Boolean(errors[r.weekday])} className="flex-1">
                  <div className="flex items-center gap-2">
                    <TimeSelect value={r.opens} onChange={(v) => patch(r.weekday, { opens: v })} stepMinutes={30} invalid={Boolean(errors[r.weekday])} placeholder="Opens" />
                    <span aria-hidden className="text-muted-foreground">
                      to
                    </span>
                    <TimeSelect value={r.closes} onChange={(v) => patch(r.weekday, { closes: v })} stepMinutes={30} invalid={Boolean(errors[r.weekday])} placeholder="Closes" />
                  </div>
                  {errors[r.weekday] ? <FieldError>{errors[r.weekday]}</FieldError> : null}
                </Field>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex gap-2">
        <Button onClick={save} disabled={pending || !dirty}>
          {pending ? "Saving…" : "Save hours"}
        </Button>
        <Button variant="outline" disabled={!dirty} onClick={() => (setRows(initial), setErrors({}))}>
          Discard changes
        </Button>
      </div>
    </SectionCard>
  );
}

// ---------------------------------------------------------------- rules

const rulesSchema = z
  .object({
    requiresApproval: z.boolean(),
    approvalExpiry: z.string(),
    minNoticeHours: z.string(),
    maxDaysAhead: z.string().regex(/^\d{1,3}$/, "Enter days ahead from 1 to 365.").refine((v) => Number(v) >= 1 && Number(v) <= 365, "Enter days ahead from 1 to 365."),
    slotMinutes: z.string(),
    minDurationMinutes: z.string(),
    maxDurationMinutes: z.string(),
    bufferMinutes: z.string(),
    maxActiveBookingsPerHousehold: z.string().regex(/^\d{1,2}$/, "Enter a limit from 1 to 20.").refine((v) => Number(v) >= 1 && Number(v) <= 20, "Enter a limit from 1 to 20."),
    cancellationCutoffHours: z.string(),
    rulesText: z.string().trim().max(2000, "Keep the house rules under 2000 characters."),
  })
  .refine((v) => Number(v.maxDurationMinutes) >= Number(v.minDurationMinutes), { path: ["maxDurationMinutes"], message: "Longest booking must be at least the shortest." });
type RulesValues = z.infer<typeof rulesSchema>;

function RulesForm({ ctx, facility: f }: { ctx: Ctx; facility: Facility }) {
  const { exec } = useAction();
  const [alert, setAlert] = useState<string | null>(null);
  const r = f.rules;
  const form = useForm<RulesValues>({
    resolver: zodResolver(rulesSchema),
    defaultValues: {
      requiresApproval: r.requiresApproval,
      approvalExpiry: r.approvalExpiry,
      minNoticeHours: String(r.minNoticeHours),
      maxDaysAhead: String(r.maxDaysAhead),
      slotMinutes: String(f.slotMinutes),
      minDurationMinutes: String(r.minDurationMinutes),
      maxDurationMinutes: String(r.maxDurationMinutes),
      bufferMinutes: String(r.bufferMinutes),
      maxActiveBookingsPerHousehold: String(r.maxActiveBookingsPerHousehold),
      cancellationCutoffHours: String(r.cancellationCutoffHours),
      rulesText: f.rulesText,
    },
  });
  const c = form.control as unknown as Control<FieldValues>;
  const [approval, slot] = useWatch({ control: form.control, name: ["requiresApproval", "slotMinutes"] });
  const durations = durationOptions(Number(slot));
  useLeaveGuard(form.formState.isDirty);
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    await exec(
      "rules",
      () =>
        updateFacilityAction({
          campId: ctx.campId,
          facilityId: f.id,
          version: f.version,
          patch: {
            slotMinutes: Number(v.slotMinutes),
            rulesText: v.rulesText,
            rules: {
              requiresApproval: v.requiresApproval,
              approvalExpiry: v.approvalExpiry,
              minNoticeHours: Number(v.minNoticeHours),
              maxDaysAhead: Number(v.maxDaysAhead),
              minDurationMinutes: Number(v.minDurationMinutes),
              maxDurationMinutes: Number(v.maxDurationMinutes),
              bufferMinutes: Number(v.bufferMinutes),
              maxActiveBookingsPerHousehold: Number(v.maxActiveBookingsPerHousehold),
              cancellationCutoffHours: Number(v.cancellationCutoffHours),
            },
          },
        }),
      {
        success: "Booking rules saved. They apply to new bookings.",
        onProblem: (p) => {
          const unmapped = applyServerErrors(form, p);
          setAlert(unmapped.length ? unmapped.join(" ") : p.errors?.length ? null : staleText(p));
          return true;
        },
      },
    );
  });
  return (
    <SectionCard title="Booking rules">
      <form noValidate onSubmit={submit} className="flex max-w-2xl flex-col gap-4">
        <SwitchField name="requiresApproval" control={c} label="Bookings need approval" description="Requests show as Pending approval until a facility manager decides." />
        {approval ? <SelectField name="approvalExpiry" control={c} label="Undecided requests expire" options={approvalExpiryOptions} /> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="slotMinutes" control={c} label="Slot length" options={slotOptions} />
          <SelectField name="bufferMinutes" control={c} label="Gap between bookings" options={bufferOptions} />
          <SelectField name="minDurationMinutes" control={c} label="Shortest booking" options={durations} />
          <SelectField name="maxDurationMinutes" control={c} label="Longest booking" options={durations} />
          <SelectField name="minNoticeHours" control={c} label="Minimum notice" options={minNoticeOptions} />
          <TextField name="maxDaysAhead" control={c} label="Book up to (days ahead)" inputMode="numeric" placeholder="For example: 30" />
          <TextField name="maxActiveBookingsPerHousehold" control={c} label="Active bookings per household" inputMode="numeric" placeholder="For example: 2" />
          <SelectField name="cancellationCutoffHours" control={c} label="Residents can cancel" options={cutoffOptions} />
        </div>
        <TextareaField name="rulesText" control={c} label="House rules" description="Residents accept these when they book." placeholder="For example: Leave the hall as you found it. No glass near the pool." />
        <Unmapped text={alert} />
        <div className="flex gap-2">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving…" : "Save rules"}
          </Button>
          <Button type="button" variant="outline" disabled={!form.formState.isDirty} onClick={() => (form.reset(), setAlert(null))}>
            Discard changes
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------- equipment

function EquipmentTab({ ctx, facility: f }: { ctx: Ctx; facility: Facility }) {
  const { exec } = useAction();
  const [editing, setEditing] = useState<Equipment | "new" | null>(null);
  const [removing, setRemoving] = useState<Equipment | null>(null);
  const columns: DataColumn<Equipment>[] = [
    { id: "name", header: "Item", cell: (e) => <span className="font-medium">{e.name}</span> },
    { id: "qty", header: "Quantity", align: "end", cell: (e) => <span className="tabular-nums">{e.quantity}</span> },
    { id: "status", header: "Status", cell: (e) => <StatusBadge status={equipmentStatusBadge[e.status].status} /> },
    { id: "note", header: "Note", cell: (e) => <span className="text-muted-foreground">{e.note ?? "None"}</span> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: (e) => <EquipmentMenu onEdit={() => setEditing(e)} onRemove={() => setRemoving(e)} /> },
  ];
  return (
    <SectionCard
      title="Equipment"
      action={
        <Button size="sm" onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden />
          Add equipment
        </Button>
      }
    >
      <DataTable
        caption="Equipment"
        columns={columns}
        rows={f.equipment}
        getRowId={(e) => e.id}
        mobileRow={(e) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{e.name}</p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {e.quantity} · {e.note ?? "No note"}
              </p>
              <StatusBadge status={equipmentStatusBadge[e.status].status} size="sm" />
            </div>
            <EquipmentMenu onEdit={() => setEditing(e)} onRemove={() => setRemoving(e)} />
          </div>
        )}
        empty={<EmptyState icon={PackageIcon} title="No equipment listed" description="Add what residents can use, like chairs, nets or a sound system." />}
      />
      {editing ? <EquipmentDialog ctx={ctx} facilityId={f.id} item={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? "this item"}?`}
        description="It disappears from the facility page. Bookings that listed it keep their history."
        confirmLabel="Remove"
        tone="destructive"
        onConfirm={async () => {
          if (removing) await exec("remove", () => deleteEquipmentAction({ campId: ctx.campId, facilityId: f.id, equipmentId: removing.id }), { success: "Equipment removed." });
          setRemoving(null);
        }}
      />
    </SectionCard>
  );
}

function EquipmentMenu({ onEdit, onRemove }: { onEdit: () => void; onRemove: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Equipment actions" />}>
        <MoreVerticalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onRemove}>
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function EquipmentDialog({ ctx, facilityId, item, onClose }: { ctx: Ctx; facilityId: string; item: Equipment | null; onClose: () => void }) {
  const { exec } = useAction();
  const { formId, form, alert, fail, c } = useDialogForm(
    z.object({
      name: z.string().trim().min(2, "Enter a name between 2 and 80 characters.").max(80, "Enter a name between 2 and 80 characters."),
      quantity: z.string().regex(/^\d{1,3}$/, "Enter a quantity from 1 to 999.").refine((v) => Number(v) >= 1, "Enter a quantity from 1 to 999."),
      status: z.string().min(1, "Pick a status."),
      note: z.string().trim().max(280, "Keep the note under 280 characters."),
    }),
    { name: item?.name ?? "", quantity: item ? String(item.quantity) : "1", status: item?.status ?? "available", note: item?.note ?? "" },
  );
  const submit = form.handleSubmit(async (v) => {
    const r = await exec(
      "equipment",
      () => saveEquipmentAction({ campId: ctx.campId, facilityId, equipmentId: item?.id, equipment: { name: v.name, quantity: Number(v.quantity), status: v.status, note: v.note || undefined } }),
      { success: item ? "Equipment updated." : "Equipment added.", onProblem: (p) => (fail(p), p.status === 422) },
    );
    if (r.ok) onClose();
  });
  return (
    <DialogShell title={item ? "Edit equipment" : "Add equipment"} description="Out-of-service items show on the facility page so residents know before booking." onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel={item ? "Save" : "Add"}>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="name" control={c} label="Item" placeholder="For example: Folding chairs" />
        <TextField name="quantity" control={c} label="Quantity" inputMode="numeric" placeholder="1" />
        <SelectField name="status" control={c} label="Status" options={equipmentStatusOptions} />
        <TextareaField name="note" control={c} label="Note (optional)" placeholder="For example: Waiting for a replacement part" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
