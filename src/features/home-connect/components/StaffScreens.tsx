"use client";

// Staff workspace (STF-01…06): check in and out, My Checklist with ticks, today's tasks (Start, Complete), shopping,
// leave requests, the work calendar and recognition. Check-ins and checklist ticks queue offline.

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeftIcon, CalendarOffIcon, ClipboardListIcon, LogInIcon, LogOutIcon, MessageSquareIcon, PlusIcon, ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { useOnline } from "@/hooks/use-online";
import type { Employer, GroceryItem, LeaveRequest, Occurrence, Recognition, ShoppingListDetail, StaffGroceries, StaffWorkspace } from "@/lib/api/domains/home-connect/types";
import { cn } from "@/lib/utils";
import { checkInAction, staffCancelLeaveAction, staffRequestLeaveAction, staffTickChecklistAction } from "../actions";
import { attendanceBadge, fmtDate, fmtMoney, fmtRange, groceryBadge, houseLabel, leaveBadge, leaveTypeLabel, listBadge, partOfDayLabel, problemText, unitLabel } from "../labels";
import { HcLiveRefresh, newKey, useHcAction, useHcOutbox, type HcPayload } from "./HcClient";
import { GroceryItemDialog, ListDetail } from "./GroceryParts";
import { RecognitionList } from "./HouseScreens";
import { OccurrenceList } from "./TaskBits";

export type StaffUiCtx = {
  campId: string;
  base: string;
  staffBase: string;
  currency: string;
  householdIds: string[];
  q: string;
  /** Standalone Staff workspace (M3): task detail and messages live under /homeconnect/work/[household]. */
  taskBase?: string;
  messagesHref?: string;
};
const timeOf = (iso?: string) => (iso ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "");

// ---- STF-01 My checklist -------------------------------------------------------------------------------------

