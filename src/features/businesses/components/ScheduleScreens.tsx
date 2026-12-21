"use client";

// Scheduling and attendance (M4 Batch 2): the rota by week or day (per location from the shell switcher, per person
// from the filter), shifts with live rule checks, leave on the calendar, overtime and coverage alerts, clock in and out
// with the location's QR poster, timesheets with approval, shift swaps with approval and the change history.
// Phones get a day-by-day list instead of the grid.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  CalendarClockIcon,
  CalendarPlusIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  DownloadIcon,
  HistoryIcon,
  LogInIcon,
  LogOutIcon,
  PlusIcon,
  QrCodeIcon,
  ShieldAlertIcon,
  TimerIcon,
} from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { QrCodeCard } from "@/components/shared/media/QrCodeCard";
import { QrScanner } from "@/components/shared/media/QrScanner";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateInput, FilterSelect, SelectInput, TextArea, Toolbar, useAdminWrite, useParamNav } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { addDays, fmtDate } from "@/features/home-connect/labels";
import { downloadCsv } from "@/features/households/csv";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import type {
  Business,
  BusinessSchedule,
  BusinessShift,
  CheckInPoster,
  ClockState,
  ScheduleChange,
  ScheduleConflict,
  ShiftSwap,
  Timesheet,
} from "@/lib/api/domains/businesses/types";
import {
  cancelSwapAction,
  checkShiftAction,
  clockInAction,
  clockOutAction,
  createShiftAction,
  decideSwapAction,
  decideTimesheetAction,
  deleteShiftAction,
  requestSwapAction,
  submitTimesheetAction,
  updateShiftAction,
} from "../actions";
import { can, changeLabel, hoursLabel, leaveKindLabel, moduleOn, swapBadge, timesheetBadge, WEEKDAYS } from "../labels";
import { locationName } from "./BusinessBits";

const SHIFT_TIMES = Array.from({ length: 38 }, (_, i) => {
  const m = 5 * 60 + i * 30;
  const v = `${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`;
  return { value: v, label: v };
});
const time = (b: Business, iso: string) => formatInZone(iso, "time", b.timeZone);
const dayOf = (b: Business, iso: string) => localDateInZone(new Date(iso), b.timeZone);
const span = (b: Business, s: { start: string; end: string }) => `${time(b, s.start)}–${time(b, s.end)}`;
const mins = (s: { start: string; end: string }) => Math.round((Date.parse(s.end) - Date.parse(s.start)) / 60_000);

export type ScheduleTab = "rota" | "clock" | "timesheets" | "swaps" | "history";

export function ScheduleNav({ business: b, active, swaps }: { business: Business; active: ScheduleTab; swaps?: number }) {
  const base = `/business/${b.slug}/schedule`;
  const tabs = [
    { id: "rota", label: "Rota", href: base },
    { id: "clock", label: "Clock in", href: `${base}/clock` },
    ...(moduleOn(b, "timesheets") ? [{ id: "timesheets", label: "Timesheets", href: `${base}/timesheets` }] : []),
    { id: "swaps", label: "Swaps", href: `${base}/swaps`, count: swaps || undefined },
    ...(can(b, "schedule.manage") ? [{ id: "history", label: "History", href: `${base}/history` }] : []),
  ];
  return <NavTabs label="Schedule" active={active} tabs={tabs} scroll className="mb-6" />;
}

