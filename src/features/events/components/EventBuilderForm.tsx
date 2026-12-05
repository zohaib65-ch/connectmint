"use client";

import { AlertTriangleIcon, ChevronDownIcon, PlusIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch, type Control, type FieldPath, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { ComboboxField, RadioCardField, ToggleGroupField } from "@/components/forms/fields-choice";
import { DateField, MoneyField, TimeField } from "@/components/forms/fields-advanced";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldSet, FieldLegend } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { EventDetail, EventInput, Facility, HostOption, Stage, VenueConflict } from "@/lib/api/domains/events/types";
import type { Problem } from "@/lib/api/problem";
import { formatMoney } from "@/lib/format/money";
import { localDateInZone, zonedToUtc } from "@/lib/format/date";
import {
  createEventAction,
  deleteEventAction,
  publishEventAction,
  submitEventAction,
  updateEventAction,
  venueCheckAction,
} from "../actions";
import { stageName } from "../labels";
import { draftSchema, submitSchema, type BuilderValues } from "../schemas";
import { ControlledConfirm, EventStatusBadge } from "./common";

export type BuilderProps = {
  campId: string;
  base: string;
  timeZone: string;
  currency: string;
  features: readonly string[];
  isAdmin: boolean;
  hosts: HostOption[];
  facilities: Facility[];
  committeeNames: Record<string, string>;
  event?: EventDetail;
  initialHost?: string;
};

const hostKey = (h: { type: "committee" | "camp"; id?: string }) => (h.type === "camp" ? "camp" : (h.id ?? ""));

function toValues(e: EventDetail | undefined, tz: string, defaultHost: string): BuilderValues {
  const d = (iso?: string) => (iso ? localDateInZone(iso, tz) : "");
  const t = (iso?: string) =>
    iso ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(new Date(iso)) : "";
  return {
    title: e?.title ?? "",
    description: e?.description ?? "",
    hostedBy: e ? hostKey(e.hostedBy) : defaultHost,
    coHosts: e?.coHostCommitteeIds ?? [],
    audience: e?.audience ?? "camp",
    startDate: d(e?.startsAt),
    startTime: t(e?.startsAt),
    endDate: d(e?.endsAt),
    endTime: t(e?.endsAt),
    venueType: e?.venue.type ?? "other",
    facilityId: e?.venue.facilityId ?? "",
    location: e?.venue.type === "other" ? e.venue.name : "",
    registrationRequired: e?.registrationRequired ?? true,
    capacity: e?.capacity !== undefined ? String(e.capacity) : "",
    waitlistEnabled: e?.waitlistEnabled ?? true,
    closesDate: d(e?.registrationClosesAt),
    closesTime: t(e?.registrationClosesAt),
    consentRequired: e?.consentRequired ?? false,
    consentText: e?.consentText ?? "",
    budget: e?.budget?.requested.amountMinor ?? 0,
    budgetPurpose: e?.budget?.purpose ?? "",
    volunteerRoles: (e?.volunteerRoles ?? []).map((r) => ({ id: r.id, name: r.name, places: String(r.places) })),
  };
}

function toInput(v: BuilderValues, tz: string, budgetOn: boolean, facilitiesOn: boolean): EventInput {
  const at = (date: string, time: string) => (date && time ? zonedToUtc(date, time, tz) : undefined);
  const startsAt = at(v.startDate, v.startTime);
  const endsAt = at(v.endDate || v.startDate, v.endTime);
  const venueType = facilitiesOn ? v.venueType : "other";
  return {
    title: v.title.trim(),
    description: v.description,
    hostedBy: v.hostedBy ? (v.hostedBy === "camp" ? { type: "camp" } : { type: "committee", id: v.hostedBy }) : undefined,
    coHostCommitteeIds: v.coHosts,
    audience: (v.audience || "camp") as EventInput["audience"],
    startsAt,
    endsAt,
    venue: venueType === "facility" ? { type: "facility", facilityId: v.facilityId || undefined } : { type: "other", location: v.location },
    registrationRequired: v.registrationRequired,
    capacity: v.registrationRequired && v.capacity ? Number(v.capacity) : undefined,
    waitlistEnabled: v.registrationRequired && v.waitlistEnabled,
    registrationClosesAt: v.registrationRequired ? (at(v.closesDate, v.closesTime) ?? null) : null,
    consentRequired: v.consentRequired,
    consentText: v.consentRequired ? v.consentText : undefined,
    ...(budgetOn ? { budget: v.budget > 0 ? { amountMinor: v.budget, purpose: v.budgetPurpose } : null } : {}),
    volunteerRoles: v.volunteerRoles.map((r) => ({ id: r.id, name: r.name.trim(), places: Number(r.places) })),
  };
}