export function StaffHome({ ctx, employer, ws, recognition }: { ctx: StaffUiCtx; employer: Employer; ws: StaffWorkspace; recognition: Recognition[] }) {
  const sendCheck = useCallback(
    (p: HcPayload, key: string) => checkInAction({ campId: ctx.campId, key, householdId: p.householdId as string, clientAt: p.clientAt as string, note: p.note as string | undefined, out: p.out as boolean }),
    [ctx.campId],
  );
  const checks = useHcOutbox(ctx.campId, "staff_check_in", sendCheck, "staff");
  const sendTick = useCallback(
    (p: HcPayload, key: string) => staffTickChecklistAction({ campId: ctx.campId, key, checklistId: p.checklistId as string, date: p.date as string, itemId: p.itemId as string, tick: { done: p.done as boolean, clientAt: p.clientAt as string } }),
    [ctx.campId],
  );
  const ticks = useHcOutbox(ctx.campId, "checklist_tick", sendTick, "staff");
  const online = checks.online;
  const pending = checks.count + ticks.count;

  return (
    <div className="grid gap-6">
      <HcLiveRefresh householdIds={ctx.householdIds} />
      {!online ? <OfflineBanner pendingCount={pending} message="You’re offline. Check-ins and checklist ticks are saved on this phone and sync when you’re back online." /> : null}
      {pending && online ? <p className="text-sm text-muted-foreground">Waiting to sync {pending} {pending === 1 ? "change" : "changes"}…</p> : null}
      {ws.onLeave ? (
        <Alert>
          <CalendarOffIcon aria-hidden />
          <AlertTitle>You’re on approved leave today</AlertTitle>
          <AlertDescription>Your tasks for today are skipped or covered. Enjoy your day off.</AlertDescription>
        </Alert>
      ) : null}

      <CheckInCard ctx={ctx} ws={ws} box={checks} />

      <SectionCard title="My checklist">
        {ws.checklists.length ? (
          <div className="grid gap-6">
            {ws.checklists.map((c) => (
              <ChecklistRunCard key={c.id} campId={ctx.campId} checklist={c} date={ws.date} box={ticks} disabled={ws.onLeave} />
            ))}
          </div>
        ) : (
          <EmptyState icon={ClipboardListIcon} title="No checklist today" description="When your employer gives you a routine for today, it shows here." className="border-0 p-4" />
        )}
      </SectionCard>

      <SectionCard
        title="Due today"
        action={
          <Link href={`${ctx.staffBase}/tasks${ctx.q}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
            All tasks
          </Link>
        }
      >
        {ws.dueToday.length ? (
          <OccurrenceList items={ws.dueToday} ctx={{ campId: ctx.campId, detailBase: ctx.taskBase ?? `${ctx.base}/home-connect/tasks`, viewer: "staff", online, today: ws.date }} showAssignee={false} />
        ) : (
          <p className="text-sm text-muted-foreground">No tasks due today.</p>
        )}
      </SectionCard>

      {ws.shopping.length ? (
        <SectionCard title="Shopping">
          <ItemGroup className="gap-2">
            {ws.shopping.map((l) => (
              <Item key={l.id} variant="outline" render={<Link href={`${ctx.staffBase}/groceries${ctx.q}${ctx.q ? "&" : "?"}list=${l.id}`} />}>
                <ShoppingCartIcon aria-hidden className="size-5 text-brand" />
                <ItemContent>
                  <ItemTitle>{l.title}</ItemTitle>
                  <ItemDescription>
                    {l.store ? `${l.store} · ` : ""}due {fmtDate(l.dueDate, "dayMonth")} · {l.bought} of {l.total} bought
                  </ItemDescription>
                </ItemContent>
                <StatusBadge status={listBadge[l.status].status} label={listBadge[l.status].label} size="sm" />
              </Item>
            ))}
          </ItemGroup>
        </SectionCard>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <SectionCard title="Messages">
          <p className="mb-3 text-sm text-muted-foreground">{ctx.messagesHref ? "Message the people in the household who can receive staff messages." : `Message the adults of ${houseLabel(employer.houseNumber)}.`}</p>
          <div className="flex flex-wrap gap-2">
            {employer.adults.map((a) => (
              <ButtonLink key={a.id} href={ctx.messagesHref ?? `${ctx.base}/messages/new?to=${a.id}`} variant="outline" className="min-h-11">
                <MessageSquareIcon aria-hidden /> {a.name}
              </ButtonLink>
            ))}
          </div>
        </SectionCard>
        <SectionCard
          title="Recent recognition"
          action={
            <Link href={`${ctx.staffBase}/recognition${ctx.q}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
              All
            </Link>
          }
        >
          {recognition.length ? <RecognitionList items={recognition} showStaff={false} /> : <p className="text-sm text-muted-foreground">No recognition yet.</p>}
        </SectionCard>
      </div>
    </div>
  );
}

function CheckInCard({ ctx, ws, box }: { ctx: StaffUiCtx; ws: StaffWorkspace; box: ReturnType<typeof useHcOutbox> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needNote, setNeedNote] = useState<{ out: boolean; message: string } | null>(null);
  const hh = ws.household.id;
  const qIn = box.queued[`${hh}~${ws.date}~in`];
  const qOut = box.queued[`${hh}~${ws.date}~out`];
  const a = ws.attendance;
  const isIn = a.status === "checked_in" || (!!qIn && !qOut);
  const isOut = a.status === "checked_out" || !!qOut;
  const badge = attendanceBadge[qOut ? "checked_out" : qIn ? "checked_in" : a.status];

  const go = async (out: boolean, note?: string) => {
    setError(null);
    const clientAt = new Date().toISOString();
    const ref = `${hh}~${ws.date}~${out ? "out" : "in"}`;
    if (!box.online) {
      await box.queue({ ref, householdId: hh, out, clientAt, note });
      return;
    }
    setBusy(true);
    const r = await checkInAction({ campId: ctx.campId, key: newKey(), householdId: hh, clientAt, note, out }).catch(() => null);
    setBusy(false);
    if (!r) return setError("You’re offline or the server didn’t answer. Try again.");
    if (r.ok) return void router.refresh();
    if (r.problem.code === "note_required") return setNeedNote({ out, message: problemText(r.problem) });
    setError(problemText(r.problem));
  };

  return (
    <SectionCard title="Today" action={<StatusBadge status={badge.status} label={badge.label} size="sm" />}>
      <p className="text-sm">
        {fmtDate(ws.date, "long")} · {houseLabel(ws.household.houseNumber)}
      </p>
      <p className="text-sm text-muted-foreground">{ws.schedule ? `Working ${ws.schedule.start}–${ws.schedule.end}` : "You’re not scheduled today."}</p>
      {a.checkInAt ? <p className="text-sm">Checked in at {timeOf(a.checkInAt)}</p> : null}
      {a.checkOutAt ? <p className="text-sm">Checked out at {timeOf(a.checkOutAt)}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!isIn && !isOut ? (
          <Button className="min-h-11" disabled={busy || ws.onLeave} onClick={() => void go(false)}>
            <LogInIcon aria-hidden /> Check in
          </Button>
        ) : null}
        {isIn && !isOut ? (
          <Button className="min-h-11" disabled={busy} onClick={() => void go(true)}>
            <LogOutIcon aria-hidden /> Check out
          </Button>
        ) : null}
        {qIn ? <PendingSyncBadge state={qIn.state} onRetry={() => void box.retry(`${hh}~${ws.date}~in`)} /> : null}
        {qOut ? <PendingSyncBadge state={qOut.state} onRetry={() => void box.retry(`${hh}~${ws.date}~out`)} /> : null}
      </div>
      {qIn?.state === "failed" && qIn.error ? <p className="mt-2 text-sm text-destructive">Check-in didn’t sync: {qIn.error}</p> : null}
      {qOut?.state === "failed" && qOut.error ? <p className="mt-2 text-sm text-destructive">Check-out didn’t sync: {qOut.error}</p> : null}
      {qIn || qOut ? <p className="mt-2 text-sm text-muted-foreground">Waiting to sync. The time you tapped is kept.</p> : null}
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      {needNote ? <NoteDialog title={needNote.out ? "Check out" : "Check in"} message={needNote.message} onClose={() => setNeedNote(null)} onSubmit={(n) => void go(needNote.out, n).then(() => setNeedNote(null))} /> : null}
    </SectionCard>
  );
}

const noteSchema = z.object({ note: z.string().trim().min(3, "Add a short note.").max(300) });

function NoteDialog({ title, message, onClose, onSubmit }: { title: string; message: string; onClose: () => void; onSubmit: (note: string) => void }) {
  const form = useForm<z.infer<typeof noteSchema>>({ resolver: zodResolver(noteSchema), defaultValues: { note: "" } });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={message}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="stf-note" pending={false} className="min-h-11">
            {title}
          </SubmitButton>
        </>
      }
    >
      <form id="stf-note" noValidate onSubmit={form.handleSubmit((v) => onSubmit(v.note))} className="py-2">
        <TextareaField control={form.control} name="note" label="Note" rows={2} placeholder="For example, Called in to cover for Rosa" />
      </form>
    </ResponsiveDialog>
  );
}