function ConflictList({ conflicts }: { conflicts: ScheduleConflict[] }) {
  if (!conflicts.length) return null;
  const blocking = conflicts.filter((c) => c.blocking);
  return (
    <Alert variant={blocking.length ? "destructive" : "default"} aria-live="polite">
      <ShieldAlertIcon aria-hidden />
      <AlertTitle>{blocking.length ? "This breaks a scheduling rule" : "Check before saving"}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc space-y-1 pl-4">
          {conflicts.map((c) => (
            <li key={c.code + c.message}>{c.message}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

// ---- Rota ------------------------------------------------------------------------------------------------------------

type ShiftDraft = { id?: string; version?: number; memberId: string; locationId: string; date: string; startTime: string; endTime: string; note: string };

export function RotaScreen({
  business: b,
  schedule,
  view,
  date,
  member,
  location,
  today,
  base,
}: {
  business: Business;
  schedule: BusinessSchedule;
  view: "week" | "day";
  date: string;
  member: string;
  location: string | null;
  today: string;
  base: string;
}) {
  const plans = can(b, "schedule.manage");
  const nav = useParamNav(`${base}/schedule`, { view: view === "day" ? "day" : undefined, date, member: member || undefined });
  const [draft, setDraft] = useState<ShiftDraft | null>(null);
  const [swapFor, setSwapFor] = useState<BusinessShift | null>(null);
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(schedule.from, i)) : [date];
  const staff = schedule.staff.filter((s) => !member || s.id === member);
  const locs = b.locations.filter((l) => !l.paused && (!location || l.id === location));
  const shiftsOn = (memberId: string, d: string) => schedule.shifts.filter((s) => s.memberId === memberId && dayOf(b, s.start) === d);
  const leaveOn = (memberId: string, d: string) => schedule.leave.filter((l) => l.memberId === memberId && l.from <= d && l.to >= d);
  const step = view === "week" ? 7 : 1;
  const openNew = (memberId: string, d: string) => {
    const m = schedule.staff.find((s) => s.id === memberId);
    const loc = locs.find((l) => m?.locationIds.includes(l.id))?.id ?? locs[0]?.id ?? "";
    setDraft({ memberId, locationId: loc, date: d, startTime: "08:00", endTime: "16:00", note: "" });
  };
  const openShift = (s: BusinessShift) => {
    if (plans) setDraft({ id: s.id, version: s.version, memberId: s.memberId, locationId: s.locationId, date: dayOf(b, s.start), startTime: time(b, s.start), endTime: time(b, s.end), note: s.note ?? "" });
    else if (s.memberId === b.viewer.memberId && s.start > new Date().toISOString()) setSwapFor(s);
  };
  const rangeLabel = view === "week" ? `${fmtDate(schedule.from, "dayMonth")} to ${fmtDate(schedule.to, "dayMonth")}` : fmtDate(date, "long");

  const chip = (s: BusinessShift) => {
    const interactive = plans || (s.memberId === b.viewer.memberId && s.start > new Date().toISOString());
    const label = `${s.memberName}, ${span(b, s)} at ${locationName(b, s.locationId)}${s.note ? `. ${s.note}` : ""}`;
    const body = (
      <>
        <span className="font-medium tabular-nums">{span(b, s)}</span>
        {b.locations.length > 1 ? <span className="block truncate text-xs text-muted-foreground">{locationName(b, s.locationId)}</span> : null}
      </>
    );
    return interactive ? (
      <Button key={s.id} variant="ghost" onClick={() => openShift(s)} className="block h-auto w-full rounded-control border border-primary/30 bg-secondary px-2 py-1 text-left text-sm font-normal whitespace-normal hover:bg-accent">
        <span className="sr-only">{plans ? "Edit shift: " : "Ask to swap: "}{s.memberName}, </span>
        {body}
        {b.locations.length > 1 ? null : <span className="sr-only"> at {locationName(b, s.locationId)}</span>}
      </Button>
    ) : (
      <div key={s.id} className="rounded-control border bg-secondary/60 px-2 py-1 text-sm" aria-label={label}>
        {body}
      </div>
    );
  };
  const leaveChip = (l: BusinessSchedule["leave"][number], d: string) => (
    <div key={`${l.id}-${d}`} className={cn("rounded-control border border-dashed px-2 py-1 text-xs", l.status === "approved" ? "bg-muted text-muted-foreground" : "border-primary/50 text-foreground")}>
      {l.status === "approved" ? leaveKindLabel[l.kind] : "Leave requested"}
    </div>
  );

  return (
    <div className="space-y-6">
      <Toolbar>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="size-11" aria-label={view === "week" ? "Previous week" : "Previous day"} onClick={() => nav({ date: addDays(date, -step) })}>
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button variant="outline" className="h-11" onClick={() => nav({ date: undefined })}>
            {view === "week" ? "This week" : "Today"}
          </Button>
          <Button variant="outline" size="icon" className="size-11" aria-label={view === "week" ? "Next week" : "Next day"} onClick={() => nav({ date: addDays(date, step) })}>
            <ChevronRightIcon aria-hidden />
          </Button>
          <h2 className="ml-2 font-heading text-base font-semibold" aria-live="polite">
            {rangeLabel}
          </h2>
        </div>
        <NavTabs
          label="View"
          active={view}
          tabs={[
            { id: "week", label: "Week", href: `${base}/schedule?date=${date}${member ? `&member=${member}` : ""}` },
            { id: "day", label: "Day", href: `${base}/schedule?view=day&date=${view === "week" && schedule.from <= today && today <= schedule.to ? today : date}${member ? `&member=${member}` : ""}` },
          ]}
          className="sm:ml-auto"
        />
        {schedule.staff.length > 1 ? <FilterSelect label="Person" value={member || "all"} onChange={(v) => nav({ member: v === "all" ? undefined : v })} options={[{ value: "all", label: "Everyone" }, ...schedule.staff.map((s) => ({ value: s.id, label: s.name }))]} /> : null}
        {plans ? (
          <Button onClick={() => openNew(staff[0]?.id ?? "", view === "day" ? date : today >= schedule.from && today <= schedule.to ? today : schedule.from)} disabled={!locs.length || !staff.length}>
            <CalendarPlusIcon aria-hidden />
            Add shift
          </Button>
        ) : null}
      </Toolbar>

      {schedule.alerts.length ? (
        <section aria-label="Schedule alerts" className="grid gap-3 md:grid-cols-2">
          {schedule.alerts.slice(0, 6).map((a) => (
            <Alert key={a.id} variant={a.tone === "danger" ? "destructive" : "default"}>
              {a.kind === "overtime" ? <TimerIcon aria-hidden /> : a.kind === "late" ? <ClockIcon aria-hidden /> : <AlertTriangleIcon aria-hidden />}
              <AlertTitle>{a.title}</AlertTitle>
              <AlertDescription>{a.detail}</AlertDescription>
            </Alert>
          ))}
        </section>
      ) : null}
      {schedule.pendingSwaps ? (
        <Alert>
          <ArrowLeftRightIcon aria-hidden />
          <AlertTitle>
            {schedule.pendingSwaps} swap request{schedule.pendingSwaps === 1 ? "" : "s"} {plans ? "to decide" : "waiting"}
          </AlertTitle>
          <AlertDescription>
            <Link href={`${base}/schedule/swaps`} className="font-medium text-primary link-text">
              Open swaps
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      {!staff.length ? (
        <EmptyState icon={CalendarClockIcon} title="No one to schedule here" description={location ? "No one works at this location yet. Pick all locations or invite people." : "Invite your team, then plan their shifts."} />
      ) : view === "week" ? (
        <>
          {/* Desktop and tablet: people down the side, days across. */}
          <div className="hidden overflow-x-auto rounded-card border bg-card md:block">
            <Table>
              <caption className="sr-only">Shifts from {rangeLabel}. Each row is a person.</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="min-w-44">
                    Person
                  </TableHead>
                  {days.map((d) => (
                    <TableHead key={d} scope="col" className={cn("min-w-32 text-center", d === today && "text-primary", !schedule.rules.openDays.includes(new Date(`${d}T12:00:00Z`).getUTCDay()) && "bg-muted/50")}>
                      <span className="block">{WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]!.slice(0, 3)}</span>
                      <span className="block text-xs font-normal text-muted-foreground">{fmtDate(d, "dayMonth")}</span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {staff.map((p) => (
                  <TableRow key={p.id}>
                    <TableHead scope="row" className="align-top font-normal">
                      <span className="block font-medium text-foreground">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">{p.jobTitle}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                        <span className="tabular-nums">{hoursLabel(p.scheduledMinutes)}</span>
                        {p.overtimeMinutes ? <Badge variant="destructive">+{hoursLabel(p.overtimeMinutes)} overtime</Badge> : null}
                      </span>
                    </TableHead>
                    {days.map((d) => {
                      const list = shiftsOn(p.id, d);
                      const off = leaveOn(p.id, d);
                      return (
                        <TableCell key={d} className={cn("space-y-1 align-top", d === today && "bg-accent/40")}>
                          {off.map((l) => leaveChip(l, d))}
                          {list.map(chip)}
                          {plans && !list.length && !off.some((l) => l.status === "approved") ? (
                            <Button variant="ghost" size="sm" className="h-9 w-full text-muted-foreground" aria-label={`Add a shift for ${p.name} on ${fmtDate(d, "weekday")}`} onClick={() => openNew(p.id, d)}>
                              <PlusIcon aria-hidden />
                            </Button>
                          ) : null}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {/* Phones: one card per day. */}
          <ol className="space-y-3 md:hidden">
            {days.map((d) => {
              const list = schedule.shifts.filter((s) => dayOf(b, s.start) === d && (!member || s.memberId === member));
              const off = schedule.leave.filter((l) => l.from <= d && l.to >= d && (!member || l.memberId === member));
              return (
                <li key={d} className={cn("rounded-card border bg-card p-4", d === today && "border-primary")}>
                  <h3 className="font-heading font-semibold">
                    {fmtDate(d, "weekday")} {d === today ? <Badge variant="secondary">Today</Badge> : null}
                  </h3>
                  {list.length || off.length ? (
                    <ul className="mt-2 space-y-2">
                      {list.map((s) => (
                        <li key={s.id} className="flex items-center gap-3">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{s.memberName}</span>
                            <span className="block text-sm text-muted-foreground">
                              {span(b, s)} · {locationName(b, s.locationId)}
                            </span>
                          </span>
                          {plans || (s.memberId === b.viewer.memberId && s.start > new Date().toISOString()) ? (
                            <Button size="sm" variant="outline" onClick={() => openShift(s)}>
                              {plans ? "Edit" : "Swap"}
                            </Button>
                          ) : null}
                        </li>
                      ))}
                      {off.map((l) => (
                        <li key={l.id} className="text-sm text-muted-foreground">
                          {l.memberName}: {l.status === "approved" ? leaveKindLabel[l.kind].toLowerCase() : "leave requested"}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">No shifts.</p>
                  )}
                  {plans ? (
                    <Button variant="ghost" size="sm" className="mt-2" onClick={() => openNew(staff[0]!.id, d)}>
                      <PlusIcon aria-hidden />
                      Add shift
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <DayView business={b} schedule={schedule} date={date} member={member} locations={locs} onOpen={openShift} canOpen={(s) => plans || (s.memberId === b.viewer.memberId && s.start > new Date().toISOString())} />
      )}

      <RulesCard business={b} schedule={schedule} />

      {draft ? <ShiftDialog business={b} schedule={schedule} draft={draft} locations={locs} onClose={() => setDraft(null)} /> : null}
      {swapFor ? <SwapRequestDialog business={b} shift={swapFor} colleagues={schedule.staff.filter((s) => s.id !== b.viewer.memberId && s.locationIds.includes(swapFor.locationId))} onClose={() => setSwapFor(null)} /> : null}
    </div>
  );
}

function DayView({ business: b, schedule, date, member, locations, onOpen, canOpen }: { business: Business; schedule: BusinessSchedule; date: string; member: string; locations: Business["locations"]; onOpen: (s: BusinessShift) => void; canOpen: (s: BusinessShift) => boolean }) {
  const FROM = 6;
  const TO = 22;
  const pos = (iso: string) => {
    const [h, m] = time(b, iso).split(":").map(Number);
    return Math.min(100, Math.max(0, ((h! + m! / 60 - FROM) / (TO - FROM)) * 100));
  };
  const off = schedule.leave.filter((l) => l.from <= date && l.to >= date && (!member || l.memberId === member));
  return (
    <div className="space-y-4">
      {locations.map((l) => {
        const list = schedule.shifts.filter((s) => s.locationId === l.id && dayOf(b, s.start) === date && (!member || s.memberId === member));
        return (
          <SectionCard key={l.id} title={`${l.name} · ${new Set(list.map((s) => s.memberId)).size} on shift`}>
            {list.length ? (
              <ul className="space-y-3">
                {list.map((s) => (
                  <li key={s.id} className="grid gap-1 sm:grid-cols-[12rem_1fr] sm:items-center">
                    <span>
                      <span className="block font-medium">{s.memberName}</span>
                      <span className="block text-sm tabular-nums text-muted-foreground">
                        {span(b, s)} · {hoursLabel(mins(s))}
                      </span>
                    </span>
                    <div className="relative h-8 rounded-control bg-muted" aria-hidden>
                      <div className="absolute inset-y-1 rounded bg-primary/80" style={{ left: `${pos(s.start)}%`, width: `${Math.max(2, pos(s.end) - pos(s.start))}%` }} />
                    </div>
                    {canOpen(s) ? (
                      <Button size="sm" variant="ghost" className="justify-self-start sm:col-start-2" onClick={() => onOpen(s)}>
                        {can(b, "schedule.manage") ? `Edit ${s.memberName}'s shift` : "Ask to swap"}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No one on shift.</p>
            )}
          </SectionCard>
        );
      })}
      {off.length ? (
        <SectionCard title="On leave">
          <ul className="space-y-1 text-sm">
            {off.map((l) => (
              <li key={l.id}>
                {l.memberName}: {l.status === "approved" ? leaveKindLabel[l.kind].toLowerCase() : "leave requested, not approved yet"}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
      <p className="text-xs text-muted-foreground">Bars run from {FROM}:00 to {TO}:00.</p>
    </div>
  );
}

function RulesCard({ business: b, schedule }: { business: Business; schedule: BusinessSchedule }) {
  const r = schedule.rules;
  return (
    <details className="rounded-card border bg-card p-4">
      <summary className="cursor-pointer font-medium">Scheduling rules for {b.name}</summary>
      <ul className="mt-3 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
        <li>Up to {r.maxHoursPerDay} h a day and {r.maxHoursPerWeek} h a week per person.</li>
        <li>Overtime after {r.overtimeAfterHours} h in a week.</li>
        <li>At least {r.minRestHours} h between shifts.</li>
        <li>
          At least {r.minStaffPerDay} {r.minStaffPerDay === 1 ? "person" : "people"} per location on {r.openDays.map((d) => WEEKDAYS[d]!.slice(0, 3)).join(", ")}.
        </li>
        <li>No shifts on approved leave. Pending leave shows a warning.</li>
        <li>Clock-ins more than {r.lateAfterMinutes} min after the start count as late.</li>
      </ul>
    </details>
  );
}

function ShiftDialog({ business: b, schedule, draft, locations, onClose }: { business: Business; schedule: BusinessSchedule; draft: ShiftDraft; locations: Business["locations"]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState(draft);
  const [key] = useState(newKey);
  const [conflicts, setConflicts] = useState<ScheduleConflict[]>([]);
  const editing = Boolean(draft.id);
  const input = useMemo(() => ({ memberId: f.memberId, locationId: f.locationId, date: f.date, startTime: f.startTime, endTime: f.endTime, note: f.note || undefined }), [f]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      void checkShiftAction(b.id, input, draft.id).then((c) => live && setConflicts(c));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [b.id, input, draft.id]);
  const blocked = conflicts.some((c) => c.blocking);
  const people = schedule.staff.filter((s) => s.locationIds.includes(f.locationId) || s.id === f.memberId);
  const save = async () => {
    const r = editing ? await run(() => updateShiftAction(b.id, draft.id!, input, draft.version!), { success: "Shift updated" }) : await run(() => createShiftAction(b.id, input, key), { success: "Shift added" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? "Edit shift" : "Add a shift"}
      description="Checked against your scheduling rules as you fill it in. The change is saved to the history."
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {editing ? (
            <ConfirmDialog
              trigger={<Button variant="ghost">Remove shift</Button>}
              title="Remove this shift?"
              description="The person is told their shift was removed. A shift someone clocked in to can't be removed."
              confirmLabel="Remove shift"
              tone="destructive"
              onConfirm={async () => {
                const r = await run(() => deleteShiftAction(b.id, draft.id!, draft.version!), { success: "Shift removed" });
                if (r !== null) onClose();
                return r !== null;
              }}
            />
          ) : (
            <span />
          )}
          <SubmitButton pending={pending} disabled={blocked} onClick={save}>
            {editing ? "Save shift" : "Add shift"}
          </SubmitButton>
        </div>
      }
    >
      <div className="space-y-4">
        {locations.length > 1 ? <SelectInput id="sh-loc" label="Location" value={f.locationId} onChange={(v) => setF({ ...f, locationId: v })} options={locations.map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
        <SelectInput id="sh-member" label="Who" value={f.memberId} onChange={(v) => setF({ ...f, memberId: v })} options={people.map((p) => ({ value: p.id, label: `${p.name} (${hoursLabel(p.scheduledMinutes)} this week)` }))} error={errors.memberId} />
        <DateInput id="sh-date" label="Date" value={f.date} onChange={(v) => setF({ ...f, date: v })} error={errors.date} />
        <div className="grid grid-cols-2 gap-3">
          <SelectInput id="sh-start" label="Starts" value={f.startTime} onChange={(v) => setF({ ...f, startTime: v })} options={SHIFT_TIMES} error={errors.startTime} />
          <SelectInput id="sh-end" label="Ends" value={f.endTime} onChange={(v) => setF({ ...f, endTime: v })} options={SHIFT_TIMES} error={errors.endTime} />
        </div>
        <TextArea id="sh-note" label="Note (optional)" value={f.note} onChange={(v) => setF({ ...f, note: v })} rows={2} maxLength={200} error={errors.note} />
        <ConflictList conflicts={conflicts} />
      </div>
    </ResponsiveDialog>
  );
}

function SwapRequestDialog({ business: b, shift, colleagues, onClose }: { business: Business; shift: BusinessShift; colleagues: { id: string; name: string }[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [to, setTo] = useState(colleagues[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [key] = useState(newKey);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Ask to swap this shift"
      description={`${fmtDate(dayOf(b, shift.start), "weekday")}, ${span(b, shift)} at ${locationName(b, shift.locationId)}. A manager approves it; the rules are checked for the person taking it.`}
      footer={
        <SubmitButton
          pending={pending}
          disabled={!to}
          onClick={async () => {
            const r = await run(() => requestSwapAction(b.id, { shiftId: shift.id, toMemberId: to, reason: reason || undefined }, key), { success: "Swap requested" });
            if (r) onClose();
          }}
        >
          Ask for approval
        </SubmitButton>
      }
    >
      {colleagues.length ? (
        <div className="space-y-4">
          <SelectInput id="sw-to" label="Who takes it" value={to} onChange={setTo} options={colleagues.map((c) => ({ value: c.id, label: c.name }))} error={errors.toMemberId} />
          <TextArea id="sw-reason" label="Reason (optional)" value={reason} onChange={setReason} rows={2} maxLength={300} error={errors.reason} />
        </div>
      ) : (
        <p className="text-muted-foreground">No one else works at this location. Ask your manager to cover it.</p>
      )}
    </ResponsiveDialog>
  );
}

// ---- Clock in ----------------------------------------------------------------------------------------------------------

export function ClockScreen({ business: b, state, posters, presetLocation }: { business: Business; state: ClockState; posters: CheckInPoster[]; presetLocation?: string }) {
  const { run, pending, errors } = useAdminWrite();
  const fallback = state.shift && state.locations.some((l) => l.id === state.shift!.locationId) ? state.shift.locationId : (state.locations[0]?.id ?? "");
  const [loc, setLoc] = useState(presetLocation && state.locations.some((l) => l.id === presetLocation) ? presetLocation : fallback);
  const [scan, setScan] = useState(false);
  const [key, setKey] = useState(newKey);
  const open = state.open;
  const clockIn = async (method: "app" | "qr", code?: string) => {
    const r = await run(() => clockInAction(b.id, { locationId: loc, method, code }, key), { success: "Clocked in" });
    if (r) {
      setKey(newKey());
      setScan(false);
    }
    return r;
  };
  return (
    <div className="space-y-6">
      <section aria-labelledby="clock-h" className="rounded-card border bg-card p-6 shadow-card">
        <h2 id="clock-h" className="font-heading text-lg font-semibold">
          {open ? "You're clocked in" : "Clock in"}
        </h2>
        {open ? (
          <div className="mt-2 space-y-4">
            <p className="text-muted-foreground">
              At {locationName(b, open.locationId)} since {time(b, open.clockIn)}
              {open.late ? " (late)" : ""}. {open.method === "qr" ? "Checked in with the site QR code." : "Checked in on the app."}
            </p>
            <SubmitButton size="lg" pending={pending} onClick={() => run(() => clockOutAction(b.id, open.id), { success: "Clocked out" })}>
              <LogOutIcon aria-hidden />
              Clock out
            </SubmitButton>
          </div>
        ) : (
          <div className="mt-2 space-y-4">
            <p className="text-muted-foreground">{state.shift ? `Your ${dayOf(b, state.shift.start) === localDateInZone(new Date(), b.timeZone) ? "shift today" : `next shift (${fmtDate(dayOf(b, state.shift.start), "weekday")})`}: ${span(b, state.shift)} at ${locationName(b, state.shift.locationId)}.` : "You have no shift coming up. You can still clock in for extra work."}</p>
            {state.locations.length ? (
              <>
                {state.locations.length > 1 ? <SelectInput id="clk-loc" label="Where are you?" value={loc} onChange={setLoc} options={state.locations.map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
                {errors.code ? (
                  <p role="alert" className="text-sm text-destructive">
                    {errors.code}
                  </p>
                ) : null}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button size="lg" onClick={() => setScan(true)} disabled={!loc}>
                    <QrCodeIcon aria-hidden />
                    Scan the site QR code
                  </Button>
                  {state.locations.find((l) => l.id === loc)?.qrRequired ? null : (
                    <SubmitButton size="lg" variant="outline" pending={pending && !scan} disabled={!loc} onClick={() => clockIn("app")}>
                      <LogInIcon aria-hidden />
                      Clock in without scanning
                    </SubmitButton>
                  )}
                </div>
                {state.locations.find((l) => l.id === loc)?.qrRequired ? <p className="text-sm text-muted-foreground">{locationName(b, loc)} needs the site QR code to clock in.</p> : null}
              </>
            ) : (
              <p>None of your locations can take clock-ins right now.</p>
            )}
          </div>
        )}
      </section>

      <SectionCard title="Today">
        {state.today.length ? (
          <ul className="divide-y">
            {state.today.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {locationName(b, e.locationId)}: {time(b, e.clockIn)} to {e.clockOut ? time(b, e.clockOut) : "now"}
                </span>
                <span className="flex gap-2">
                  {e.late ? <Badge variant="destructive">Late</Badge> : null}
                  <Badge variant="outline">{e.method === "qr" ? "QR" : e.method === "app" ? "App" : "Manager"}</Badge>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No clock-ins today yet.</p>
        )}
      </SectionCard>

      {posters.length ? (
        <section aria-labelledby="posters-h" className="space-y-3">
          <h2 id="posters-h" className="font-heading text-lg font-semibold">
            Check-in posters
          </h2>
          <p className="text-sm text-muted-foreground">Print the poster for each site and put it by the door. Staff scan it to clock in, which proves they&rsquo;re on site.</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {posters.map((p) => (
              <QrCodeCard key={p.locationId} imageUrl={p.qrUrl} value={p.code} title={`${p.locationName} check-in`} description="Or type the code under the QR code." />
            ))}
          </div>
        </section>
      ) : null}

      {scan ? (
        <ResponsiveDialog open onOpenChange={setScan} title="Scan the site QR code" description={`Point your camera at the poster at ${locationName(b, loc)}.`}>
          <QrScanner
            manualLabel="Check-in code"
            onResult={async (text) => {
              const code = text.trim().split(/[?&=:/]/).pop() ?? text;
              const r = await clockIn("qr", code);
              if (!r) throw new Error("rejected");
            }}
          />
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

// ---- Timesheets ----------------------------------------------------------------------------------------------------------

export function TimesheetsScreen({ business: b, sheets, week, today, base }: { business: Business; sheets: Timesheet[]; week: string; today: string; base: string }) {
  const plans = can(b, "schedule.manage");
  const nav = useParamNav(`${base}/schedule/timesheets`, { week });
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState<Timesheet | null>(null);
  const [returning, setReturning] = useState<Timesheet | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const mine = sheets.find((s) => s.memberId === b.viewer.memberId);
  const thisWeek = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const columns: DataColumn<Timesheet>[] = [
    { id: "name", header: "Person", cell: (t) => <span className="font-medium">{t.memberName}</span>, sortable: true, sortValue: (t) => t.memberName },
    { id: "scheduled", header: "Scheduled", cell: (t) => hoursLabel(t.scheduledMinutes), align: "end", hideOnMobile: true },
    { id: "worked", header: "Worked", cell: (t) => hoursLabel(t.workedMinutes), align: "end", sortable: true, sortValue: (t) => t.workedMinutes },
    { id: "overtime", header: "Overtime", cell: (t) => (t.overtimeMinutes ? <Badge variant="destructive">{hoursLabel(t.overtimeMinutes)}</Badge> : "—"), align: "end", sortable: true, sortValue: (t) => t.overtimeMinutes },
    { id: "late", header: "Late", cell: (t) => t.entries.filter((e) => e.late).length || "—", align: "end", hideOnMobile: true },
    { id: "status", header: "Status", cell: (t) => <StatusBadge size="sm" {...timesheetBadge[t.status]} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (t) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen(t)}>
            Hours
          </Button>
          {plans && t.status === "submitted" && t.memberId !== b.viewer.memberId ? (
            <>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => (setReturning(t), setNote(""))}>
                Send back
              </Button>
              <SubmitButton
                size="sm"
                pending={pending && busy === t.id}
                disabled={pending}
                onClick={async () => {
                  setBusy(t.id);
                  await run(() => decideTimesheetAction(b.id, t.id, "approved", "", t.version), { success: `Approved ${t.memberName}'s timesheet` });
                  setBusy(null);
                }}
              >
                Approve
              </SubmitButton>
            </>
          ) : null}
          {t.memberId === b.viewer.memberId && (t.status === "open" || t.status === "rejected") && week <= today ? (
            <SubmitButton size="sm" pending={pending && busy === t.id} disabled={pending} onClick={async () => (setBusy(t.id), await run(() => submitTimesheetAction(b.id, t.id, t.version), { success: "Timesheet sent" }), setBusy(null))}>
              Send for approval
            </SubmitButton>
          ) : null}
        </div>
      ),
    },
  ];
  const waiting = sheets.filter((s) => s.status === "submitted").length;
  return (
    <div className="space-y-6">
      <Toolbar>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="size-11" aria-label="Previous week" onClick={() => nav({ week: addDays(week, -7) })}>
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button variant="outline" className="h-11" onClick={() => nav({ week: undefined })}>
            This week
          </Button>
          <Button variant="outline" size="icon" className="size-11" aria-label="Next week" disabled={week >= thisWeek} onClick={() => nav({ week: addDays(week, 7) })}>
            <ChevronRightIcon aria-hidden />
          </Button>
          <h2 className="ml-2 font-heading text-base font-semibold" aria-live="polite">
            Week of {fmtDate(week, "dayMonth")}
          </h2>
        </div>
        {plans && sheets.length ? (
          <Button
            variant="outline"
            className="sm:ml-auto"
            onClick={() =>
              downloadCsv(
                `${b.slug}-timesheets-${week}.csv`,
                ["Person", "Week", "Scheduled hours", "Worked hours", "Overtime hours", "Late clock-ins", "Status"],
                sheets.map((t) => [t.memberName, t.weekStart, (t.scheduledMinutes / 60).toFixed(2), (t.workedMinutes / 60).toFixed(2), (t.overtimeMinutes / 60).toFixed(2), t.entries.filter((e) => e.late).length, t.status]),
              )
            }
          >
            <DownloadIcon aria-hidden />
            Export CSV
          </Button>
        ) : null}
      </Toolbar>
      {plans ? (
        <StatGroup
          label="This week"
          stats={[
            { label: "People", value: sheets.length, href: `${base}/schedule/timesheets?week=${week}` },
            { label: "Waiting for approval", value: waiting, href: `${base}/schedule/timesheets?week=${week}` },
            { label: "Hours worked", value: hoursLabel(sheets.reduce((n, s) => n + s.workedMinutes, 0)), href: `${base}/schedule/timesheets?week=${week}` },
            { label: "Overtime", value: hoursLabel(sheets.reduce((n, s) => n + s.overtimeMinutes, 0)), href: `${base}/schedule/timesheets?week=${week}` },
          ]}
        />
      ) : mine?.decision?.note && mine.status === "rejected" ? (
        <Alert variant="destructive">
          <AlertTriangleIcon aria-hidden />
          <AlertTitle>Sent back by {mine.decision.by}</AlertTitle>
          <AlertDescription>{mine.decision.note}</AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        columns={columns}
        rows={sheets}
        getRowId={(t) => t.id}
        sortMode="client"
        caption={`Timesheets for the week of ${fmtDate(week, "dayMonth")}`}
        empty={<EmptyState icon={TimerIcon} title="No hours this week" description={plans ? "Timesheets fill in as people clock in and out." : "Clock in at the start of your shift; your hours show here."} />}
      />
      {open ? (
        <ResponsiveDialog open onOpenChange={() => setOpen(null)} title={`${open.memberName}, week of ${fmtDate(open.weekStart, "dayMonth")}`} description={`${hoursLabel(open.workedMinutes)} worked of ${hoursLabel(open.scheduledMinutes)} scheduled.`}>
          {open.entries.length ? (
            <ul className="divide-y">
              {open.entries.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    <span className="font-medium">{fmtDate(dayOf(b, e.clockIn), "weekday")}</span> · {locationName(b, e.locationId)}
                    <span className="block tabular-nums text-muted-foreground">
                      {time(b, e.clockIn)} to {e.clockOut ? time(b, e.clockOut) : "still clocked in"}
                      {e.breakMinutes ? `, ${e.breakMinutes} min break` : ""}
                    </span>
                  </span>
                  <span className="flex gap-2">
                    {e.late ? <Badge variant="destructive">Late</Badge> : null}
                    <Badge variant="outline">{e.method === "qr" ? "QR" : e.method === "app" ? "App" : "Manager"}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No clock-ins this week.</p>
          )}
          {open.decision ? (
            <p className="mt-3 text-sm text-muted-foreground">
              {open.status === "approved" ? "Approved" : "Sent back"} by {open.decision.by} on {fmtDate(open.decision.on, "dayMonth")}
              {open.decision.note ? `: ${open.decision.note}` : "."}
            </p>
          ) : null}
        </ResponsiveDialog>
      ) : null}
      {returning ? (
        <ResponsiveDialog
          open
          onOpenChange={() => setReturning(null)}
          title={`Send back ${returning.memberName}'s timesheet`}
          description="Say what needs fixing. They can correct it and send it again."
          footer={
            <SubmitButton pending={pending} onClick={async () => (await run(() => decideTimesheetAction(b.id, returning.id, "rejected", note, returning.version), { success: "Timesheet sent back" })) && setReturning(null)}>
              Send back
            </SubmitButton>
          }
        >
          <TextArea id="ts-note" label="What needs fixing" value={note} onChange={setNote} rows={3} maxLength={500} error={errors.note} />
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

// ---- Swaps ---------------------------------------------------------------------------------------------------------------

export function SwapsScreen({ business: b, swaps, myShifts, colleagues }: { business: Business; swaps: ShiftSwap[]; myShifts: BusinessShift[]; colleagues: { id: string; name: string; locationIds: string[] }[] }) {
  const plans = can(b, "schedule.manage");
  const { run, pending } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [pick, setPick] = useState<BusinessShift | null>(null);
  const pendingList = swaps.filter((s) => s.status === "pending");
  const decided = swaps.filter((s) => s.status !== "pending");
  const act = async (s: ShiftSwap, decision: "approved" | "declined") => {
    setBusy(s.id + decision);
    await run(() => decideSwapAction(b.id, s.id, decision, "", s.version), { success: decision === "approved" ? "Swap approved" : "Swap declined" });
    setBusy(null);
  };
  const columns: DataColumn<ShiftSwap>[] = [
    { id: "shift", header: "Shift", cell: (s) => <span className="font-medium">{`${fmtDate(dayOf(b, s.shift.start), "weekday")}, ${span(b, s.shift)}`}</span> },
    { id: "from", header: "From", cell: (s) => s.from.name },
    { id: "to", header: "To", cell: (s) => s.to?.name ?? "—" },
    { id: "status", header: "Status", cell: (s) => <StatusBadge size="sm" {...swapBadge[s.status]} /> },
    { id: "by", header: "Decided by", cell: (s) => (s.decision ? `${s.decision.by}, ${fmtDate(s.decision.on, "dayMonth")}` : "—"), hideOnMobile: true },
  ];
  return (
    <div className="space-y-6">
      {!plans ? (
        <Toolbar>
          <Button onClick={() => setAsking(true)} disabled={!myShifts.length}>
            <ArrowLeftRightIcon aria-hidden />
            Ask to swap a shift
          </Button>
          {!myShifts.length ? <p className="text-sm text-muted-foreground">You have no upcoming shifts to swap.</p> : null}
        </Toolbar>
      ) : null}
      <section aria-labelledby="swaps-pending" className="space-y-3">
        <h2 id="swaps-pending" className="font-heading text-lg font-semibold">
          {plans ? "Waiting for you" : "Your requests"}
        </h2>
        {pendingList.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">
            {pendingList.map((s) => {
              const blocking = s.conflicts.filter((c) => c.blocking);
              return (
                <li key={s.id} className="space-y-3 rounded-card border bg-card p-4 shadow-card">
                  <div>
                    <p className="font-medium">
                      {s.from.name} → {s.to?.name ?? "anyone"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {fmtDate(dayOf(b, s.shift.start), "weekday")}, {span(b, s.shift)} at {locationName(b, s.shift.locationId)}
                    </p>
                    {s.reason ? <p className="mt-1 text-sm">“{s.reason}”</p> : null}
                  </div>
                  <ConflictList conflicts={s.conflicts} />
                  <div className="flex flex-wrap justify-end gap-2">
                    {plans ? (
                      <>
                        <SubmitButton size="sm" variant="outline" pending={pending && busy === s.id + "declined"} disabled={pending} onClick={() => act(s, "declined")}>
                          Decline
                        </SubmitButton>
                        <SubmitButton size="sm" pending={pending && busy === s.id + "approved"} disabled={pending || blocking.length > 0} onClick={() => act(s, "approved")}>
                          Approve swap
                        </SubmitButton>
                      </>
                    ) : s.from.id === b.viewer.memberId ? (
                      <SubmitButton size="sm" variant="outline" pending={pending && busy === s.id} disabled={pending} onClick={async () => (setBusy(s.id), await run(() => cancelSwapAction(b.id, s.id, s.version), { success: "Request cancelled" }), setBusy(null))}>
                        Cancel request
                      </SubmitButton>
                    ) : (
                      <Badge variant="secondary">Waiting for a manager</Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={ArrowLeftRightIcon} title="No swaps waiting" description={plans ? "When someone asks to hand over a shift, it shows here for approval." : "Ask to swap one of your upcoming shifts with a colleague."} />
        )}
      </section>
      {decided.length ? (
        <section aria-labelledby="swaps-done" className="space-y-3">
          <h2 id="swaps-done" className="font-heading text-lg font-semibold">
            Decided
          </h2>
          <DataTable columns={columns} rows={decided} getRowId={(s) => s.id} caption="Decided swaps" />
        </section>
      ) : null}
      {asking ? (
        <ResponsiveDialog open onOpenChange={setAsking} title="Which shift?" description="Pick one of your upcoming shifts.">
          <ul className="divide-y">
            {myShifts.map((s) => (
              <li key={s.id}>
                <Button variant="ghost" className="h-auto min-h-12 w-full justify-between gap-2 px-2 py-2 font-normal" onClick={() => (setPick(s), setAsking(false))}>
                  <span>
                    {fmtDate(dayOf(b, s.start), "weekday")}, {span(b, s)}
                  </span>
                  <span className="text-sm text-muted-foreground">{locationName(b, s.locationId)}</span>
                </Button>
              </li>
            ))}
          </ul>
        </ResponsiveDialog>
      ) : null}
      {pick ? <SwapRequestDialog business={b} shift={pick} colleagues={colleagues.filter((c) => c.id !== b.viewer.memberId && c.locationIds.includes(pick.locationId))} onClose={() => setPick(null)} /> : null}
    </div>
  );
}

// ---- History -------------------------------------------------------------------------------------------------------------

export function HistoryScreen({ business: b, changes }: { business: Business; changes: ScheduleChange[] }) {
  const [kind, setKind] = useState("all");
  const rows = changes.filter((c) => kind === "all" || (kind === "blocked" ? c.kind === "blocked" : c.kind !== "blocked"));
  const columns: DataColumn<ScheduleChange>[] = [
    { id: "at", header: "When", cell: (c) => <span className="tabular-nums">{formatInZone(c.at, "datetime", b.timeZone)}</span>, sortable: true, sortValue: (c) => c.at },
    { id: "kind", header: "Change", cell: (c) => (c.kind === "blocked" ? <Badge variant="destructive">{changeLabel[c.kind]}</Badge> : <Badge variant="secondary">{changeLabel[c.kind]}</Badge>) },
    { id: "summary", header: "What happened", cell: (c) => c.summary },
    { id: "by", header: "By", cell: (c) => c.by, hideOnMobile: true },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Show" value={kind} onChange={setKind} options={[{ value: "all", label: "Everything" }, { value: "approved", label: "Saved changes" }, { value: "blocked", label: "Blocked by a rule" }]} />
        <Button
          variant="outline"
          className="sm:ml-auto"
          disabled={!rows.length}
          onClick={() => downloadCsv(`${b.slug}-schedule-history.csv`, ["When", "Change", "What happened", "By"], rows.map((c) => [c.at, changeLabel[c.kind], c.summary, c.by]))}
        >
          <DownloadIcon aria-hidden />
          Export CSV
        </Button>
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(c) => c.id} sortMode="client" caption="Schedule history" empty={<EmptyState icon={HistoryIcon} title="Nothing yet" description="Shift changes, swaps, timesheet decisions and blocked attempts show here." />} />
    </div>
  );
}

/** Quick link back to the rota (used on sub-pages' empty states). */
export function RotaLink({ base }: { base: string }) {
  return (
    <ButtonLink href={`${base}/schedule`} variant="outline">
      Open the rota
    </ButtonLink>
  );
}