function validate(form: UseFormReturn<BuilderValues>, schema: z.ZodType<BuilderValues>): boolean {
  form.clearErrors();
  const r = schema.safeParse(form.getValues());
  if (r.success) return true;
  let first: FieldPath<BuilderValues> | undefined;
  for (const issue of r.error.issues) {
    const name = issue.path.join(".") as FieldPath<BuilderValues>;
    form.setError(name, { type: "manual", message: issue.message });
    first ??= name;
  }
  if (first) form.setFocus(first);
  return false;
}

const SECTION_FIELDS: Record<string, string[]> = {
  basics: ["title", "description", "hostedBy", "coHosts", "audience"],
  when: ["startDate", "startTime", "endDate", "endTime", "venueType", "facilityId", "location"],
  registration: ["capacity", "closesDate", "closesTime", "consentText"],
  budget: ["budget", "budgetPurpose"],
  volunteers: ["volunteerRoles"],
};

function Legend({ form, section, children }: { form: UseFormReturn<BuilderValues>; section: string; children: string }) {
  const errors = form.formState.errors as Record<string, unknown>;
  const count = SECTION_FIELDS[section]!.filter((f) => errors[f]).length;
  return (
    <FieldLegend className="flex w-full items-baseline justify-between gap-2">
      <span>{children}</span>
      {count ? <span className="text-sm font-normal text-destructive">Fix {count} {count === 1 ? "field" : "fields"}</span> : null}
    </FieldLegend>
  );
}