function ChecklistRunCard({ campId, checklist, date, box, disabled }: { campId: string; checklist: StaffWorkspace["checklists"][number]; date: string; box: ReturnType<typeof useHcOutbox>; disabled: boolean }) {
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);
  const run = checklist.run;
  const items = run.items.map((i) => ({ ...i, done: local[i.itemId] ?? i.done }));
  const done = items.filter((i) => i.done).length;
  const tick = async (itemId: string, value: boolean) => {
    setErr(null);
    setLocal((l) => ({ ...l, [itemId]: value }));
    const payload = { ref: `${checklist.id}~${date}~${itemId}`, checklistId: checklist.id, date, itemId, done: value, clientAt: new Date().toISOString() };
    if (!box.online) return void box.queue(payload);
    const r = await staffTickChecklistAction({ campId, key: newKey(), checklistId: checklist.id, date, itemId, tick: { done: value, clientAt: payload.clientAt } }).catch(() => null);
    if (!r || !r.ok) {
      setLocal((l) => ({ ...l, [itemId]: !value }));
      setErr(r && !r.ok ? problemText(r.problem) : "You’re offline or the server didn’t answer. Try again.");
    }
  };
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-semibold">{checklist.title}</h3>
        <span className="text-sm tabular text-muted-foreground">
          {done} of {items.length}
        </span>
      </div>
      <Progress value={items.length ? (done / items.length) * 100 : 0} aria-label={`${checklist.title} progress`} className="mb-2" />
      {run.status === "skipped" ? (
        <p className="text-sm text-muted-foreground">{run.note ?? "Skipped today."}</p>
      ) : (
        <ul className="grid gap-1">
          {items.map((i) => {
            const q = box.queued[`${checklist.id}~${date}~${i.itemId}`];
            return (
              <li key={i.itemId} className="flex flex-wrap items-center gap-3 border-b py-1 last:border-0">
                <label className="flex min-h-11 flex-1 items-center gap-3">
                  <Checkbox checked={i.done} disabled={disabled} onCheckedChange={(on) => void tick(i.itemId, !!on)} className="size-5" />
                  <span className={cn(i.done && "text-muted-foreground line-through")}>
                    {i.label}
                    {i.required ? <span className="text-muted-foreground"> (required)</span> : null}
                  </span>
                </label>
                {q ? <PendingSyncBadge state={q.state} onRetry={() => void box.retry(`${checklist.id}~${date}~${i.itemId}`)} /> : null}
                {q?.state === "failed" && q.error ? <p className="w-full text-sm text-destructive">{q.error}</p> : null}
              </li>
            );
          })}
        </ul>
      )}
      {err ? <p className="mt-2 text-sm text-destructive">{err}</p> : null}
    </div>
  );
}

