"use client";

// BUS-06 Daily manifest per bus, date and direction: Expected, Not riding, Boarded, Absent, Dropped off. Roster
// version and timestamps; boarding only through an authorised action; discrepancy reports; real-time updates; and an
// offline queue for volunteers checked in on this run (statuses carry the roster version they were marked against).

import { AlertTriangleIcon, HistoryIcon, MoreHorizontalIcon, PhoneIcon, UsersIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Manifest, ManifestEntry, ManifestStatus } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { enqueue, listOutbox, onOutboxChange, replay, type OutboxItem } from "@/lib/offline/outbox";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { closeManifestAction, emergencyContactAction, entryHistoryAction, loadManifestAction, reportDiscrepancyAction, resolveDiscrepancyAction, setManifestStatusAction } from "../../actions";
import { directionLong, discrepancyLabel, manifestLabel, problemText } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";

type Ctx = { campId: string; busBase: string; timeZone: string; meId: string; coordinator: boolean };
type Payload = { busId: string; date: string; direction: "am" | "pm"; entryId: string; status: ManifestStatus; rosterVersion: number };

const NEXT: Record<ManifestStatus, ManifestStatus[]> = { expected: ["boarded", "absent"], absent: ["boarded"], boarded: ["dropped_off"], not_riding: [], dropped_off: [] };
const STATUS_ORDER: ManifestStatus[] = ["expected", "boarded", "dropped_off", "absent", "not_riding"];

