"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { HandHeartIcon, MoreVerticalIcon, PlusIcon, UsersIcon, WifiOffIcon } from "lucide-react";
import { TextareaField, TextField } from "@/components/forms/fields";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { PersonField } from "@/components/forms/fields-choice";
import { DataTable } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Avatar, AvatarFallback, AvatarGroup } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { EventVolunteerRoles, Opportunity, OpportunityPage, PersonRef, VolunteerPage } from "@/lib/api/domains/meetings/types";
import type { Problem } from "@/lib/api/problem";
import { useOnline } from "@/hooks/use-online";
import {
  cancelOpportunityAction,
  createOpportunityAction,
  memberCandidatesAction,
  recordHoursAction,
  signUpAction,
  updateOpportunityAction,
  withdrawAction,
} from "../actions";
import { assignSchema, cancelSchema, opportunitySchema, toQuarters } from "../schemas";
import { DialogShell, Unmapped, hoursText, newKey, useCampClock, useDialogForm } from "./common";

type Ctx = { campId: string; committeeId: string; timeZone: string; base: string };
type Props = {
  ctx: Ctx;
  view: "opportunities" | "volunteers";
  range: "upcoming" | "past";
  opportunities: OpportunityPage;
  volunteers: VolunteerPage;
  events: EventVolunteerRoles[];
  fiscalYear: string;
};


/** Copy for sign-up conflicts, then the list refreshes from the server. */
function signUpProblem(p: Problem) {
  const title =
    p.code === "capacity_reached"
      ? "This opportunity filled up a moment ago. Choose another one."
      : p.code === "time_conflict"
        ? (p.detail ?? "You're already volunteering at that time.")
        : (p.detail ?? "We couldn't sign you up. Try again.");
  toast.add({ title, type: "error" });
}

type DialogState =
  | { kind: "new" }
  | { kind: "edit"; o: Opportunity }
  | { kind: "cancel"; o: Opportunity }
  | { kind: "assign"; o: Opportunity }
  | { kind: "hours"; o: Opportunity }
  | null;

