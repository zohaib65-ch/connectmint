"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarClockIcon, CalendarPlusIcon, ListChecksIcon, MoreVerticalIcon, WifiOffIcon } from "lucide-react";
import { TextareaField } from "@/components/forms/fields";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { ActionItemWithMeeting, Meeting, MeetingPage } from "@/lib/api/domains/meetings/types";
import { cn } from "@/lib/utils";
import { useOnline } from "@/hooks/use-online";
import { cancelMeetingAction } from "../actions";
import { cancelSchema } from "../schemas";
import { DialogShell, Unmapped, plural, useDialogForm } from "./common";
import { MeetingDialog } from "./MeetingDialog";

type Props = {
  campId: string;
  committeeId: string;
  meetingsHref: string;
  timeZone: string;
  tab: "upcoming" | "past";
  page: number;
  pageSize: number;
  data: MeetingPage;
  actionItems: ActionItemWithMeeting[];
};

const minutesBadge = {
  none: { status: "draft", label: "No minutes" },
  draft: { status: "pending", label: "Minutes draft" },
  approved: { status: "approved", label: "Minutes approved" },
} as const;

function DateBlock({ iso, timeZone }: { iso: string; timeZone: string }) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", weekday: "short" }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return (
    <span aria-hidden className="flex size-12 shrink-0 flex-col items-center justify-center rounded-card border bg-muted text-center leading-tight">
      <span className="text-[11px] text-muted-foreground">{get("weekday")}</span>
      <span className="font-heading text-lg tabular">{get("day")}</span>
      <span className="text-[11px] text-muted-foreground">{get("month")}</span>
    </span>
  );
}

function MeetingRow({
  meeting,
  href,
  timeZone,
  past,
  menu,
}: {
  meeting: Meeting;
  href: string;
  timeZone: string;
  past: boolean;
  menu?: React.ReactNode;
}) {
  const where = meeting.place ?? (meeting.onlineUrl ? "Online" : undefined);
  return (
    <li className="flex items-stretch gap-1 border-b last:border-b-0">
      <Link href={href} className="flex min-h-11 flex-1 items-center gap-3 px-3 py-3 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <DateBlock iso={meeting.startsAt} timeZone={timeZone} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-medium">{meeting.title}</span>
          <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            <DateText value={meeting.startsAt} format="dateLong" timeZone={timeZone} className="sr-only" />
            <DateText value={meeting.startsAt} end={meeting.endsAt} format="timeRange" timeZone={timeZone} />
            {where ? <span>{where}</span> : null}
            {past ? (
              <>
                <span className="tabular">
                  {meeting.attendance ? `${meeting.attendance.present} of ${meeting.attendance.members} attended` : "Attendance not recorded"}
                </span>
                {meeting.openActionItems ? <span className="tabular">{plural(meeting.openActionItems, "open action")}</span> : null}
              </>
            ) : (
              <span className="tabular">{plural(meeting.agendaCount, "agenda item")}</span>
            )}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {past ? (
              <StatusBadge {...minutesBadge[meeting.minutesStatus]} size="sm" />
            ) : (
              <StatusBadge status={meeting.status === "cancelled" ? "cancelled" : "scheduled"} size="sm" />
            )}
          </span>
        </span>
      </Link>
      {menu ? <span className="flex items-center pr-2">{menu}</span> : null}
    </li>
  );
}