// ---- STF-05 Tasks --------------------------------------------------------------------------------------------

export function StaffTasks({ ctx, items, view, today }: { ctx: StaffUiCtx; items: Occurrence[]; view: "today" | "upcoming" | "done"; today: string }) {
  const online = useOnline();
  const copy = {
    today: { title: "Nothing due today", description: "Tasks your employer gives you show here." },
    upcoming: { title: "Nothing coming up", description: "Your next 14 days of tasks show here." },
    done: { title: "Nothing done yet", description: "Tasks you finish show here for 30 days." },
  }[view];
  return (
    <div className="grid gap-4">
      <HcLiveRefresh householdIds={ctx.householdIds} />
      {!online ? <OfflineBanner message="You’re offline. Start and Complete need a connection. Checklist steps inside a task are saved on this phone." /> : null}
      {items.length ? (
        <OccurrenceList items={items} ctx={{ campId: ctx.campId, detailBase: ctx.taskBase ?? `${ctx.base}/home-connect/tasks`, viewer: "staff", online, today }} showAssignee={false} showDate={view !== "today"} />
      ) : (
        <EmptyState icon={ClipboardListIcon} title={copy.title} description={copy.description} />
      )}
    </div>
  );
}

// ---- STF-03 Groceries ----------------------------------------------------------------------------------------