/** COM-10 Volunteers. */
export function Volunteers({ ctx, view, range, opportunities, volunteers, events, fiscalYear }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const online = useOnline();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const viewer = opportunities.viewer;
  const go = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(search?.toString());
    for (const [k, v] of Object.entries(patch))
      if (v) p.set(k, v);
      else p.delete(k);
    router.push(`${pathname}?${p.toString()}`);
  };

  if (!online)
    return (
      <>
        <OfflineBanner />
        <EmptyState
          icon={WifiOffIcon}
          title="Volunteers need a connection"
          description="You're offline. Connect to see opportunities and sign up."
        />
      </>
    );

  const signUp = async (o: Opportunity) => {
    setBusy(o.id);
    const res = await signUpAction(ctx.campId, ctx.committeeId, o.id, undefined, newKey());
    setBusy(null);
    if (res.ok) toast.add({ title: "You're signed up", type: "success" });
    else signUpProblem(res.problem);
    router.refresh();
  };
  const withdraw = async (o: Opportunity) => {
    const res = await withdrawAction(ctx.campId, ctx.committeeId, o.id);
    if (res.ok) toast.add({ title: "You withdrew", type: "success" });
    else toast.add({ title: res.problem.detail ?? "We couldn't withdraw you.", type: "error" });
    router.refresh();
  };

  const newButton = viewer.canManage ? (
    <span className="inline-flex flex-col items-start gap-1">
      <Button className="h-11" disabled={viewer.committeeStatus !== "active"} onClick={() => setDialog({ kind: "new" })}>
        <PlusIcon aria-hidden />
        New opportunity
      </Button>
      {viewer.committeeStatus !== "active" ? (
        <span className="text-[13px] text-muted-foreground">This committee is paused. Reactivate it to post opportunities.</span>
      ) : null}
    </span>
  ) : null;

  return (
    <div className="flex flex-col gap-4">
      <OfflineBanner />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h2 className="font-heading text-xl">Volunteers</h2>
        {newButton}
      </div>
      <Tabs value={view} onValueChange={(v) => go({ view: v === "volunteers" ? "volunteers" : undefined })}>
        <TabsList>
          <TabsTrigger value="opportunities">Opportunities</TabsTrigger>
          <TabsTrigger value="volunteers">Volunteers</TabsTrigger>
        </TabsList>
        <TabsContent value="opportunities" className="flex flex-col gap-4 pt-4">
          <ToggleGroup
            variant="outline"
            aria-label="Opportunity range"
            value={[range]}
            onValueChange={(next: string[]) => next[0] && go({ range: next[0] === "past" ? "past" : undefined })}
            className="w-fit"
          >
            <ToggleGroupItem value="upcoming" className="min-h-11">
              Upcoming
            </ToggleGroupItem>
            <ToggleGroupItem value="past" className="min-h-11">
              Past
            </ToggleGroupItem>
          </ToggleGroup>
          <section className="flex flex-col gap-2">
            <h3 className="text-base">Committee opportunities</h3>
            {opportunities.items.length === 0 ? (
              <EmptyState
                icon={HandHeartIcon}
                title="Volunteer opportunities show here"
                description="None are open right now."
                action={range === "upcoming" ? newButton : undefined}
              />
            ) : (
              <ul className="flex flex-col divide-y rounded-card border bg-card shadow-card">
                {opportunities.items.map((o) => (
                  <OpportunityRow
                    key={o.id}
                    o={o}
                    canManage={viewer.canManage}
                    isMember={viewer.isMember}
                    busy={busy === o.id}
                    onSignUp={() => void signUp(o)}
                    onWithdraw={() => withdraw(o)}
                    onDialog={(kind) => setDialog({ kind, o })}
                  />
                ))}
              </ul>
            )}
          </section>
          {range === "upcoming" ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-base">Event volunteer roles</h3>
              {events.length === 0 || events.every((e) => e.roles.length === 0) ? (
                <EmptyState
                  icon={HandHeartIcon}
                  title="Volunteer roles for this committee's events show here"
                  description="No upcoming event needs volunteers."
                />
              ) : (
                <ul className="flex flex-col gap-3">
                  {events.map((e) => (
                    <li key={e.event.id} className="rounded-card border bg-card p-3 shadow-card">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <span>
                          <Link
                            href={`${ctx.base}/events/${e.event.id}`}
                            className="font-medium text-primary underline-offset-4 hover:underline"
                          >
                            {e.event.title}
                          </Link>
                          <span className="block text-sm text-muted-foreground">
                            <DateText value={e.event.startsAt} format="datetime" timeZone={ctx.timeZone} />
                          </span>
                        </span>
                        <ButtonLink href={`${ctx.base}/events/${e.event.id}`} variant="outline" className="h-11 w-full sm:w-auto">
                          Open event
                        </ButtonLink>
                      </div>
                      {e.roles.length === 0 ? (
                        <p className="pt-2 text-sm text-muted-foreground">This event doesn&apos;t need volunteers.</p>
                      ) : (
                        <ul className="mt-2 flex flex-col divide-y">
                          {e.roles.map((r) => (
                            <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                              <span>{r.name}</span>
                              <span className="flex items-center gap-2 tabular">
                                {r.filled} of {r.places} filled
                                {r.filled >= r.places ? <StatusBadge status="closed" label="Full" size="sm" /> : null}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </TabsContent>
        <TabsContent value="volunteers" className="flex flex-col gap-3 pt-4">
          <VolunteersTable
            volunteers={volunteers}
            fiscalYear={fiscalYear}
            onYear={(y) => go({ fy: y, view: "volunteers" })}
            onSearch={(q) => go({ q: q || undefined, view: "volunteers" })}
            initialQ={search?.get("q") ?? ""}
          />
        </TabsContent>
      </Tabs>
      {dialog?.kind === "new" || dialog?.kind === "edit" ? (
        <OpportunityDialog ctx={ctx} opportunity={dialog.kind === "edit" ? dialog.o : undefined} onClose={() => setDialog(null)} />
      ) : dialog?.kind === "cancel" ? (
        <CancelOpportunityDialog ctx={ctx} o={dialog.o} onClose={() => setDialog(null)} />
      ) : dialog?.kind === "assign" ? (
        <AssignDialog ctx={ctx} o={dialog.o} onClose={() => setDialog(null)} />
      ) : dialog?.kind === "hours" ? (
        <RecordHoursDialog ctx={ctx} o={dialog.o} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}

function OpportunityRow({
  o,
  canManage,
  isMember,
  busy,
  onSignUp,
  onWithdraw,
  onDialog,
}: {
  o: Opportunity;
  canManage: boolean;
  isMember: boolean;
  busy: boolean;
  onSignUp: () => void;
  onWithdraw: () => Promise<void>;
  onDialog: (kind: "edit" | "cancel" | "assign" | "hours") => void;
}) {
  let action: React.ReactNode = null;
  if (o.status === "past") {
    action = canManage ? (
      <Button variant={o.hoursRecorded ? "outline" : "default"} className="h-11 w-full sm:w-auto" onClick={() => onDialog("hours")}>
        {o.hoursRecorded ? "Edit hours" : "Record hours"}
      </Button>
    ) : o.hoursRecorded ? (
      <span className="text-sm text-muted-foreground">Hours recorded</span>
    ) : null;
  } else if (o.status === "cancelled") {
    action = <span className="text-sm text-muted-foreground">{o.cancelReason}</span>;
  } else if (o.mySignUp) {
    // Offered until the opportunity is past; the server answers 409 already_started once it has begun.
    action = (
      <ConfirmDialog
        trigger={
          <Button variant="outline" className="h-11 w-full sm:w-auto">
            Withdraw
          </Button>
        }
        title={`Withdraw from '${o.title}'?`}
        description="The organisers will be told."
        confirmLabel="Withdraw"
        tone="destructive"
        onConfirm={onWithdraw}
      />
    );
  } else if (isMember && o.status === "open") {
    action = (
      <Button className="h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy} onClick={onSignUp}>
        Sign up
      </Button>
    );
  }
  return (
    <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{o.title}</span>
          {o.status === "full" ? <StatusBadge status="closed" label="Full" size="sm" /> : null}
          {o.status === "cancelled" ? <StatusBadge status="cancelled" size="sm" /> : null}
          {o.mySignUp ? <StatusBadge status="registered" label="You're signed up" size="sm" /> : null}
        </span>
        <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          <DateText value={o.date} format="date" timeZone="UTC" />
          <span className="tabular">
            {o.startTime} to {o.endTime}
          </span>
          <span>{o.place}</span>
          <span className="tabular">
            {o.filled} of {o.needed} filled
          </span>
        </span>
        {o.signUps.length ? (
          <AvatarGroup aria-label={`Signed up: ${o.signUps.map((p) => p.name).join(", ")}`}>
            {o.signUps.slice(0, 6).map((p) => (
              <Avatar key={p.id} className="size-7" title={p.name}>
                <AvatarFallback className="bg-muted">
                  <PersonPlaceholder />
                </AvatarFallback>
              </Avatar>
            ))}
          </AvatarGroup>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {action}
        {canManage && o.status !== "cancelled" && o.status !== "past" ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Actions for ${o.title}`} />}
            >
              <MoreVerticalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {o.status === "open" ? <DropdownMenuItem onClick={() => onDialog("assign")}>Assign volunteer</DropdownMenuItem> : null}
              <DropdownMenuItem onClick={() => onDialog("edit")}>Edit</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => onDialog("cancel")}>
                Cancel opportunity
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </li>
  );
}

function VolunteersTable({
  volunteers,
  fiscalYear,
  onYear,
  onSearch,
  initialQ,
}: {
  volunteers: VolunteerPage;
  fiscalYear: string;
  onYear: (y: string) => void;
  onSearch: (q: string) => void;
  initialQ: string;
}) {
  const [q, setQ] = useState(initialQ);
  useEffect(() => {
    if (q === initialQ) return;
    const t = setTimeout(() => onSearch(q.trim()), 400);
    return () => clearTimeout(t);
  }, [q, initialQ, onSearch]);
  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select
          items={volunteers.fiscalYears.map((y) => ({ value: y, label: `Fiscal year ${y}` }))}
          value={fiscalYear}
          onValueChange={(v) => v && onYear(String(v))}
        >
          <SelectTrigger aria-label="Fiscal year" className="h-11 w-full sm:w-48">
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent>
            {volunteers.fiscalYears.map((y) => (
              <SelectItem key={y} value={y}>
                Fiscal year {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="search"
          aria-label="Search volunteers"
          placeholder="Search by name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-11 sm:w-64"
        />
      </div>
      <DataTable
        caption="Volunteers this fiscal year"
        rows={volunteers.items}
        getRowId={(r) => r.person.id}
        page={1}
        pageSize={Math.max(volunteers.items.length, 1)}
        total={volunteers.items.length}
        columns={[
          { id: "name", header: "Name", cell: (r) => r.person.name },
          { id: "opps", header: "Opportunities", cell: (r) => <span className="tabular">{r.opportunities}</span>, align: "end" },
          {
            id: "hours",
            header: "Verified hours",
            cell: (r) => <span className="tabular">{hoursText(r.verifiedHoursQuarter)}</span>,
            align: "end",
          },
          { id: "last", header: "Last volunteered", cell: (r) => <DateText value={r.lastVolunteeredOn} format="date" timeZone="UTC" /> },
        ]}
        mobileRow={(r) => (
          <span className="flex w-full items-center justify-between gap-2">
            <span>{r.person.name}</span>
            <span className="tabular text-sm">{hoursText(r.verifiedHoursQuarter)} hours</span>
          </span>
        )}
        empty={
          <EmptyState
            icon={UsersIcon}
            title="People who volunteer for this committee show here"
            description="No hours have been recorded this fiscal year."
          />
        }
      />
    </>
  );
}

function OpportunityDialog({ ctx, opportunity, onClose }: { ctx: Ctx; opportunity?: Opportunity; onClose: () => void }) {
  const router = useRouter();
  const { today } = useCampClock(ctx.timeZone);
  const o = opportunity;
  const { formId, form, alert, fail, c } = useDialogForm(opportunitySchema(today, o?.filled ?? 0), {
    title: o?.title ?? "",
    description: o?.description ?? "",
    date: o?.date ?? "",
    startTime: o?.startTime ?? "",
    endTime: o?.endTime ?? "",
    place: o?.place ?? "",
    needed: o ? String(o.needed) : "",
  });
  const submit = form.handleSubmit(async (raw) => {
    const v = raw as {
      title: string;
      description: string;
      date: string;
      startTime: string;
      endTime: string;
      place: string;
      needed: string;
    };
    const input = {
      title: v.title.trim(),
      description: v.description.trim() || undefined,
      date: v.date,
      startTime: v.startTime,
      endTime: v.endTime,
      place: v.place.trim(),
      needed: Number(v.needed),
    };
    const res = o
      ? await updateOpportunityAction(ctx.campId, ctx.committeeId, o.id, input, o.version)
      : await createOpportunityAction(ctx.campId, ctx.committeeId, input);
    if (res.ok) {
      toast.add({ title: o ? "Opportunity updated" : "Opportunity posted", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.code === "needed_below_signups") {
      form.setError("needed", { type: "server", message: res.problem.detail });
      return;
    }
    if (res.problem.status === 412) {
      toast.add({ title: "This opportunity changed", description: res.problem.detail, type: "error" });
      onClose();
      router.refresh();
      return;
    }
    fail(res.problem);
  });
  return (
    <DialogShell
      title={o ? `Edit ${o.title}` : "New opportunity"}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel={o ? "Save changes" : "Post opportunity"}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="title" control={c} label="Title" />
        <TextareaField name="description" control={c} label="Description (optional)" />
        <DateField name="date" control={c} label="Date" />
        <div className="grid grid-cols-2 gap-3">
          <TimeField name="startTime" control={c} label="Start time" />
          <TimeField name="endTime" control={c} label="End time" />
        </div>
        <TextField name="place" control={c} label="Place" />
        <TextField name="needed" control={c} label="Volunteers needed" inputMode="numeric" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

function CancelOpportunityDialog({ ctx, o, onClose }: { ctx: Ctx; o: Opportunity; onClose: () => void }) {
  const router = useRouter();
  const { formId, form, alert, fail, c } = useDialogForm(cancelSchema, { reason: "" });
  const submit = form.handleSubmit(async (v) => {
    const res = await cancelOpportunityAction(ctx.campId, ctx.committeeId, o.id, (v as { reason: string }).reason.trim());
    if (res.ok) {
      toast.add({ title: "Opportunity cancelled", type: "success" });
      onClose();
      router.refresh();
    } else fail(res.problem);
  });
  return (
    <DialogShell
      title={`Cancel '${o.title}'?`}
      description="Signed-up people are told, with your reason."
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Cancel opportunity"
      destructive
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="reason" control={c} label="Reason" rows={3} />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

function AssignDialog({ ctx, o, onClose }: { ctx: Ctx; o: Opportunity; onClose: () => void }) {
  const router = useRouter();
  const [people, setPeople] = useState<PersonRef[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void memberCandidatesAction(ctx.campId, "").then((res) => {
      if (!live) return;
      if (res.ok) setPeople(res.data.filter((p) => !o.signUps.some((s) => s.id === p.id)));
      else setLoadError(res.problem.detail ?? "We couldn't load people. Try again.");
    });
    return () => {
      live = false;
    };
  }, [ctx.campId, o.signUps]);
  const { formId, form, alert, fail, c } = useDialogForm(assignSchema, { personId: "" });
  const submit = form.handleSubmit(async (v) => {
    const res = await signUpAction(ctx.campId, ctx.committeeId, o.id, (v as { personId: string }).personId, newKey());
    if (res.ok) {
      toast.add({ title: "Volunteer assigned", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.status === 409) {
      if (res.problem.code === "capacity_reached") {
        signUpProblem(res.problem);
        onClose();
        router.refresh();
        return;
      }
      form.setError("personId", { type: "server", message: res.problem.detail });
      return;
    }
    fail(res.problem);
  });
  return (
    <DialogShell
      title={`Assign a volunteer to '${o.title}'`}
      description="Verified adults in the camp."
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel="Assign volunteer"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {people ? (
          <PersonField name="personId" control={c} label="Person" people={people.map((p) => ({ id: p.id, name: p.name }))} />
        ) : loadError ? (
          <Unmapped text={loadError} />
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            Loading people
          </p>
        )}
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

function RecordHoursDialog({ ctx, o, onClose }: { ctx: Ctx; o: Opportunity; onClose: () => void }) {
  const router = useRouter();
  const [rows, setRows] = useState(() =>
    o.signUps.map((p) => {
      const a = o.attendance?.find((x) => x.personId === p.id);
      return { person: p, attended: a ? a.attended : true, hours: a && a.attended ? hoursText(a.hoursQuarter) : "" };
    }),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const formId = `hours-${o.id}`;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const entries = rows.map((r) => {
      const q = r.attended ? toQuarters(r.hours) : 0;
      if (r.attended && q === null) errs[r.person.id] = "Enter hours in quarter-hour steps, from 0.25 to 24.";
      return { personId: r.person.id, attended: r.attended, hoursQuarter: q ?? 0 };
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setPending(true);
    const res = await recordHoursAction(ctx.campId, ctx.committeeId, o.id, entries, o.version);
    setPending(false);
    if (res.ok) {
      toast.add({ title: "Hours recorded", type: "success" });
      onClose();
      router.refresh();
    } else if (res.problem.status === 412 || res.problem.status === 409) {
      toast.add({ title: "This opportunity changed", description: res.problem.detail, type: "error" });
      onClose();
      router.refresh();
    } else setAlert(res.problem.errors?.[0]?.message ?? res.problem.detail ?? "Hours weren't saved. Try again.");
  };
  return (
    <DialogShell
      title={`Record hours for '${o.title}'`}
      description="Recorded hours are verified and appear in the audit."
      onClose={onClose}
      formId={formId}
      pending={pending}
      submitLabel="Record hours"
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-3">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">No one signed up for this opportunity.</p> : null}
        {rows.map((r, i) => {
          const cbId = `att-${o.id}-${r.person.id}`;
          const hId = `hrs-${o.id}-${r.person.id}`;
          return (
            <div key={r.person.id} className="flex flex-col gap-2 rounded-card border p-3">
              <label htmlFor={cbId} id={`${cbId}-label`} className="flex min-h-11 items-center gap-3 font-medium">
                <Checkbox
                  id={cbId}
                  aria-labelledby={`${cbId}-label`}
                  checked={r.attended}
                  onCheckedChange={(v) => setRows((all) => all.map((x, j) => (j === i ? { ...x, attended: v === true } : x)))}
                />
                {r.person.name} attended
              </label>
              {r.attended ? (
                <div className="flex flex-col gap-1">
                  <label htmlFor={hId} className="text-sm">
                    Hours
                  </label>
                  <Input
                    placeholder="0"
                    id={hId}
                    inputMode="decimal"
                    value={r.hours}
                    aria-invalid={!!errors[r.person.id]}
                    onChange={(e) => setRows((all) => all.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)))}
                    className="h-11 w-32 tabular"
                  />
                  {errors[r.person.id] ? <p className="text-sm text-destructive">{errors[r.person.id]}</p> : null}
                </div>
              ) : null}
            </div>
          );
        })}
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