export function ManifestScreen({ ctx, manifest: initial }: { ctx: Ctx; manifest: Manifest }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const [m, setM] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setM(initial);
  }
  const [queued, setQueued] = useState<{ entryId: string; status: ManifestStatus; state: OutboxItem["state"]; error?: string }[]>([]);
  const [history, setHistory] = useState<{ entry: ManifestEntry; items: { id: string; actor: string; action: string; at: string; reason?: string }[] } | null>(null);
  const [contact, setContact] = useState<{ entry: ManifestEntry; contacts: { name: string; relationship: string; phone: string }[] } | null>(null);
  const [correct, setCorrect] = useState<ManifestEntry | null>(null);
  const [override, setOverride] = useState<ManifestEntry | null>(null);
  const [report, setReport] = useState(false);
  const [rosterNotice, setRosterNotice] = useState(false);
  const run = { campId: ctx.campId, busId: m.bus.id, date: m.date, direction: m.direction };
  const me = m.volunteers.find((v) => v.id === ctx.meId);
  const canQueue = Boolean(me?.checkedIn);
  const locked = Boolean(m.closedAt || m.cancelled);

  const reload = useCallback(async () => {
    const r = await loadManifestAction(run);
    if (r.ok) setM(r.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.campId, m.bus.id, m.date, m.direction]);

  useRealtime(`bus:${m.bus.id}:manifest`, (e) => {
    const d = (e.data ?? {}) as { date?: string; direction?: string };
    if (!d.date || (d.date === m.date && d.direction === m.direction)) void reload();
  });
  useRealtime(`bus:${m.bus.id}:roster`, () => {
    setRosterNotice(true);
    void reload();
  });

  const syncQueue = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter((i) => i.kind === "manifest_status" && i.campId === ctx.campId && (i.payload as Payload).busId === m.bus.id && (i.payload as Payload).date === m.date && (i.payload as Payload).direction === m.direction);
    setQueued(list.map((i) => ({ entryId: (i.payload as Payload).entryId, status: (i.payload as Payload).status, state: i.state, error: i.error })));
  }, [ctx.campId, m.bus.id, m.date, m.direction]);

  const flush = useCallback(async () => {
    await replay(async (item) => {
      if (item.kind !== "manifest_status" || item.campId !== ctx.campId) return { ok: false, error: "Skipped", retryable: true };
      const p = item.payload as Payload;
      const r = await setManifestStatusAction({ campId: ctx.campId, key: item.idempotencyKey, ...p });
      if (r.ok) return { ok: true };
      return { ok: false, error: problemText(r.problem), retryable: r.problem.status >= 500 || r.problem.status === 0 };
    }).catch(() => undefined);
    void reload();
  }, [ctx.campId, reload]);

  useEffect(() => {
    const t = setTimeout(() => void syncQueue(), 0);
    const off = onOutboxChange(() => void syncQueue());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [syncQueue]);
  useEffect(() => {
    if (!online) return;
    const t = setTimeout(() => void flush(), 0);
    return () => clearTimeout(t);
  }, [online, flush]);

  async function mark(entry: ManifestEntry, status: ManifestStatus, extra: { override?: boolean; correction?: boolean; reason?: string } = {}) {
    if (!online) {
      if (!canQueue || extra.override || extra.correction) {
        toast.add({ title: "You're offline", description: canQueue ? "Overrides and corrections need a connection." : "Only volunteers checked in on this run can mark offline.", type: "error" });
        return false;
      }
      await enqueue("manifest_status", ctx.campId, { ...run, entryId: entry.id, status, rosterVersion: m.rosterVersion } satisfies Payload);
      return true;
    }
    const r = await exec(`e-${entry.id}`, () => setManifestStatusAction({ ...run, entryId: entry.id, key: newKey(), status, rosterVersion: m.rosterVersion, ...extra }), {
      refresh: false,
      onOk: (d) => setM((cur) => ({ ...cur, counts: d.counts, stops: cur.stops.map((s) => ({ ...s, entries: s.entries.map((x) => (x.id === d.entry.id ? d.entry : x)) })), discrepancies: d.discrepancy ? [d.discrepancy, ...cur.discrepancies] : cur.discrepancies })),
      onProblem: (p) => {
        if (p.code === "roster_changed" && p.current) {
          setM(p.current as Manifest);
          setRosterNotice(true);
          toast.add({ title: "The roster changed", description: "Review the update, then mark again.", type: "error" });
          return true;
        }
        if (p.code === "not_riding_boarded") {
          setOverride(entry);
          return true;
        }
      },
    });
    return r.ok;
  }

  async function openHistory(entry: ManifestEntry) {
    const r = await entryHistoryAction({ ...run, entryId: entry.id });
    if (r.ok) setHistory({ entry, items: r.data.items });
    else toast.add({ title: problemText(r.problem), type: "error" });
  }
  async function openContact(entry: ManifestEntry) {
    const r = await emergencyContactAction({ ...run, entryId: entry.id });
    if (r.ok) setContact({ entry, contacts: r.data.contacts });
    else toast.add({ title: problemText(r.problem), type: "error" });
  }

  const c = m.counts;
  const lc = m.lastChange;

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner pendingCount={queued.length} message={canQueue ? "You're offline. Statuses you mark are saved on this device and sent when you reconnect." : "You're offline. The manifest may be out of date."} /> : null}
      {m.cancelled ? (
        <Alert variant="destructive">
          <AlertTitle>This run was cancelled</AlertTitle>
          <AlertDescription>
            {m.cancelled.reason} ({m.cancelled.by}, {formatInZone(m.cancelled.at, "time", ctx.timeZone)})
          </AlertDescription>
        </Alert>
      ) : null}
      {lc ? (
        <Alert className={rosterNotice ? "border-attention" : undefined}>
          <AlertTitle>
            Roster updated to version {lc.to} at {formatInZone(lc.at, "time", ctx.timeZone)}
          </AlertTitle>
          <AlertDescription>
            {lc.summary}
            {lc.added.length ? ` Added: ${lc.added.join(", ")}.` : ""}
            {lc.removed.length ? ` Removed: ${lc.removed.join(", ")}.` : ""}
            {lc.changed.length ? ` Changed: ${lc.changed.join("; ")}.` : ""}
          </AlertDescription>
        </Alert>
      ) : null}
      {m.closedAt ? (
        <Alert>
          <AlertTitle>Manifest closed at {formatInZone(m.closedAt, "time", ctx.timeZone)}</AlertTitle>
          <AlertDescription>Statuses can no longer change here. Ask a coordinator if something needs correcting.</AlertDescription>
        </Alert>
      ) : null}

      <SectionCard title={`${m.bus.name} · ${directionLong(m.direction)}`} action={<span className="text-sm text-muted-foreground">Roster v{m.rosterVersion}</span>}>
        <p className="text-sm text-muted-foreground">
          {m.route.name} · {m.vehicle}, {m.capacity} seats · {formatInZone(`${m.date}T12:00:00Z`, "dateLong", "UTC")} · generated {formatInZone(m.generatedAt, "datetime", ctx.timeZone)}
        </p>
        <p className="mt-1 text-sm">
          Volunteers: {m.volunteers.length ? m.volunteers.map((v) => `${v.name}${v.checkedIn ? " (checked in)" : ""}`).join(", ") : "none assigned"}
        </p>
        <dl className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {[...STATUS_ORDER, "total" as const].map((k) => (
            <div key={k} className="rounded-md border p-2 text-center">
              <dt className="text-xs text-muted-foreground">{k === "total" ? "Total" : manifestLabel[k]}</dt>
              <dd className="text-lg font-semibold tabular-nums">{c[k]}</dd>
            </div>
          ))}
        </dl>
        {c.boarded + c.dropped_off > m.capacity ? <p className="mt-2 text-sm text-destructive">More riders marked than seats on this vehicle.</p> : null}
      </SectionCard>

      {m.stops.length ? (
        m.stops.map((stop) => (
          <SectionCard key={stop.id} title={`${stop.name}${stop.time ? ` · ${stop.time}` : ""}`} headingLevel={3}>
            <ul className="divide-y">
              {stop.entries.map((e) => {
                const q = queued.find((x) => x.entryId === e.id);
                const status = q?.status ?? e.status;
                return (
                  <li key={e.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {e.childLabel} <span className="text-sm font-normal text-muted-foreground">· {e.grade}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {status === "not_riding" && e.notRidingReason ? `Guardian: ${e.notRidingReason}` : e.statusAt ? `${manifestLabel[e.status]} by ${e.statusBy} at ${formatInZone(e.statusAt, "time", ctx.timeZone)}` : "Not marked yet"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={status} label={manifestLabel[status]} />
                      {q ? <PendingSyncBadge state={q.state} /> : null}
                      {q?.error ? <span className="text-xs text-destructive">{q.error}</span> : null}
                      {!locked
                        ? NEXT[status].map((n) => (
                            <Button key={n} size="sm" variant={n === "boarded" || n === "dropped_off" ? "default" : "outline"} className="min-h-11" disabled={busy === `e-${e.id}`} onClick={() => void mark(e, n)}>
                              {manifestLabel[n]}
                            </Button>
                          ))
                        : null}
                      {!locked && status === "not_riding" ? (
                        <Button size="sm" variant="outline" className="min-h-11" onClick={() => setOverride(e)}>
                          On the bus anyway
                        </Button>
                      ) : null}
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`More for ${e.childLabel}`} />}>
                          <MoreHorizontalIcon aria-hidden />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => void openHistory(e)}>
                            <HistoryIcon aria-hidden /> History
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => void openContact(e)}>
                            <PhoneIcon aria-hidden /> Emergency contact
                          </DropdownMenuItem>
                          {!locked ? <DropdownMenuItem onClick={() => setCorrect(e)}>Correct status</DropdownMenuItem> : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        ))
      ) : (
        <EmptyState icon={UsersIcon} title="No riders on this run" description={m.cancelled ? "The run was cancelled." : "No children are booked on this bus for this run."} />
      )}

      <SectionCard
        title="Discrepancies"
        action={
          !locked ? (
            <OnlineOnly reason="Reports need a connection.">
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => setReport(true)}>
                <AlertTriangleIcon aria-hidden /> Report a discrepancy
              </Button>
            </OnlineOnly>
          ) : undefined
        }
      >
        {m.discrepancies.length ? (
          <ul className="grid gap-3">
            {m.discrepancies.map((d) => (
              <li key={d.id} className="rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{discrepancyLabel[d.type]}</span>
                  <StatusBadge status={d.status === "open" ? "open" : "resolved"} label={d.status === "open" ? "Open" : "Resolved"} size="sm" />
                </div>
                <p className="mt-1">{d.note}</p>
                <p className="text-muted-foreground">
                  {d.reporter} · {formatInZone(d.at, "time", ctx.timeZone)}
                </p>
                {d.resolution ? <p className="mt-1">Resolved by {d.resolution.by}: {d.resolution.note}</p> : null}
                {ctx.coordinator && d.status === "open" ? <ResolveButton onResolve={async (note) => (await exec(`d-${d.id}`, () => resolveDiscrepancyAction({ campId: ctx.campId, discrepancyId: d.id, note }), { success: "Discrepancy resolved", refresh: false, onOk: () => void reload() })).ok} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No discrepancies on this run.</p>
        )}
      </SectionCard>

      {!locked ? (
        <div className="flex flex-wrap gap-2">
          <ConfirmDialog
            trigger={
              <Button variant="outline" className="min-h-11" disabled={!online}>
                Close the manifest
              </Button>
            }
            title="Close the manifest?"
            description={c.boarded ? `${c.boarded} ${c.boarded === 1 ? "rider is" : "riders are"} still marked Boarded. Closing records a discrepancy for the coordinator.` : "Statuses can't change after closing."}
            confirmLabel="Close manifest"
            onConfirm={async () => (await exec("close", () => closeManifestAction({ ...run, rosterVersion: m.rosterVersion }), { success: "Manifest closed", refresh: false, onOk: () => void reload() })).ok}
          />
          <ButtonLink href={`${ctx.busBase}/live/${m.bus.id}?date=${m.date}&direction=${m.direction}`} variant="ghost" className="min-h-11">
            Post live status
          </ButtonLink>
        </div>
      ) : null}

      <ResponsiveDialog open={Boolean(history)} onOpenChange={(o) => !o && setHistory(null)} title={history ? `${history.entry.childLabel}: history` : "History"} description="Every status change on this run, with who and when.">
        {history?.items.length ? <AuditTimeline entries={history.items} timeZone={ctx.timeZone} /> : <p className="text-sm text-muted-foreground">No changes yet.</p>}
      </ResponsiveDialog>
      <ResponsiveDialog open={Boolean(contact)} onOpenChange={(o) => !o && setContact(null)} title={contact ? `Emergency contact for ${contact.entry.childLabel}` : "Emergency contact"} description="This view is recorded in the audit log.">
        {contact?.contacts.length ? (
          <ul className="grid gap-3">
            {contact.contacts.map((x) => (
              <li key={x.phone} className="flex items-center justify-between gap-3">
                <span>
                  {x.name} <span className="text-muted-foreground">({x.relationship})</span>
                </span>
                <ButtonLink href={`tel:${x.phone.replace(/\s/g, "")}`} variant="outline" className="min-h-11">
                  <PhoneIcon aria-hidden /> {x.phone}
                </ButtonLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No emergency contact on file for this rider. Call your bus coordinator.</p>
        )}
      </ResponsiveDialog>
      {override ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setOverride(null)}
          title={`${override.childLabel} is marked Not riding`}
          description="A guardian said this child isn't riding. Confirm they're on the bus. This records a discrepancy for the coordinator."
          confirmLabel="Mark Boarded"
          onConfirm={async () => {
            const ok = await mark(override, "boarded", { override: true });
            if (ok) setOverride(null);
            return ok;
          }}
        />
      ) : null}
      {correct ? <CorrectDialog entry={correct} pending={busy === `e-${correct.id}`} onClose={() => setCorrect(null)} onSave={async (status, reason) => (await mark(correct, status, { correction: true, reason })) && setCorrect(null)} /> : null}
      {report ? <ReportDialog stops={m.stops.map((s) => ({ id: s.id, name: s.name }))} pending={busy === "report"} onClose={() => setReport(false)} onSave={async (v) => (await exec("report", () => reportDiscrepancyAction({ ...run, key: newKey(), ...v }), { success: "Discrepancy reported", refresh: false, onOk: () => void reload() })).ok && setReport(false)} /> : null}
    </div>
  );
}

function ResolveButton({ onResolve }: { onResolve: (note: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  return (
    <>
      <Button size="sm" variant="outline" className="mt-2 min-h-11" onClick={() => setOpen(true)}>
        Resolve
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Resolve the discrepancy"
        footer={
          <Button className="min-h-11" disabled={!note.trim()} onClick={async () => (await onResolve(note.trim())) && setOpen(false)}>
            Resolve
          </Button>
        }
      >
        <div className="grid gap-1.5">
          <Label htmlFor="res-note">How was it resolved?</Label>
          <Textarea placeholder="Describe how it was resolved" id="res-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </div>
      </ResponsiveDialog>
    </>
  );
}

function CorrectDialog({ entry, pending, onClose, onSave }: { entry: ManifestEntry; pending: boolean; onClose: () => void; onSave: (s: ManifestStatus, reason: string) => void }) {
  const [status, setStatus] = useState<ManifestStatus | "">("");
  const [reason, setReason] = useState("");
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Correct ${entry.childLabel}`}
      description={`Now ${manifestLabel[entry.status]}. Corrections are recorded with your reason.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button className="min-h-11" disabled={pending || !status || !reason.trim()} onClick={() => status && onSave(status, reason.trim())}>
            Save correction
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <PlainSelect id="cor-status" label="Correct status" value={status} onChange={(v) => setStatus(v as ManifestStatus)} options={(["expected", "boarded", "absent", "dropped_off"] as const).filter((s) => s !== entry.status).map((s) => ({ value: s, label: manifestLabel[s] }))} />
        <div className="grid gap-1.5">
          <Label htmlFor="cor-reason">Reason</Label>
          <Textarea placeholder="Why are you correcting this?" id="cor-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

function ReportDialog({ stops, pending, onClose, onSave }: { stops: { id: string; name: string }[]; pending: boolean; onClose: () => void; onSave: (v: { type: "unlisted_rider" | "headcount_mismatch"; stopId?: string; note: string; headcount?: number }) => void }) {
  const [type, setType] = useState<"unlisted_rider" | "headcount_mismatch">("unlisted_rider");
  const [stopId, setStopId] = useState("");
  const [note, setNote] = useState("");
  const [count, setCount] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Report a discrepancy"
      description="Coordinators see this straight away."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            disabled={pending}
            onClick={() => {
              if (note.trim().length < 5) return setError("Describe what happened.");
              if (type === "headcount_mismatch" && !/^\d+$/.test(count)) return setError("Enter the number of children on board.");
              onSave({ type, stopId: stopId || undefined, note: note.trim(), headcount: type === "headcount_mismatch" ? Number(count) : undefined });
            }}
          >
            Send report
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <PlainSelect id="rep-type" label="What's wrong" value={type} onChange={(v) => setType(v as typeof type)} options={[{ value: "unlisted_rider", label: "A child not on the list" }, { value: "headcount_mismatch", label: "Headcount doesn't match" }]} />
        {type === "unlisted_rider" ? <PlainSelect id="rep-stop" label="Stop (optional)" value={stopId} onChange={setStopId} options={stops.map((s) => ({ value: s.id, label: s.name }))} /> : null}
        {type === "headcount_mismatch" ? (
          <div className="grid gap-1.5">
            <Label htmlFor="rep-count">Children on board</Label>
            <Input placeholder="0" id="rep-count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className="min-h-11" />
          </div>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="rep-note">Details</Label>
          <Textarea placeholder="Describe what happened" id="rep-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}
