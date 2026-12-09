"use client";

// BUS-01 Parent dashboard: enrollment, today's live status, ride-by-ride Riding / Not riding with reason and cutoff,
// duty progress and join / leave requests. Not riding is the one write that queues offline (shared outbox).

import { BusIcon, CalendarX2Icon, ClockIcon, HistoryIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { BusDashboard, ChangeRequest, DutySummary, Ride, RideHistoryEntry, RidesPage } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { enqueue, listOutbox, onOutboxChange, replay, type OutboxItem } from "@/lib/offline/outbox";
import { loadRidesAction, rideHistoryAction, setAttendanceAction, withdrawChangeAction } from "../../actions";
import { changeStatusBadge, changeTypeLabel, directionLabel, dutyStatusLabel, enrollmentStatusBadge, liveTypeLabel, liveTypeStatus, problemText } from "../../labels";
import { newKey, useBusAction } from "../BusClient";

type Ctx = { campId: string; busBase: string; timeZone: string };
type Queued = { rideId: string; state: OutboxItem["state"]; error?: string; status: Ride["status"] };
type Payload = { rideId: string; status: Ride["status"]; reasonCode?: string; note?: string; clientRecordedAt: string };

export function ParentHome({ ctx, dashboard, rides: first, changes, duty }: { ctx: Ctx; dashboard: BusDashboard; rides: RidesPage; changes: ChangeRequest[]; duty: DutySummary | null }) {
  const online = useOnline();
  const [pages, setPages] = useState<RidesPage[]>([first]);
  const [queued, setQueued] = useState<Queued[]>([]);
  const [editing, setEditing] = useState<Ride | null>(null);
  const [history, setHistory] = useState<{ ride: Ride; items: RideHistoryEntry[] } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const { exec, busy } = useBusAction();

  // The server-rendered first page replaces local pages after a refresh.
  const [seen, setSeen] = useState(first);
  if (seen !== first) {
    setSeen(first);
    setPages([first]);
  }
  const rides = useMemo(() => pages.flatMap((p) => p.items), [pages]);
  const reasons = first.reasons;
  const nextFrom = pages.at(-1)?.nextFrom;

  const syncQueue = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter((i) => i.kind === "not_riding" && i.campId === ctx.campId);
    setQueued(list.map((i) => ({ rideId: (i.payload as Payload).rideId, status: (i.payload as Payload).status, state: i.state, error: i.error })));
  }, [ctx.campId]);

  const flush = useCallback(async () => {
    await replay(async (item) => {
      if (item.kind !== "not_riding" || item.campId !== ctx.campId) return { ok: false, error: "Skipped", retryable: true };
      const p = item.payload as Payload;
      const r = await setAttendanceAction({ campId: ctx.campId, key: item.idempotencyKey, ...p });
      if (r.ok) {
        setPages((all) => all.map((pg) => ({ ...pg, items: pg.items.map((x) => (x.id === r.data.id ? r.data : x)) })));
        return { ok: true };
      }
      return { ok: false, error: problemText(r.problem), retryable: r.problem.status >= 500 || r.problem.status === 0 };
    }).catch(() => undefined);
  }, [ctx.campId]);

  useEffect(() => {
    const t = setTimeout(() => void syncQueue(), 0);
    const off = onOutboxChange(() => void syncQueue());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [syncQueue]);
  useEffect(() => {
    if (online) void flush();
  }, [online, flush]);

  async function save(ride: Ride, status: Ride["status"], reasonCode?: string, note?: string) {
    const payload: Payload = { rideId: ride.id, status, reasonCode, note, clientRecordedAt: new Date().toISOString() };
    if (!online) {
      await enqueue("not_riding", ctx.campId, payload);
      toast.add({ title: "Saved on this device", description: "It will be sent when you're back online.", type: "success" });
      setEditing(null);
      return;
    }
    const r = await exec("ride", () => setAttendanceAction({ campId: ctx.campId, key: newKey(), ...payload }), {
      refresh: false,
      success: (d) => (d.status === "not_riding" ? `${d.child.firstName} marked Not riding${d.late ? " (after the cutoff)" : ""}` : `${d.child.firstName} marked Riding`),
      onOk: (d) => setPages((all) => all.map((pg) => ({ ...pg, items: pg.items.map((x) => (x.id === d.id ? d : x)) }))),
      onProblem: (p) => {
        if (p.code === "cutoff_passed" && p.current) setPages((all) => all.map((pg) => ({ ...pg, items: pg.items.map((x) => (x.id === ride.id ? (p.current as Ride) : x)) })));
      },
    });
    if (r.ok) setEditing(null);
  }

  async function more() {
    if (!nextFrom) return;
    setLoadingMore(true);
    const r = await loadRidesAction({ campId: ctx.campId, from: nextFrom });
    setLoadingMore(false);
    if (r.ok) setPages((p) => [...p, r.data]);
    else toast.add({ title: problemText(r.problem), type: "error" });
  }

  async function openHistory(ride: Ride) {
    const r = await rideHistoryAction({ campId: ctx.campId, rideId: ride.id });
    if (r.ok) setHistory({ ride, items: r.data.items });
    else toast.add({ title: problemText(r.problem), type: "error" });
  }

  const byDate = useMemo(() => {
    const m = new Map<string, Ride[]>();
    for (const r of rides) m.set(r.date, [...(m.get(r.date) ?? []), r]);
    return [...m.entries()];
  }, [rides]);
  const e = dashboard.enrollment;
  const badge = enrollmentStatusBadge[e.status] ?? enrollmentStatusBadge.none!;
  const pendingChanges = changes.filter((c) => c.status === "pending");

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner pendingCount={queued.length} message="You're offline. Not riding changes are saved on this device and sent when you reconnect." /> : null}

      {e.status === "late_pending" || e.status === "pending_assignment" ? (
        <Alert>
          <ClockIcon aria-hidden />
          <AlertTitle>{e.status === "late_pending" ? "Late enrollment waiting for approval" : "Waiting for a seat"}</AlertTitle>
          <AlertDescription>{e.status === "late_pending" ? "Your coordinator reviews late enrollments. You'll be told the outcome." : "The bus you need is full on some days. Your coordinator will assign a bus and tell you."}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard title="Enrollment" className="lg:col-span-1" action={<StatusBadge status={badge.status} label={badge.label} />}>
          <MetaList
            items={[
              { label: "Term", value: `${dashboard.term.name}, ${formatInZone(`${dashboard.term.startDate}T12:00:00Z`, "dayMonth", "UTC")} to ${formatInZone(`${dashboard.term.endDate}T12:00:00Z`, "dayMonth", "UTC")}` },
              { label: "Children", value: e.children.length ? e.children.map((c) => `${c.firstName}${c.busName ? ` (${c.busName})` : " (no bus yet)"}`).join(", ") : "None" },
              ...(e.amStop ? [{ label: "Morning stop", value: e.amStop }] : []),
              ...(e.pmStop ? [{ label: "Afternoon stop", value: e.pmStop }] : []),
              { label: "Duty", value: dutyStatusLabel[e.duty] ?? "None" },
            ]}
          />
          {dashboard.canChangeRides ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <ButtonLink href={`${ctx.busBase}/enrollment/change`} variant="outline" className="min-h-11">
                Request a change
              </ButtonLink>
              <ButtonLink href={`${ctx.busBase}/enrollment/change?type=add_child`} variant="ghost" className="min-h-11">
                Join or leave
              </ButtonLink>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard title="Today" className="lg:col-span-2">
          {dashboard.today.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {dashboard.today.map((t) => (
                <li key={t.busId} className="rounded-lg border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{t.busName}</p>
                      <p className="text-sm text-muted-foreground">
                        {t.routeName} · {t.directions.map(directionLabel).join(" and ")}
                      </p>
                    </div>
                    {t.current ? <StatusBadge status={liveTypeStatus[t.current.type]} label={liveTypeLabel[t.current.type]} /> : <StatusBadge status="expected" label="No update yet" />}
                  </div>
                  {t.current ? (
                    <p className="mt-2 text-sm">
                      {t.current.message} <span className="text-muted-foreground">· {formatInZone(t.current.postedAt, "time", ctx.timeZone)}</span>
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">Updates from the volunteers on board appear here. There’s no GPS tracking.</p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <ButtonLink href={`${ctx.busBase}/live/${t.busId}`} size="sm" variant="outline" className="min-h-11">
                      Live status
                    </ButtonLink>
                    <ButtonLink href={`${ctx.busBase}/channel/${t.busId}`} size="sm" variant="ghost" className="min-h-11">
                      Bus channel
                    </ButtonLink>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={BusIcon} title="No rides today" description="Your children have no bus rides scheduled today." />
          )}
        </SectionCard>
      </div>

      <SectionCard title="Upcoming rides">
        {dashboard.term.afterCutoffPolicy === "block" ? (
          <p className="mb-3 text-sm text-muted-foreground">Change a ride before its cutoff. After the cutoff, call your bus coordinator.</p>
        ) : (
          <p className="mb-3 text-sm text-muted-foreground">Changes after the cutoff are allowed and flagged as late for the volunteers.</p>
        )}
        {byDate.length ? (
          <div className="grid gap-4">
            {byDate.map(([date, list]) => (
              <section key={date} aria-labelledby={`d-${date}`}>
                <h3 id={`d-${date}`} className="mb-2 text-sm font-semibold">
                  {formatInZone(`${date}T12:00:00Z`, "dateLong", "UTC")}
                </h3>
                <ul className="divide-y rounded-lg border">
                  {list.map((r) => {
                    const q = queued.find((x) => x.rideId === r.id);
                    const status = q?.status ?? r.status;
                    const cutoffPassed = Date.now() > Date.parse(r.cutoffAt);
                    const locked = Boolean(r.blockedDate) || (cutoffPassed && r.afterCutoffPolicy === "block") || !dashboard.canChangeRides;
                    return (
                      <li key={r.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="font-medium">
                            {r.child.firstName} · {directionLabel(r.direction)} {r.busName ? `· ${r.busName}` : ""}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {r.stop.name}
                            {r.stop.time ? `, ${r.stop.time}` : ""}
                            {r.blockedDate ? ` · No buses: ${r.blockedDate.reason}` : ` · Cutoff ${formatInZone(r.cutoffAt, "datetime", ctx.timeZone)}`}
                          </p>
                          {status === "not_riding" && r.reasonLabel ? <p className="text-sm">Reason: {r.reasonLabel}</p> : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {r.blockedDate ? <StatusBadge status="cancelled" label="No buses" /> : <StatusBadge status={status === "riding" ? "riding" : "not_riding"} label={status === "riding" ? "Riding" : "Not riding"} />}
                          {r.late ? <StatusBadge status="late" label="Late change" size="sm" /> : null}
                          {q ? <PendingSyncBadge state={q.state} onRetry={q.state === "failed" ? () => void flush() : undefined} /> : null}
                          {!locked ? (
                            status === "riding" ? (
                              <Button variant="outline" className="min-h-11" onClick={() => setEditing(r)}>
                                Not riding
                              </Button>
                            ) : (
                              <Button variant="outline" className="min-h-11" disabled={busy === "ride"} onClick={() => void save(r, "riding")}>
                                Riding
                              </Button>
                            )
                          ) : cutoffPassed && !r.blockedDate ? (
                            <span className="text-sm text-muted-foreground">Cutoff passed</span>
                          ) : null}
                          <Button variant="ghost" size="icon" className="size-11" aria-label={`History for ${r.child.firstName} ${directionLabel(r.direction)}`} onClick={() => void openHistory(r)}>
                            <HistoryIcon aria-hidden />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {nextFrom ? (
              <Button variant="outline" className="min-h-11 justify-self-start" disabled={loadingMore || !online} onClick={() => void more()}>
                {loadingMore ? "Loading…" : "Show the next 10 school days"}
              </Button>
            ) : null}
          </div>
        ) : (
          <EmptyState icon={CalendarX2Icon} title="No rides coming up" description="There are no rides in the next ten school days. Check your enrollment if that's not right." />
        )}
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        {duty ? (
          <SectionCard title="Duty" action={<ButtonLink href={`${ctx.busBase}/duty`} variant="outline" size="sm" className="min-h-11">Open duty</ButtonLink>}>
            {duty.exempt ? (
              <p className="text-sm">Your household is exempt from duty this term.</p>
            ) : (
              <div className="grid gap-3">
                <Progress value={duty.required ? Math.min(100, Math.round((duty.claimed / duty.required) * 100)) : 100} aria-label="Shifts claimed against your quota" />
                <p className="text-sm">
                  {duty.claimed} of {duty.required} shifts claimed · {duty.completed} completed · {duty.credits.verified} verified{duty.credits.pending ? `, ${duty.credits.pending} waiting for verification` : ""}
                </p>
              </div>
            )}
            {duty.adjustments.length ? <ul className="mt-2 text-sm text-muted-foreground">{duty.adjustments.map((a) => <li key={a.label}>{a.label}{a.until ? ` until ${formatInZone(`${a.until}T12:00:00Z`, "dayMonth", "UTC")}` : ""}</li>)}</ul> : null}
            {duty.nextShift ? (
              <p className="mt-3 text-sm">
                Next shift: {duty.nextShift.busName} {directionLabel(duty.nextShift.direction)}, {formatInZone(`${duty.nextShift.date}T12:00:00Z`, "dateLong", "UTC")} at {duty.nextShift.start}
              </p>
            ) : null}
            {duty.incomingSwaps ? <p className="mt-2 text-sm font-medium">{duty.incomingSwaps} swap {duty.incomingSwaps === 1 ? "request is" : "requests are"} waiting for your answer.</p> : null}
          </SectionCard>
        ) : null}

        <SectionCard title="Requests" action={dashboard.canChangeRides ? <ButtonLink href={`${ctx.busBase}/enrollment/change`} variant="outline" size="sm" className="min-h-11">New request</ButtonLink> : undefined}>
          {changes.length ? (
            <ul className="divide-y">
              {changes.slice(0, 6).map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{changeTypeLabel[c.type]}</p>
                    <p className="text-sm text-muted-foreground">{c.summary} · from {formatInZone(`${c.effectiveDate}T12:00:00Z`, "dayMonth", "UTC")}</p>
                    {c.decisionReason ? <p className="text-sm">Coordinator: {c.decisionReason}</p> : null}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <StatusBadge status={changeStatusBadge[c.status]!.status} label={changeStatusBadge[c.status]!.label} size="sm" />
                    {c.status === "pending" && dashboard.canChangeRides ? (
                      <ConfirmDialog
                        trigger={<Button variant="ghost" size="sm" className="min-h-11">Withdraw</Button>}
                        title="Withdraw this request?"
                        description="The coordinator won't review it. You can send a new request later."
                        confirmLabel="Withdraw request"
                        onConfirm={async () => (await exec("withdraw", () => withdrawChangeAction({ campId: ctx.campId, requestId: c.id }), { success: "Request withdrawn" })).ok}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No requests yet. Ask to change stops or days, add a child or leave the programme.</p>
          )}
          {pendingChanges.length ? <p className="mt-2 text-sm text-muted-foreground">{pendingChanges.length} waiting for the coordinator.</p> : null}
        </SectionCard>
      </div>

      {editing ? <NotRidingDialog ride={editing} reasons={reasons} timeZone={ctx.timeZone} pending={busy === "ride"} onClose={() => setEditing(null)} onSave={(code, note) => void save(editing, "not_riding", code, note)} /> : null}

      <ResponsiveDialog open={Boolean(history)} onOpenChange={(o) => !o && setHistory(null)} title={history ? `${history.ride.child.firstName}, ${directionLabel(history.ride.direction)} ${formatInZone(`${history.ride.date}T12:00:00Z`, "dayMonth", "UTC")}` : "History"} description="Every change to this ride.">
        {history?.items.length ? (
          <ol className="grid gap-3">
            {history.items.map((h) => (
              <li key={h.id} className="text-sm">
                <p className="font-medium">
                  {h.status === "riding" ? "Riding" : `Not riding${h.reasonLabel ? `: ${h.reasonLabel}` : ""}`}
                  {h.late ? " (late)" : ""}
                </p>
                <p className="text-muted-foreground">
                  {h.actor} · {formatInZone(h.at, "datetime", ctx.timeZone)}
                </p>
                {h.note ? <p>{h.note}</p> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No changes. The ride follows the weekly pattern.</p>
        )}
      </ResponsiveDialog>
    </div>
  );
}

function NotRidingDialog({ ride, reasons, timeZone, pending, onClose, onSave }: { ride: Ride; reasons: RidesPage["reasons"]; timeZone: string; pending: boolean; onClose: () => void; onSave: (code: string, note?: string) => void }) {
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const needsNote = reasons.find((r) => r.id === code)?.needsNote;
  const [now] = useState(() => Date.now());
  const late = now > Date.parse(ride.cutoffAt);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${ride.child.firstName} not riding`}
      description={`${directionLabel(ride.direction)}, ${formatInZone(`${ride.date}T12:00:00Z`, "dateLong", "UTC")}`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            disabled={pending}
            onClick={() => {
              if (!code) return setError("Choose a reason.");
              if (needsNote && !note.trim()) return setError("Add a short note for Other.");
              onSave(code, note.trim() || undefined);
            }}
          >
            {pending ? "Saving…" : "Mark Not riding"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {late ? (
          <Alert>
            <AlertTitle>After the cutoff</AlertTitle>
            <AlertDescription>The cutoff was {formatInZone(ride.cutoffAt, "datetime", timeZone)}. This change is flagged as late for the volunteers.</AlertDescription>
          </Alert>
        ) : null}
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Reason</legend>
          <RadioGroup value={code} onValueChange={(v) => { setCode(v as string); setError(null); }} aria-invalid={Boolean(error && !code)}>
            {reasons.map((r) => (
              <Label key={r.id} className="flex min-h-11 items-center gap-3 rounded-md border px-3">
                <RadioGroupItem value={r.id} /> {r.label}
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
        <div className="grid gap-1.5">
          <Label htmlFor="nr-note">Note {needsNote ? "" : "(optional)"}</Label>
          <Textarea placeholder="Add a note for the coordinator" id="nr-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} aria-invalid={Boolean(error && needsNote && !note.trim())} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}