export function EventBuilderForm(p: BuilderProps) {
  const router = useRouter();
  const online = useOnline();
  const budgetOn = p.features.includes("finance");
  const facilitiesOn = p.features.includes("facilities");
  const defaultHost = p.initialHost ?? (p.hosts[0] ? hostKey(p.hosts[0]) : "");
  const form = useForm<BuilderValues>({ defaultValues: toValues(p.event, p.timeZone, defaultHost) });
  const [eventId, setEventId] = useState(p.event?.id);
  const [version, setVersion] = useState(p.event?.version ?? 0);
  const [stages, setStages] = useState<Stage[] | undefined>(p.event?.stages);
  const [serverAlert, setServerAlert] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [publishAlert, setPublishAlert] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<VenueConflict[]>([]);
  const [checking, setChecking] = useState(false);
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<null | "submit" | "publish" | "delete" | "leave">(null);
  const [stale, setStale] = useState<{ fields: string[]; version: number } | null>(null);
  const resetNext = useRef(false);

  const v = useWatch({ control: form.control }) as BuilderValues;
  const host = p.hosts.find((h) => hostKey(h) === v.hostedBy);
  const dirty = form.formState.isDirty;

  // Reset to the server copy after "Use their version" once the refreshed event arrives.
  useEffect(() => {
    if (resetNext.current && p.event) {
      resetNext.current = false;
      form.reset(toValues(p.event, p.timeZone, defaultHost));
      setVersion(p.event.version);
    }
  }, [p.event, p.timeZone, defaultHost, form]);

  // Unsaved-changes guard for closing the tab.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // Live venue check once facility, start and end are all set.
  const venueKey = facilitiesOn && v.venueType === "facility" && v.facilityId && v.startDate && v.startTime && v.endTime ? `${v.facilityId}|${v.startDate}|${v.startTime}|${v.endDate || v.startDate}|${v.endTime}` : "";
  const runCheck = useMemo(
    () => async (key: string) => {
      if (!key) {
        setConflicts([]);
        return;
      }
      const [facilityId, sd, st, ed, et] = key.split("|") as [string, string, string, string, string];
      const startsAt = zonedToUtc(sd, st, p.timeZone);
      const endsAt = zonedToUtc(ed, et, p.timeZone);
      if (endsAt <= startsAt) return;
      setChecking(true);
      const res = await venueCheckAction(p.campId, { facilityId, startsAt, endsAt, excludeEventId: eventId });
      setChecking(false);
      if (res.ok) setConflicts(res.data.conflicts);
    },
    [p.campId, p.timeZone, eventId],
  );
  useEffect(() => {
    const t = setTimeout(() => void runCheck(venueKey), 250);
    return () => clearTimeout(t);
  }, [venueKey, runCheck]);
  const confirmedConflict = conflicts.find((c) => c.confirmed);
  const conflictReason = confirmedConflict ? "This venue is already booked at that time. Change the time or venue." : undefined;

  const overLimit = Boolean(host?.spendingLimit && budgetOn && v.budget > host.spendingLimit.amountMinor);
  const publishReason = conflictReason ?? (overLimit && host?.spendingLimit ? `This budget is over your spending limit of ${formatMoney(host.spendingLimit)}. Submit it for review instead.` : undefined);

  const handleProblem = (problem: Problem) => {
    if (problem.status === 422) {
      const rest = applyServerErrors(form, problem);
      setServerAlert(rest.length ? rest.join(" ") : null);
      return;
    }
    if (problem.status === 412) {
      const cur = (problem.current ?? {}) as Record<string, unknown> & { version?: number };
      const labels: Record<string, string> = { title: "Title", description: "Description", startsAt: "Start", endsAt: "End", capacity: "Capacity" };
      const fields = Object.keys(labels).filter((k) => k in cur).map((k) => labels[k]!);
      setStale({ fields, version: cur.version ?? version });
      return;
    }
    if (problem.code === "event_locked") {
      toast.add({ title: "This event is now in review, so it can't be edited.", type: "error" });
      router.push(`${p.base}/events/${eventId}/approval`);
      return;
    }
    if (problem.code === "slot_taken") {
      void runCheck(venueKey);
      setServerAlert(problem.detail ?? "This venue is already booked at that time.");
      return;
    }
    if (problem.code === "out_of_scope" || problem.code === "spending_limit_exceeded" || problem.code === "delegation_revoked") {
      setPublishAlert(`You can't publish this directly: ${problem.detail ?? problem.title}. Submit it for review instead.`);
      router.refresh();
      return;
    }
    if (problem.status >= 500 || problem.status === 0) {
      setSaveFailed(true);
      return;
    }
    setServerAlert(problem.detail ?? problem.title);
  };

  /** Saves (POST or PATCH) and returns the id and version, or null after handling the problem. */
  const save = async (overrideVersion?: number): Promise<{ id: string; version: number } | null> => {
    setServerAlert(null);
    setSaveFailed(false);
    const input = toInput(form.getValues(), p.timeZone, budgetOn, facilitiesOn);
    const res = eventId ? await updateEventAction(p.campId, eventId, input, overrideVersion ?? version) : await createEventAction(p.campId, input);
    if (!res.ok) {
      handleProblem(res.problem);
      return null;
    }
    setEventId(res.data.id);
    setVersion(res.data.version);
    setStages(res.data.stages);
    form.reset(form.getValues());
    return { id: res.data.id, version: res.data.version };
  };

  const saveDraft = (overrideVersion?: number) =>
    startTransition(async () => {
      if (!validate(form, draftSchema)) return;
      const wasNew = !eventId;
      const r = await save(overrideVersion);
      if (!r) return;
      toast.add({ title: "Draft saved", type: "success" });
      if (wasNew) router.push(`${p.base}/events/${r.id}/edit`);
      else router.refresh();
    });

  const today = () => localDateInZone(new Date(), p.timeZone);
  const openSubmit = () => {
    if (validate(form, submitSchema(today()))) setConfirm("submit");
  };
  const openPublish = () => {
    setPublishAlert(null);
    if (validate(form, submitSchema(today()))) setConfirm("publish");
  };

  const doSubmit = async () => {
    const r = await save();
    if (!r) return;
    const res = await submitEventAction(p.campId, r.id, r.version);
    if (!res.ok) {
      handleProblem(res.problem);
      return;
    }
    toast.add({ title: p.event?.status === "in_revision" ? "Event resubmitted for review" : "Event submitted for review", type: "success" });
    router.push(`${p.base}/events/${r.id}/approval`);
  };

  const doPublish = async () => {
    const r = await save();
    if (!r) return;
    const res = await publishEventAction(p.campId, r.id, "direct", r.version);
    if (!res.ok) {
      handleProblem(res.problem);
      return;
    }
    toast.add({ title: "Event published", type: "success" });
    router.push(`${p.base}/events/${r.id}`);
  };

  const doDelete = async () => {
    if (!eventId) return;
    const res = await deleteEventAction(p.campId, eventId, version);
    if (!res.ok) {
      toast.add({ title: "We couldn't delete this draft", description: res.problem.detail, type: "error" });
      return false;
    }
    form.reset(form.getValues());
    toast.add({ title: "Draft deleted", type: "success" });
    router.push(`${p.base}/events`);
  };

  const cancel = () => (dirty ? setConfirm("leave") : router.push(`${p.base}/events`));

  if (!p.hosts.length)
    return (
      <EmptyState
        icon={UsersIcon}
        title="You can create events for a committee you help run"
        description="You aren't a member of a committee with event planning rights. Ask your committee chair."
        action={<ButtonLink href={`${p.base}/committees`}>Browse committees</ButtonLink>}
      />
    );

  const revision = p.event?.status === "in_revision";
  const submitLabel = revision ? "Resubmit for review" : "Submit for review";
  const canDelete = Boolean(p.event && p.event.status === "draft" && !p.event.submittedEver && (p.event.viewer.isOwner || p.isAdmin || p.event.viewer.canEdit));
  const busy = pending || !online;
  const offlineReason = !online ? "You're offline. Connect to save or submit." : undefined;
  const plannedStages = (stages ?? []).filter((s) => s.state !== "skipped");

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        openSubmit();
      }}
      className="flex flex-col gap-6 pb-28 lg:flex-row lg:items-start lg:pb-0"
    >
      <div className="w-full max-w-[720px] space-y-8">
        <FieldSet>
          <Legend form={form} section="basics">
            Basics
          </Legend>
          <TextField control={form.control} name="title" label="Event title" />
          <TextareaField control={form.control} name="description" label="Description" rows={6} />
          {p.hosts.length <= 7 ? (
            <SelectField control={form.control} name="hostedBy" label="Hosted by" options={p.hosts.map((h) => ({ value: hostKey(h), label: h.name }))} />
          ) : (
            <ComboboxField control={form.control} name="hostedBy" label="Hosted by" options={p.hosts.map((h) => ({ value: hostKey(h), label: h.name }))} />
          )}
          {host && host.linkedCommitteeIds.length ? (
            <ComboboxField
              control={form.control}
              name="coHosts"
              label="Co-hosting committees"
              description="Optional. Only committees linked to the host can co-host."
              multiple
              options={host.linkedCommitteeIds.map((id) => ({ value: id, label: p.committeeNames[id] ?? id }))}
            />
          ) : null}
          <RadioCardField
            control={form.control}
            name="audience"
            label="Audience"
            options={[
              { value: "camp", title: "Everyone in the camp" },
              { value: "residents", title: "Residents only" },
              { value: "committee", title: "Hosting committee members" },
            ]}
          />
        </FieldSet>

        <FieldSet>
          <Legend form={form} section="when">
            When and where
          </Legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField control={form.control} name="startDate" label="Start date" />
            <TimeField control={form.control} name="startTime" label="Start time" />
            <DateField control={form.control} name="endDate" label="End date" description="Leave empty for the same day." />
            <TimeField control={form.control} name="endTime" label="End time" />
          </div>
          {facilitiesOn ? (
            <ToggleGroupField
              control={form.control}
              name="venueType"
              label="Venue type"
              options={[
                { value: "facility", label: "Camp facility" },
                { value: "other", label: "Other location" },
              ]}
            />
          ) : (
            <PlanGate feature="facilities" featureName="Facility venues" features={p.features} isAdmin={p.isAdmin} billingHref={`${p.base}/admin`}>
              {null}
            </PlanGate>
          )}
          {facilitiesOn && v.venueType === "facility" ? (
            <VenueField control={form.control} facilities={p.facilities} conflicts={conflicts} checking={checking} timeZone={p.timeZone} />
          ) : (
            <TextField control={form.control} name="location" label="Location" />
          )}
        </FieldSet>

        <FieldSet>
          <Legend form={form} section="registration">
            Registration
          </Legend>
          <SwitchField control={form.control} name="registrationRequired" label="Registration required" />
          {v.registrationRequired ? (
            <>
              <TextField control={form.control} name="capacity" label="Capacity" inputMode="numeric" description="Counts people, not households." />
              <SwitchField control={form.control} name="waitlistEnabled" label="Waitlist when full" />
              <div className="grid gap-4 sm:grid-cols-2">
                <DateField control={form.control} name="closesDate" label="Registration closes (date)" description="Optional. Before the event starts." />
                <TimeField control={form.control} name="closesTime" label="Registration closes (time)" />
              </div>
            </>
          ) : null}
          <SwitchField control={form.control} name="consentRequired" label="Consent required" />
          {v.consentRequired ? <TextareaField control={form.control} name="consentText" label="Consent text" rows={4} /> : null}
        </FieldSet>

        <FieldSet>
          <Legend form={form} section="budget">
            Budget
          </Legend>
          {budgetOn ? (
            <>
              <MoneyField control={form.control} name="budget" label="Budget" currency={p.currency} description="Optional. Finance reviews any budget above zero." />
              {v.budget > 0 ? <TextareaField control={form.control} name="budgetPurpose" label="Budget purpose" rows={3} /> : null}
            </>
          ) : p.event?.budget ? (
            <p className="text-sm">
              Budget <MoneyText value={p.event.budget.requested} /> for {p.event.budget.purpose}. Your plan no longer includes finance, so it stays read-only.
            </p>
          ) : (
            <PlanGate feature="finance" featureName="Event budgets" features={p.features} isAdmin={p.isAdmin} billingHref={`${p.base}/admin`}>
              {null}
            </PlanGate>
          )}
        </FieldSet>

        <FieldSet>
          <Legend form={form} section="volunteers">
            Volunteers
          </Legend>
          <VolunteerRolesField control={form.control} />
        </FieldSet>

        {serverAlert ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden />
            <AlertTitle>Check this event</AlertTitle>
            <AlertDescription>{serverAlert}</AlertDescription>
          </Alert>
        ) : null}
        {saveFailed ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden />
            <AlertTitle>We couldn&apos;t save this event</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>Your changes are still here. Try again.</p>
              <Button type="button" variant="outline" onClick={() => saveDraft()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {publishAlert ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden />
            <AlertDescription>{publishAlert}</AlertDescription>
          </Alert>
        ) : null}
      </div>

      {/* Desktop summary rail */}
      <aside className="hidden w-[280px] shrink-0 space-y-4 rounded-card border bg-card p-4 lg:sticky lg:top-4 lg:block shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base">Summary</h2>
          <EventStatusBadge status={p.event?.status ?? "draft"} />
        </div>
        {revision ? <p className="text-sm">Round {(p.event?.round ?? 1) + 1}. Resubmitting restarts review from the committee stage.</p> : null}
        <div className="space-y-1 text-sm">
          <p className="font-medium">Review stages</p>
          <p className="text-muted-foreground">
            {plannedStages.length ? plannedStages.map((s) => `${stageName[s.key]} review`).join(", then ") : "Committee review, then finance and facility review"}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <ActionButtons
            {...{ busy, pending, submitLabel, conflictReason, publishReason, offlineReason, host, canDelete }}
            onDraft={() => saveDraft()}
            onSubmit={openSubmit}
            onPublish={openPublish}
            onDelete={() => setConfirm("delete")}
            onCancel={cancel}
          />
        </div>
      </aside>

      {/* Mobile sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-background p-3 lg:hidden">
        <Button type="submit" className="min-h-11 flex-1" disabled={busy || Boolean(conflictReason)}>
          {pending ? <Spinner aria-hidden /> : null}
          {submitLabel}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button" variant="outline" className="min-h-11" />}>
            More actions
            <ChevronDownIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={busy} onClick={() => saveDraft()}>
              Save draft
            </DropdownMenuItem>
            {host?.canPublish ? (
              <DropdownMenuItem disabled={busy || Boolean(publishReason)} onClick={openPublish}>
                Publish now
              </DropdownMenuItem>
            ) : null}
            {canDelete ? (
              <DropdownMenuItem variant="destructive" disabled={busy} onClick={() => setConfirm("delete")}>
                Delete draft
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={cancel}>Cancel</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {conflictReason || publishReason || offlineReason ? (
        <p className="text-[13px] text-muted-foreground lg:hidden">{offlineReason ?? conflictReason ?? publishReason}</p>
      ) : null}

      <ControlledConfirm
        open={confirm === "submit"}
        onOpenChange={(o) => setConfirm(o ? "submit" : null)}
        title="Submit for review?"
        description="The hosting committee reviews it first, then finance and facilities. You can't edit it while it's in review."
        confirmLabel="Submit event"
        onConfirm={doSubmit}
      />
      <ControlledConfirm
        open={confirm === "publish"}
        onOpenChange={(o) => setConfirm(o ? "publish" : null)}
        title="Publish this event now?"
        description={`It skips review and residents in the audience can register straight away. The budget of ${formatMoney({ amountMinor: budgetOn ? v.budget : 0, currency: p.currency })} is reserved.`}
        confirmLabel="Publish event"
        onConfirm={doPublish}
      />
      <ControlledConfirm
        open={confirm === "delete"}
        onOpenChange={(o) => setConfirm(o ? "delete" : null)}
        title="Delete this draft?"
        description="This can't be undone."
        confirmLabel="Delete draft"
        tone="destructive"
        onConfirm={doDelete}
      />
      <ControlledConfirm
        open={confirm === "leave"}
        onOpenChange={(o) => setConfirm(o ? "leave" : null)}
        title="Leave without saving?"
        description="Your changes to this event will be lost."
        confirmLabel="Leave page"
        tone="destructive"
        onConfirm={() => {
          form.reset(form.getValues());
          router.push(`${p.base}/events`);
        }}
      />
      <ResponsiveDialog
        open={Boolean(stale)}
        onOpenChange={(o) => !o && setStale(null)}
        title="Someone else changed this event"
        description={`Changed: ${stale?.fields.length ? stale.fields.join(", ") : "some fields"}.`}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStale(null);
                resetNext.current = true;
                router.refresh();
              }}
            >
              Use their version
            </Button>
            <Button
              type="button"
              onClick={() => {
                const next = stale?.version;
                setStale(null);
                saveDraft(next);
              }}
            >
              Keep my changes
            </Button>
          </>
        }
      >
        <p className="text-sm">Keep your changes to save over theirs, or use their version and lose your edits.</p>
      </ResponsiveDialog>
    </form>
  );
}

function ActionButtons(p: {
  busy: boolean;
  pending: boolean;
  submitLabel: string;
  conflictReason?: string;
  publishReason?: string;
  offlineReason?: string;
  host?: HostOption;
  canDelete: boolean;
  onDraft: () => void;
  onSubmit: () => void;
  onPublish: () => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      <Button type="button" onClick={p.onSubmit} disabled={p.busy || Boolean(p.conflictReason)}>
        {p.pending ? <Spinner aria-hidden /> : null}
        {p.submitLabel}
      </Button>
      {p.conflictReason ? <p className="text-[13px] text-muted-foreground">{p.conflictReason}</p> : null}
      <Button type="button" variant="outline" onClick={p.onDraft} disabled={p.busy}>
        Save draft
      </Button>
      {p.host?.canPublish ? (
        <>
          <Button type="button" variant="outline" onClick={p.onPublish} disabled={p.busy || Boolean(p.publishReason)}>
            Publish now
          </Button>
          {p.publishReason ? <p className="text-[13px] text-muted-foreground">{p.publishReason}</p> : null}
        </>
      ) : null}
      {p.canDelete ? (
        <Button type="button" variant="ghost" className="text-destructive" onClick={p.onDelete} disabled={p.busy}>
          Delete draft
        </Button>
      ) : null}
      <Button type="button" variant="ghost" onClick={p.onCancel}>
        Cancel
      </Button>
      {p.offlineReason ? <p className="text-[13px] text-muted-foreground">{p.offlineReason}</p> : null}
    </>
  );
}

function VenueField({
  control,
  facilities,
  conflicts,
  checking,
  timeZone,
}: {
  control: Control<BuilderValues>;
  facilities: Facility[];
  conflicts: VenueConflict[];
  checking: boolean;
  timeZone: string;
}) {
  return (
    <div className="space-y-3">
      <ComboboxField control={control} name="facilityId" label="Facility" options={facilities.map((f) => ({ value: f.id, label: `${f.name} (up to ${f.capacity})` }))} />
      <div aria-live="polite">
        {checking ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner aria-hidden /> Checking the facility calendar
          </p>
        ) : conflicts.length ? (
          <Alert variant={conflicts.some((c) => c.confirmed) ? "destructive" : "default"}>
            <AlertTriangleIcon aria-hidden />
            <AlertTitle>
              {conflicts.some((c) => c.confirmed)
                ? "This facility is booked at that time. Change the time or pick another facility."
                : "Another event has a tentative hold at that time"}
            </AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {conflicts.map((c) => (
                  <li key={`${c.label}-${c.startsAt}`}>
                    {c.label}, <DateText value={c.startsAt} end={c.endsAt} format="timeRange" timeZone={timeZone} /> ({c.confirmed ? "booked" : "tentative"})
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
      </div>
    </div>
  );
}

function VolunteerRolesField({ control }: { control: Control<BuilderValues> }) {
  const { fields, append, remove } = useFieldArray({ control, name: "volunteerRoles" });
  return (
    <div className="space-y-3">
      {fields.length === 0 ? <p className="text-sm text-muted-foreground">No volunteer roles. Add one if you need helpers.</p> : null}
      {fields.map((f, i) => (
        <div key={f.id} className="grid grid-cols-[1fr_7rem_auto] items-end gap-2">
          <TextField control={control} name={`volunteerRoles.${i}.name`} label="Volunteer role" />
          <TextField control={control} name={`volunteerRoles.${i}.places`} label="Places" inputMode="numeric" />
          <Button type="button" variant="ghost" size="icon" className="mb-0.5 size-11" aria-label={`Remove role ${i + 1}`} onClick={() => remove(i)}>
            <Trash2Icon aria-hidden />
          </Button>
        </div>
      ))}
      {fields.length < 20 ? (
        <Button type="button" variant="outline" onClick={() => append({ name: "", places: "1" })}>
          <PlusIcon aria-hidden />
          Add role
        </Button>
      ) : null}
    </div>
  );
}