function CancelDialog({ campId, committeeId, meeting, onClose }: { campId: string; committeeId: string; meeting: Meeting; onClose: () => void }) {
  const router = useRouter();
  const { formId, form, alert, fail, c } = useDialogForm(cancelSchema, { reason: "" });
  const submit = form.handleSubmit(async (v) => {
    const res = await cancelMeetingAction(campId, committeeId, meeting.id, (v as { reason: string }).reason.trim());
    if (res.ok) {
      toast.add({ title: "Meeting cancelled", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.status === 409) {
      toast.add({ title: "This meeting changed", description: res.problem.detail, type: "error" });
      onClose();
      router.refresh();
      return;
    }
    fail(res.problem);
  });
  return (
    <DialogShell
      title={`Cancel ${meeting.title}?`}
      description="Members are notified with your reason. This can't be undone."
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Cancel meeting"
      destructive
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="reason" control={c} label="Reason" rows={3} />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

/** COM-08 Meeting center. */
export function MeetingCenter({ campId, committeeId, meetingsHref, timeZone, tab, page, pageSize, data, actionItems }: Props) {
  const online = useOnline();
  const [dialog, setDialog] = useState<{ kind: "schedule" } | { kind: "reschedule" | "cancel"; meeting: Meeting } | null>(null);
  const { viewer } = data;
  const paused = viewer.committeeStatus !== "active";
  const canSchedule = viewer.canManage;
  const pageCount = Math.max(1, Math.ceil(data.total / pageSize));

  const scheduleButton = canSchedule ? (
    <span className="inline-flex flex-col items-start gap-1">
      <Button className="h-11" disabled={paused || !online} onClick={() => setDialog({ kind: "schedule" })}>
        <CalendarPlusIcon aria-hidden />
        Schedule meeting
      </Button>
      {paused ? <span className="text-[13px] text-muted-foreground">This committee is paused. Reactivate it to schedule meetings.</span> : null}
    </span>
  ) : null;

  if (!online) {
    return (
      <>
        <OfflineBanner />
        <EmptyState
          icon={WifiOffIcon}
          title="Meetings need a connection"
          description="You're offline. Meetings you opened before are still available from your browser history."
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <OfflineBanner />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-xl">Meetings</h2>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CalendarClockIcon aria-hidden className="size-4" />
            {data.schedule?.summary ?? "No regular schedule set."}
          </p>
        </div>
        {scheduleButton}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-3 lg:col-span-2">
          <nav aria-label="Meeting range" className="inline-flex w-fit rounded-card bg-muted p-1">
            {(["upcoming", "past"] as const).map((t) => (
              <Link
                key={t}
                href={`${meetingsHref}?tab=${t}`}
                aria-current={tab === t ? "page" : undefined}
                className={cn("min-h-10 rounded-card px-4 py-2 text-sm font-medium", tab === t ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
              >
                {t === "upcoming" ? "Upcoming" : "Past"}
              </Link>
            ))}
          </nav>
          {data.items.length === 0 ? (
            tab === "upcoming" ? (
              <EmptyState icon={CalendarClockIcon} title="Upcoming meetings show here" description="None are scheduled." action={scheduleButton} />
            ) : (
              <EmptyState icon={CalendarClockIcon} title="Past meetings and their minutes show here" description="This committee hasn't met yet." />
            )
          ) : (
            <ul className="rounded-card border bg-card shadow-card">
              {data.items.map((m) => (
                <MeetingRow
                  key={m.id}
                  meeting={m}
                  href={`${meetingsHref}/${m.id}`}
                  timeZone={timeZone}
                  past={tab === "past"}
                  menu={
                    tab === "upcoming" && viewer.canManage && m.status === "scheduled" ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${m.title}`} />}>
                          <MoreVerticalIcon aria-hidden />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setDialog({ kind: "reschedule", meeting: m })}>Reschedule</DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onClick={() => setDialog({ kind: "cancel", meeting: m })}>
                            Cancel meeting
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : undefined
                  }
                />
              ))}
            </ul>
          )}
          {tab === "past" && pageCount > 1 ? (
            <nav aria-label="Past meetings pages" className="flex items-center justify-between gap-2">
              {page > 1 ? (
                <ButtonLink href={`${meetingsHref}?tab=past&page=${page - 1}`} variant="outline" className="h-11">
                  Previous
                </ButtonLink>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted-foreground tabular">
                Page {page} of {pageCount}
              </span>
              {page < pageCount ? (
                <ButtonLink href={`${meetingsHref}?tab=past&page=${page + 1}`} variant="outline" className="h-11">
                  Next
                </ButtonLink>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </div>

        <SectionCard title="Open action items">
          {actionItems.length === 0 ? (
            <EmptyState icon={ListChecksIcon} title="Open action items show here" description="Everything from past meetings is done." className="border-0" />
          ) : (
            <ul className="flex flex-col divide-y">
              {actionItems.map((a) => (
                <li key={a.id} className="flex flex-col gap-0.5 py-2">
                  <span className="font-medium">{a.title}</span>
                  <span className="text-sm text-muted-foreground">
                    {a.assignee.name}
                    {a.dueDate ? (
                      <>
                        {", due "}
                        <DateText value={a.dueDate} format="date" timeZone="UTC" />
                      </>
                    ) : null}
                  </span>
                  <Link href={`${meetingsHref}/${a.meeting.id}?tab=actions`} className="text-sm text-primary underline-offset-4 hover:underline">
                    {a.meeting.title}, <DateText value={a.meeting.startsAt} format="date" timeZone={timeZone} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {dialog?.kind === "schedule" ? (
        <MeetingDialog campId={campId} committeeId={committeeId} timeZone={timeZone} schedule={data.schedule} onClose={() => setDialog(null)} />
      ) : dialog?.kind === "reschedule" ? (
        <MeetingDialog campId={campId} committeeId={committeeId} timeZone={timeZone} schedule={data.schedule} meeting={dialog.meeting} onClose={() => setDialog(null)} />
      ) : dialog?.kind === "cancel" ? (
        <CancelDialog campId={campId} committeeId={committeeId} meeting={dialog.meeting} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}