export function StaffGroceriesScreen({ ctx, householdId, data, list }: { ctx: StaffUiCtx; householdId: string; data: StaffGroceries; list: ShoppingListDetail | null }) {
  const [requesting, setRequesting] = useState(false);
  const listHref = (id: string) => `${ctx.staffBase}/groceries${ctx.q}${ctx.q ? "&" : "?"}list=${id}`;
  if (list)
    return (
      <div className="grid gap-3">
        <HcLiveRefresh householdIds={ctx.householdIds} />
        <ButtonLink href={`${ctx.staffBase}/groceries${ctx.q}`} variant="ghost" className="min-h-11 w-fit">
          <ArrowLeftIcon aria-hidden className="size-4" />
          Groceries
        </ButtonLink>
        <StaffListWrapper ctx={ctx} list={list} />
      </div>
    );
  return (
    <div className="grid gap-6">
      <HcLiveRefresh householdIds={ctx.householdIds} />
      <div className="flex flex-wrap gap-2">
        {data.canRequest ? (
          <Button className="min-h-11" onClick={() => setRequesting(true)}>
            <PlusIcon aria-hidden /> Request an item
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">Your employer hasn’t allowed you to request groceries. Ask them to change your role.</p>
        )}
      </div>
      <SectionCard title="Shopping lists">
        {!data.canShop ? (
          <p className="text-sm text-muted-foreground">You’re not set up to shop for this household.</p>
        ) : data.lists.length ? (
          <ItemGroup className="gap-2">
            {data.lists.map((l) => (
              <Item key={l.id} variant="outline" render={<Link href={listHref(l.id)} />}>
                <ItemContent>
                  <ItemTitle>{l.title}</ItemTitle>
                  <ItemDescription>
                    {l.store ? `${l.store} · ` : ""}due {fmtDate(l.dueDate, "dayMonth")} · {l.bought} of {l.total} bought
                    {l.budget ? ` · budget ${fmtMoney(l.budget)}` : ""}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <StatusBadge status={listBadge[l.status].status} label={listBadge[l.status].label} size="sm" />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <p className="text-sm text-muted-foreground">No shopping lists for you right now. Receipts you attached stay with each list.</p>
        )}
      </SectionCard>
      <SectionCard title="My requests">
        {data.requests.length ? <RequestList items={data.requests} /> : <p className="text-sm text-muted-foreground">You haven’t requested anything yet.</p>}
      </SectionCard>
      {requesting ? <GroceryItemDialog campId={ctx.campId} currency={ctx.currency} stores={[]} budgetLabels={[]} householdId={householdId} onClose={() => setRequesting(false)} /> : null}
    </div>
  );
}

function StaffListWrapper({ ctx, list }: { ctx: StaffUiCtx; list: ShoppingListDetail }) {
  const online = useOnline();
  return (
    <>
      {!online ? <OfflineBanner message="You’re offline. Ticks are saved on this phone and sync when you’re back online. Finishing and receipts need a connection." /> : null}
      <ListDetail ctx={{ campId: ctx.campId, currency: ctx.currency, staff: true, manager: false, online }} detail={list} />
    </>
  );
}

function RequestList({ items }: { items: GroceryItem[] }) {
  return (
    <ul className="grid gap-2 text-sm">
      {items.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 last:border-0">
          <span>
            {i.name} · {i.quantity} {unitLabel[i.unit]}
            {i.rejectReason ? <span className="block text-muted-foreground">{i.rejectReason}</span> : null}
          </span>
          <StatusBadge status={groceryBadge[i.status].status} label={groceryBadge[i.status].label} size="sm" />
        </li>
      ))}
    </ul>
  );
}

// ---- STF-04 Leave --------------------------------------------------------------------------------------------

const leaveSchema = z
  .object({
    type: z.enum(["annual", "sick", "unpaid", "other"]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the first day."),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the last day."),
    partOfDay: z.enum(["full", "morning", "afternoon"]),
    reason: z.string().max(300),
  })
  .superRefine((v, c) => {
    if (v.endDate < v.startDate) c.addIssue({ code: "custom", path: ["endDate"], message: "The last day must be on or after the first day." });
    if (v.partOfDay !== "full" && v.endDate !== v.startDate) c.addIssue({ code: "custom", path: ["partOfDay"], message: "Part days are for one day only." });
  });

export function StaffLeaveScreen({ ctx, householdId, houseNumber, items, today }: { ctx: StaffUiCtx; householdId: string; houseNumber: string; items: LeaveRequest[]; today: string }) {
  const { exec, busy } = useHcAction();
  const [open, setOpen] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const upcoming = items.filter((l) => l.endDate >= today && (l.status === "pending" || l.status === "approved"));
  const past = items.filter((l) => !upcoming.includes(l));
  const row = (l: LeaveRequest) => (
    <Item key={l.id} variant="outline" className="flex-wrap sm:flex-nowrap">
      <ItemContent>
        <ItemTitle>
          {leaveTypeLabel[l.type]} <StatusBadge status={leaveBadge[l.status].status} label={leaveBadge[l.status].label} size="sm" />
        </ItemTitle>
        <ItemDescription>
          {fmtRange(l.startDate, l.endDate)}
          {l.partOfDay !== "full" ? ` · ${partOfDayLabel[l.partOfDay].toLowerCase()}` : ""}
        </ItemDescription>
        {l.decisionReason ? <ItemDescription>“{l.decisionReason}”</ItemDescription> : null}
      </ItemContent>
      {(l.status === "pending" || (l.status === "approved" && l.startDate > today)) ? (
        <ItemActions className="w-full justify-end sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            className="min-h-11"
            disabled={busy !== null}
            onClick={() => {
              setCancelling(l.id);
              void exec("cancel", () => staffCancelLeaveAction({ campId: ctx.campId, key: newKey(), leaveId: l.id }), { success: "Leave request cancelled" }).finally(() => setCancelling(null));
            }}
          >
            {cancelling === l.id ? "Cancelling…" : "Cancel request"}
          </Button>
        </ItemActions>
      ) : null}
    </Item>
  );
  return (
    <div className="grid gap-6">
      <HcLiveRefresh householdIds={ctx.householdIds} />
      <div>
        <Button className="min-h-11" onClick={() => setOpen(true)}>
          <PlusIcon aria-hidden /> Request leave
        </Button>
      </div>
      <SectionCard title="Upcoming and waiting">
        {upcoming.length ? <ItemGroup className="gap-2">{upcoming.map(row)}</ItemGroup> : <p className="text-sm text-muted-foreground">No upcoming leave.</p>}
      </SectionCard>
      {past.length ? (
        <SectionCard title="Past and declined">
          <ItemGroup className="gap-2">{past.map(row)}</ItemGroup>
        </SectionCard>
      ) : null}
      {open ? <LeaveDialog ctx={ctx} householdId={householdId} houseNumber={houseNumber} today={today} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function LeaveDialog({ ctx, householdId, houseNumber, today, onClose }: { ctx: StaffUiCtx; householdId: string; houseNumber: string; today: string; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof leaveSchema>>({ resolver: zodResolver(leaveSchema), defaultValues: { type: "annual", startDate: today, endDate: today, partOfDay: "full", reason: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("leave", () => staffRequestLeaveAction({ campId: ctx.campId, key, leave: { householdId, ...v, reason: v.reason || undefined } }), {
      success: "Leave requested. The household will decide.",
      onProblem: (p) => {
        const e = p.errors?.find((x) => x.field.endsWith("startDate") || x.field.endsWith("endDate"));
        if (e) form.setError(e.field.endsWith("startDate") ? "startDate" : "endDate", { message: e.message });
        return !!e;
      },
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Request leave"
      description={`Sent to the adults of ${houseLabel(houseNumber)}.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="stf-leave" pending={busy === "leave"} className="min-h-11">
            Send request
          </SubmitButton>
        </>
      }
    >
      <form id="stf-leave" noValidate onSubmit={save} className="grid gap-4 py-2">
        <SelectField control={form.control} name="type" label="Type" options={(["annual", "sick", "unpaid", "other"] as const).map((t) => ({ value: t, label: leaveTypeLabel[t] }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField control={form.control} name="startDate" label="First day" />
          <DateField control={form.control} name="endDate" label="Last day" />
        </div>
        <SelectField control={form.control} name="partOfDay" label="Part of day" options={(["full", "morning", "afternoon"] as const).map((p) => ({ value: p, label: partOfDayLabel[p] }))} />
        <TextareaField control={form.control} name="reason" label="Reason (optional)" rows={2} placeholder="Only the household sees this" />
      </form>
    </ResponsiveDialog>
  );
}
