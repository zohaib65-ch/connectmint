"use client";

// HCL-09 Check-ins and leave: the daily check-in and check-out log (with corrections) and leave requests to approve
// or decline. Approving shows what happens to that staff member's tasks and checklists on those days.

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarOffIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { TextareaField } from "@/components/forms/fields";
import { TimeField } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useOnline } from "@/hooks/use-online";
import type { AttendanceRecord, HcPerson, LeaveImpact, LeaveRequest } from "@/lib/api/domains/home-connect/types";
import type { Page } from "@/lib/api/domains/home-connect/contract";
import { zonedToUtc } from "@/lib/format/date";
import { correctAttendanceAction, decideLeaveAction, leaveImpactAction } from "../actions";
import { addDays, attendanceBadge, fmtDate, fmtRange, leaveBadge, leaveTypeLabel, partOfDayLabel, problemText } from "../labels";
import { HcLiveRefresh, newKey, PersonAvatar, PlainSelect, useHcAction } from "./HcClient";

type Ctx = { campId: string; householdId: string; timeZone: string; manager: boolean; today: string };

const timeOf = (iso: string | undefined, tz: string) => (iso ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(new Date(iso)) : "");

export function AttendanceScreen({
  ctx,
  tab,
  range,
  staffId,
  leaveStatus,
  openLeaveId,
  log,
  leave,
  people,
  extraTabs,
  extra,
}: {
  ctx: Ctx;
  tab: "log" | "leave" | (string & {});
  range: { from: string; to: string };
  staffId?: string;
  leaveStatus: "pending" | "decided";
  openLeaveId?: string;
  log: Page<AttendanceRecord>;
  leave: LeaveRequest[];
  people: HcPerson[];
  /** M3 full HomeConnect: more tabs (timesheets, reports, balances); `extra` renders when one is open. */
  extraTabs?: { id: string; label: string }[];
  extra?: ReactNode;
}) {
  const online = useOnline();
  const path = usePathname();
  const router = useRouter();
  const [correcting, setCorrecting] = useState<AttendanceRecord | null>(null);
  const [deciding, setDeciding] = useState<LeaveRequest | null>(() => leave.find((l) => l.id === openLeaveId && l.status === "pending") ?? null);
  const staff = people.filter((p) => p.kind === "staff" && p.status !== "invited");
  const rangeQs = (from: string) => `${path}?from=${from}${staffId ? `&staff=${staffId}` : ""}`;

  return (
    <div className="grid gap-4">
      <HcLiveRefresh householdIds={[ctx.householdId]} />
      {!online ? <OfflineBanner message="You’re offline. Showing check-ins and leave as they were when you last loaded them. Decisions and corrections need a connection." /> : null}
      <NavTabs
        label="Check-ins and leave"
        active={tab}
        tabs={[
          { id: "log", label: "Check-in log", href: path },
          { id: "leave", label: "Leave requests", href: `${path}?tab=leave`, count: leaveStatus === "pending" && leave.length ? leave.length : undefined },
          ...(extraTabs ?? []).map((t) => ({ id: t.id, label: t.label, href: `${path}?tab=${t.id}` })),
        ]}
        scroll
      />
      {extraTabs?.some((t) => t.id === tab) ? extra : null}

      {tab === "log" ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-2">
              <ButtonLink href={rangeQs(addDays(range.from, -7))} variant="outline" size="icon" className="size-11" aria-label="Previous week">
                <ChevronLeftIcon aria-hidden />
              </ButtonLink>
              <p className="font-medium">{fmtRange(range.from, range.to)}</p>
              <ButtonLink href={rangeQs(addDays(range.from, 7))} variant="outline" size="icon" className="size-11" aria-label="Next week" aria-disabled={range.to >= ctx.today || undefined}>
                <ChevronRightIcon aria-hidden />
              </ButtonLink>
            </div>
            <div className="w-56">
              <PlainSelect
                id="att-staff"
                label="Staff member"
                value={staffId ?? "all"}
                onChange={(v) => router.push(`${path}?from=${range.from}${v === "all" ? "" : `&staff=${v}`}`)}
                options={[{ value: "all", label: "Everyone" }, ...staff.map((p) => ({ value: p.id, label: p.name }))]}
              />
            </div>
          </div>
          <DataTable
            rows={log.items}
            getRowId={(r) => r.id}
            page={log.page}
            pageSize={log.pageSize}
            total={log.total}
            empty={<EmptyState icon={ClockIcon} title="No check-ins in this week" description="Staff check in and out from their workspace. Their times show here." className="border-0" />}
            mobileRow={(r) => (
              <div className="grid gap-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {r.staff.name} <StatusBadge status={attendanceBadge[r.status].status} label={attendanceBadge[r.status].label} size="sm" />
                  {r.corrections.length ? <StatusBadge status="corrected" label="Corrected" size="sm" /> : null}
                </p>
                <p className="text-sm text-muted-foreground">
                  {fmtDate(r.date, "weekday")} · {r.checkInAt ? timeOf(r.checkInAt, ctx.timeZone) : "—"} to {r.checkOutAt ? timeOf(r.checkOutAt, ctx.timeZone) : "—"}
                  {r.scheduled ? ` (scheduled ${r.scheduled.start}–${r.scheduled.end})` : ""}
                </p>
                {r.note ? <p className="text-sm">“{r.note}”</p> : null}
                {ctx.manager && r.status !== "on_leave" && r.status !== "not_scheduled" ? (
                  <Button size="sm" variant="outline" className="min-h-11 w-fit" disabled={!online} onClick={() => setCorrecting(r)}>
                    Correct
                  </Button>
                ) : null}
              </div>
            )}
            columns={[
              { id: "date", header: "Date", cell: (r) => fmtDate(r.date, "weekday") },
              {
                id: "staff",
                header: "Staff",
                cell: (r) => (
                  <span className="flex items-center gap-2">
                    <PersonAvatar person={r.staff} className="size-6" />
                    {r.staff.name}
                  </span>
                ),
              },
              { id: "sched", header: "Scheduled", cell: (r) => (r.scheduled ? `${r.scheduled.start}–${r.scheduled.end}` : "—") },
              {
                id: "in",
                header: "In",
                cell: (r) => (
                  <span className="tabular">
                    {timeOf(r.checkInAt, ctx.timeZone) || "—"}
                    {r.clientCheckInAt && r.checkInAt && Math.abs(Date.parse(r.checkInAt) - Date.parse(r.clientCheckInAt)) > 5 * 60_000 ? <span className="block text-xs text-muted-foreground">Synced later (offline)</span> : null}
                  </span>
                ),
              },
              { id: "out", header: "Out", cell: (r) => <span className="tabular">{timeOf(r.checkOutAt, ctx.timeZone) || "—"}</span> },
              {
                id: "status",
                header: "Status",
                cell: (r) => (
                  <span className="flex flex-wrap gap-1">
                    <StatusBadge status={attendanceBadge[r.status].status} label={attendanceBadge[r.status].label} size="sm" />
                    {r.corrections.length ? <StatusBadge status="corrected" label="Corrected" size="sm" /> : null}
                  </span>
                ),
              },
              {
                id: "act",
                header: <span className="sr-only">Actions</span>,
                align: "end",
                cell: (r) =>
                  ctx.manager && r.status !== "on_leave" && r.status !== "not_scheduled" ? (
                    <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setCorrecting(r)}>
                      Correct
                    </Button>
                  ) : null,
              },
            ]}
          />
        </>
      ) : (
        <>
          <NavTabs
            label="Leave status"
            active={leaveStatus}
            scroll
            tabs={[
              { id: "pending", label: "To decide", href: `${path}?tab=leave` },
              { id: "decided", label: "Decided", href: `${path}?tab=leave&leave_status=decided` },
            ]}
          />
          {!ctx.manager ? (
            <Alert>
              <AlertDescription>Only household managers can approve or decline leave.</AlertDescription>
            </Alert>
          ) : null}
          {leave.length ? (
            <ItemGroup className="gap-2">
              {leave.map((l) => (
                <Item key={l.id} variant="outline" className="flex-wrap sm:flex-nowrap">
                  <PersonAvatar person={l.staff} />
                  <ItemContent>
                    <ItemTitle>
                      {l.staff.name} <StatusBadge status={leaveBadge[l.status].status} label={leaveBadge[l.status].label} size="sm" />
                    </ItemTitle>
                    <ItemDescription>
                      {leaveTypeLabel[l.type]} · {fmtRange(l.startDate, l.endDate)}
                      {l.partOfDay !== "full" ? ` · ${partOfDayLabel[l.partOfDay].toLowerCase()}` : ""}
                    </ItemDescription>
                    {l.reason ? <ItemDescription>“{l.reason}”</ItemDescription> : null}
                    {l.decidedBy ? (
                      <ItemDescription>
                        {l.status === "approved" ? "Approved" : l.status === "declined" ? "Declined" : "Cancelled"} by {l.decidedBy}
                        {l.decisionReason ? `: ${l.decisionReason}` : ""}
                      </ItemDescription>
                    ) : null}
                  </ItemContent>
                  {ctx.manager && l.status === "pending" ? (
                    <ItemActions className="w-full justify-end sm:w-auto">
                      <Button size="sm" className="min-h-11" disabled={!online} onClick={() => setDeciding(l)}>
                        Review
                      </Button>
                    </ItemActions>
                  ) : null}
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <EmptyState
              icon={CalendarOffIcon}
              title={leaveStatus === "pending" ? "No leave to decide" : "No decided leave yet"}
              description={leaveStatus === "pending" ? "Staff request leave from their workspace. Requests show here for a manager to decide." : "Approved and declined requests show here."}
            />
          )}
        </>
      )}

      {correcting ? <CorrectDialog ctx={ctx} record={correcting} onClose={() => setCorrecting(null)} /> : null}
      {deciding ? <DecideDialog ctx={ctx} leave={deciding} onClose={() => setDeciding(null)} /> : null}
    </div>
  );
}

const correctSchema = z.object({ checkIn: z.string(), checkOut: z.string(), reason: z.string().trim().min(3, "Say why you’re correcting this.").max(300) }).superRefine((v, c) => {
  if (!v.checkIn && !v.checkOut) c.addIssue({ code: "custom", path: ["checkIn"], message: "Enter a check-in or check-out time." });
  if (v.checkIn && v.checkOut && v.checkOut <= v.checkIn) c.addIssue({ code: "custom", path: ["checkOut"], message: "Check-out must be after check-in." });
});

function CorrectDialog({ ctx, record, onClose }: { ctx: Ctx; record: AttendanceRecord; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof correctSchema>>({ resolver: zodResolver(correctSchema), defaultValues: { checkIn: timeOf(record.checkInAt, ctx.timeZone), checkOut: timeOf(record.checkOutAt, ctx.timeZone), reason: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec(
      "correct",
      () =>
        correctAttendanceAction({
          campId: ctx.campId,
          key,
          recordId: record.id,
          version: record.version,
          checkInAt: v.checkIn ? zonedToUtc(record.date, v.checkIn, ctx.timeZone) : undefined,
          checkOutAt: v.checkOut ? zonedToUtc(record.date, v.checkOut, ctx.timeZone) : undefined,
          reason: v.reason,
        }),
      { success: "Check-in corrected. The original times are kept in the history." },
    );
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Correct ${record.staff.name}’s times`}
      description={`${fmtDate(record.date, "long")}. Times in ${ctx.timeZone}.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-correct" pending={busy === "correct"} className="min-h-11">
            Save correction
          </SubmitButton>
        </>
      }
    >
      <form id="hc-correct" noValidate onSubmit={save} className="grid gap-4 py-2">
        <div className="grid grid-cols-2 gap-4">
          <TimeField control={form.control} name="checkIn" label="Checked in" stepMinutes={5} />
          <TimeField control={form.control} name="checkOut" label="Checked out" stepMinutes={5} />
        </div>
        <TextareaField control={form.control} name="reason" label="Reason" rows={2} placeholder="For example, Forgot to check out" />
        {record.corrections.length ? (
          <div className="text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Earlier corrections</p>
            {record.corrections.map((c, i) => (
              <p key={i}>
                {c.by}: {c.reason}
              </p>
            ))}
          </div>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}

const declineSchema = z.object({ reason: z.string().max(300) });

function DecideDialog({ ctx, leave, onClose }: { ctx: Ctx; leave: LeaveRequest; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const [impact, setImpact] = useState<LeaveImpact | null>(null);
  const [impactError, setImpactError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof declineSchema>>({ resolver: zodResolver(declineSchema), defaultValues: { reason: "" } });

  useEffect(() => {
    let live = true;
    leaveImpactAction({ campId: ctx.campId, leaveId: leave.id })
      .then((r) => {
        if (!live) return;
        if (r.ok) setImpact(r.data);
        else setImpactError(problemText(r.problem));
      })
      .catch(() => live && setImpactError("We couldn’t check the effect on tasks. You can still decide."));
    return () => {
      live = false;
    };
  }, [ctx.campId, leave.id]);

  const decide = (decision: "approve" | "decline") =>
    form.handleSubmit(async (v) => {
      const r = await exec("decide", () => decideLeaveAction({ campId: ctx.campId, key: `${key}-${decision}`, leaveId: leave.id, version: leave.version, decision, reason: v.reason || undefined }), {
        success: decision === "approve" ? `Leave approved. ${leave.staff.name} has been told and tasks are updated.` : `Leave declined. ${leave.staff.name} has been told.`,
      });
      if (r.ok) onClose();
    })();

  const all = impact ? [...impact.occurrences.map((o) => ({ id: o.occurrenceId, title: o.title, date: o.dueDate, effect: o.effect, to: o.reassignTo?.name })), ...impact.checklistRuns.map((c) => ({ id: `${c.checklistId}~${c.date}`, title: c.title, date: c.date, effect: c.effect, to: c.reassignTo?.name }))] : [];
  const effectText = (e: string, to?: string) => (e === "skip" ? "Skipped" : e === "reassign" ? `Given to ${to ?? "someone else"}` : "Flagged for you to reassign");

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Leave for ${leave.staff.name}`}
      description={`${leaveTypeLabel[leave.type]} · ${fmtRange(leave.startDate, leave.endDate)}${leave.partOfDay !== "full" ? ` · ${partOfDayLabel[leave.partOfDay].toLowerCase()}` : ""}`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" disabled={busy !== null} onClick={() => void decide("decline")}>
            Decline
          </Button>
          <Button className="min-h-11" disabled={busy !== null} onClick={() => void decide("approve")}>
            Approve
          </Button>
        </>
      }
    >
      <div className="grid gap-4 py-2">
        {leave.reason ? <p className="text-sm">“{leave.reason}”</p> : null}
        <div>
          <p className="mb-2 text-sm font-medium">If you approve</p>
          {impactError ? (
            <p className="text-sm text-muted-foreground">{impactError}</p>
          ) : !impact ? (
            <div className="grid gap-2" aria-busy>
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ) : all.length ? (
            <ul className="grid gap-1 text-sm">
              {all.map((x) => (
                <li key={x.id} className="flex flex-wrap justify-between gap-2 border-b py-1 last:border-0">
                  <span>
                    {x.title} · {fmtDate(x.date, "weekday")}
                  </span>
                  <span className={x.effect === "unassigned" ? "font-medium" : "text-muted-foreground"}>{effectText(x.effect, x.to)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No tasks or checklists fall on these days.</p>
          )}
        </div>
        <form noValidate onSubmit={(e) => e.preventDefault()}>
          <TextareaField control={form.control} name="reason" label="Note to them (optional)" rows={2} placeholder="Shown with your decision" />
        </form>
      </div>
    </ResponsiveDialog>
  );
}
