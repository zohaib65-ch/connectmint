"use client";

// BUS-04 Duty calendar: Claim, Release and Swap with the server's reasons (window not open, shift full, overlap,
// blocked school date, quota reached, not eligible). A swap needs the replacement's acceptance and the coordinator's
// approval; the original volunteer stays assigned until then. Claims are never queued offline.

import { ArrowLeftRightIcon, BellIcon, CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { CalendarGrid } from "@/components/shared/data/CalendarGrid";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { DutySummary, Shift, Swap, SwapCandidate } from "@/lib/api/domains/bus/types";
import { addDaysToLocalDate, formatInZone, zonedToUtc } from "@/lib/format/date";
import { claimShiftAction, releaseShiftAction, requestSwapAction, respondSwapAction, swapCandidatesAction } from "../../actions";
import { directionLabel, problemText, releaseModeLabel, shiftStatusBadge, swapBadge } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";

type Ctx = { campId: string; busBase: string; timeZone: string; buses: { id: string; name: string }[] };
const dayLabel = (d: string) => formatInZone(`${d}T12:00:00Z`, "dateLong", "UTC");

export function DutyCalendar({ ctx, shifts, summary, swaps, range, filters }: { ctx: Ctx; shifts: Shift[]; summary: DutySummary; swaps: Swap[]; range: { from: string; to: string }; filters: { busId?: string; direction?: string; open?: boolean; mine?: boolean; layout: "list" | "calendar" } }) {
  const online = useOnline();
  const pathname = usePathname();
  const router = useRouter();
  const sp = useSearchParams();
  const { exec, busy } = useBusAction();
  const [release, setRelease] = useState<Shift | null>(null);
  const [now] = useState(() => Date.now());
  const [swap, setSwap] = useState<Shift | null>(null);

  const href = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) if (v) q.set(k, v); else q.delete(k);
    return `${pathname}?${q.toString()}`;
  };
  const prev = addDaysToLocalDate(range.from, -14);
  const next = addDaysToLocalDate(range.from, 14);
  const byDate = useMemo(() => {
    const m = new Map<string, Shift[]>();
    for (const s of shifts) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return [...m.entries()];
  }, [shifts]);
  const incoming = swaps.filter((s) => s.direction === "incoming" && s.state === "awaiting_replacement");
  const outgoing = swaps.filter((s) => s.direction === "outgoing" && (s.state === "awaiting_replacement" || s.state === "awaiting_coordinator"));
  const soon = shifts.filter((s) => s.mine && Date.parse(zonedToUtc(s.date, s.start, ctx.timeZone)) - now < 48 * 3_600_000 && Date.parse(zonedToUtc(s.date, s.end, ctx.timeZone)) > now);
  const rel = summary.release;

  async function claim(s: Shift) {
    await exec("claim", () => claimShiftAction({ campId: ctx.campId, shiftId: s.id, version: s.version, key: newKey() }), { success: `You're on ${s.busName} ${directionLabel(s.direction)}, ${dayLabel(s.date)}` });
  }

  const card = (s: Shift) => {
    const b = shiftStatusBadge[s.status];
    const claimState = s.myActions.claim;
    return (
      <li key={s.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href={`${ctx.busBase}/shifts/${s.id}`} variant="link" className="h-auto px-0 font-medium">
              {s.busName} {directionLabel(s.direction)} · {s.start}–{s.end}
            </ButtonLink>
            <StatusBadge status={b.status} label={b.label} size="sm" />
            {s.mine ? <StatusBadge status="enrolled" label="Your shift" size="sm" /> : null}
            {s.swapPending ? <StatusBadge status="swap_pending" label="Swap pending" size="sm" /> : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {s.routeName} · {s.staffing.filled} of {s.staffing.required} volunteers{s.volunteers.length ? `: ${s.volunteers.map((v) => v.name).join(", ")}` : ""}
          </p>
          {s.blockedReason ? <p className="text-sm">No buses: {s.blockedReason}</p> : null}
          {claimState && !claimState.allowed && s.status !== "blocked" ? <p className="text-sm text-muted-foreground">{claimState.reason}</p> : null}
          {s.mine && s.myActions.release && !s.myActions.release.allowed ? <p className="text-sm text-muted-foreground">{s.myActions.release.reason}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {claimState?.allowed ? (
            <OnlineOnly reason="Claiming needs a connection.">
              <Button className="min-h-11" disabled={busy === "claim"} onClick={() => void claim(s)}>
                Claim
              </Button>
            </OnlineOnly>
          ) : null}
          {s.mine ? (
            <>
              <OnlineOnly reason="Swaps need a connection.">
                <Button variant="outline" className="min-h-11" disabled={!s.myActions.swap?.allowed} onClick={() => setSwap(s)}>
                  <ArrowLeftRightIcon aria-hidden /> Swap
                </Button>
              </OnlineOnly>
              <OnlineOnly reason="Releasing needs a connection.">
                <Button variant="ghost" className="min-h-11" disabled={!s.myActions.release?.allowed} onClick={() => setRelease(s)}>
                  Release
                </Button>
              </OnlineOnly>
            </>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Shifts shown may be out of date; claiming, releasing and swaps need a connection." /> : null}

      {soon.length ? (
        <Alert>
          <BellIcon aria-hidden />
          <AlertTitle>Shift reminder</AlertTitle>
          <AlertDescription>
            {soon.map((s) => `${s.busName} ${directionLabel(s.direction)} ${dayLabel(s.date)} at ${s.start}`).join("; ")}. Check in on the shift page when you arrive.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard title="Your quota">
          {summary.exempt ? (
            <p className="text-sm">Your household is exempt from duty this term. You can still help if you want.</p>
          ) : (
            <div className="grid gap-2">
              <Progress value={summary.required ? Math.min(100, Math.round((summary.claimed / summary.required) * 100)) : 100} aria-label="Shifts claimed against your household quota" />
              <p className="text-sm">
                {summary.claimed} of {summary.required} shifts · {summary.completed} completed · {summary.credits.verified} credited{summary.credits.pending ? ` · ${summary.credits.pending} waiting for verification` : ""}
              </p>
            </div>
          )}
          {summary.adjustments.length ? (
            <ul className="mt-2 text-sm text-muted-foreground">
              {summary.adjustments.map((a) => (
                <li key={a.label}>
                  {a.label}
                  {a.until ? ` until ${formatInZone(`${a.until}T12:00:00Z`, "dayMonth", "UTC")}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
        <SectionCard title="Claiming">
          <p className="text-sm font-medium">{releaseModeLabel[rel.mode].title}</p>
          <p className="text-sm text-muted-foreground">
            {rel.state === "open"
              ? `Open for you${rel.tier ? ` (${rel.tier})` : ""}${rel.closesAt ? ` until ${formatInZone(rel.closesAt, "datetime", ctx.timeZone)}` : ""}.`
              : rel.state === "not_open"
                ? `Your window opens ${rel.opensAt ? formatInZone(rel.opensAt, "datetime", ctx.timeZone) : "soon"}.`
                : rel.state === "closed"
                  ? "Your claiming window has closed. Ask your coordinator to assign you."
                  : rel.state === "coordinator"
                    ? "Your coordinator assigns shifts this term."
                    : "Pick from the slots set aside for your household."}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">You get a reminder before each of your shifts.</p>
        </SectionCard>
        <SectionCard title="Swaps">
          {incoming.length || outgoing.length ? (
            <ul className="grid gap-3">
              {incoming.map((s) => (
                <li key={s.id} className="grid gap-2 rounded-md border p-3">
                  <p className="text-sm">
                    <span className="font-medium">{s.requester.name}</span> asks you to take {s.shiftLabel}
                    {s.exchangeShiftLabel ? `, in exchange for ${s.exchangeShiftLabel}` : ""}.
                  </p>
                  {s.note ? <p className="text-sm text-muted-foreground">“{s.note}”</p> : null}
                  <p className="text-xs text-muted-foreground">After you accept, the coordinator approves the swap. {s.requester.name} stays on the shift until then.</p>
                  <div className="flex gap-2">
                    <OnlineOnly reason="Needs a connection.">
                      <Button size="sm" className="min-h-11" disabled={busy === s.id} onClick={() => void exec(s.id, () => respondSwapAction({ campId: ctx.campId, swapId: s.id, action: "accept", key: newKey() }), { success: "Accepted. Waiting for the coordinator." })}>
                        Accept
                      </Button>
                    </OnlineOnly>
                    <OnlineOnly reason="Needs a connection.">
                      <Button size="sm" variant="outline" className="min-h-11" disabled={busy === s.id} onClick={() => void exec(s.id, () => respondSwapAction({ campId: ctx.campId, swapId: s.id, action: "decline", key: newKey() }), { success: "Swap declined" })}>
                        Decline
                      </Button>
                    </OnlineOnly>
                  </div>
                </li>
              ))}
              {outgoing.map((s) => (
                <li key={s.id} className="grid gap-2 rounded-md border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm">
                      {s.shiftLabel} to <span className="font-medium">{s.replacement.name}</span>
                    </p>
                    <StatusBadge status={swapBadge[s.state].status} label={swapBadge[s.state].label} size="sm" />
                  </div>
                  <ConfirmDialog
                    trigger={<Button size="sm" variant="ghost" className="min-h-11 justify-self-start">Cancel swap</Button>}
                    title="Cancel this swap?"
                    description="You stay on the shift."
                    confirmLabel="Cancel swap"
                    onConfirm={async () => (await exec(s.id, () => respondSwapAction({ campId: ctx.campId, swapId: s.id, action: "cancel", key: newKey() }), { success: "Swap cancelled" })).ok}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No swaps waiting.</p>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Shifts">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="flex gap-1" role="group" aria-label="Layout">
            <ButtonLink href={href({ layout: undefined })} variant={filters.layout === "list" ? "default" : "outline"} className="min-h-11" aria-current={filters.layout === "list" ? "page" : undefined}>
              List
            </ButtonLink>
            <ButtonLink href={href({ layout: "calendar" })} variant={filters.layout === "calendar" ? "default" : "outline"} className="min-h-11" aria-current={filters.layout === "calendar" ? "page" : undefined}>
              Calendar
            </ButtonLink>
          </div>
          <div className="w-44">
            <PlainSelect id="f-bus" label="Bus" value={filters.busId ?? "all"} onChange={(v) => router.push(href({ busId: v === "all" ? undefined : v }))} options={[{ value: "all", label: "All buses" }, ...ctx.buses.map((b) => ({ value: b.id, label: b.name }))]} />
          </div>
          <div className="w-36">
            <PlainSelect id="f-dir" label="Run" value={filters.direction ?? "all"} onChange={(v) => router.push(href({ direction: v === "all" ? undefined : v }))} options={[{ value: "all", label: "AM and PM" }, { value: "am", label: "AM" }, { value: "pm", label: "PM" }]} />
          </div>
          <Label className="flex min-h-11 items-center gap-2">
            <Switch checked={Boolean(filters.open)} onCheckedChange={(v) => router.push(href({ open: v ? "1" : undefined }))} /> Open only
          </Label>
          <Label className="flex min-h-11 items-center gap-2">
            <Switch checked={Boolean(filters.mine)} onCheckedChange={(v) => router.push(href({ mine: v ? "1" : undefined }))} /> My shifts
          </Label>
        </div>
        <div className="mb-4 flex items-center gap-2">
          <ButtonLink href={href({ from: prev })} variant="outline" size="icon" className="size-11" aria-label="Previous two weeks">
            <ChevronLeftIcon aria-hidden />
          </ButtonLink>
          <p className="text-sm font-medium">
            {formatInZone(`${range.from}T12:00:00Z`, "dayMonth", "UTC")} – {formatInZone(`${range.to}T12:00:00Z`, "dayMonth", "UTC")}
          </p>
          <ButtonLink href={href({ from: next })} variant="outline" size="icon" className="size-11" aria-label="Next two weeks">
            <ChevronRightIcon aria-hidden />
          </ButtonLink>
          <ButtonLink href={href({ from: undefined })} variant="ghost" className="min-h-11">
            This week
          </ButtonLink>
        </div>
        {filters.layout === "calendar" ? (
          <>
            <div className="hidden sm:block">
              <CalendarGrid
                view="week"
                anchorDate={range.from}
                timeZone={ctx.timeZone}
                items={shifts.map((s) => ({ id: s.id, title: `${s.busName} ${directionLabel(s.direction)} ${s.staffing.filled}/${s.staffing.required}${s.mine ? " (you)" : ""}`, start: zonedToUtc(s.date, s.start, ctx.timeZone), end: zonedToUtc(s.date, s.end, ctx.timeZone), kind: "bus" as const, href: `${ctx.busBase}/shifts/${s.id}` }))}
              />
            </div>
            <div className="sm:hidden">
              <CalendarGrid view="agenda" anchorDate={range.from} timeZone={ctx.timeZone} items={shifts.map((s) => ({ id: s.id, title: `${s.busName} ${directionLabel(s.direction)} ${s.staffing.filled}/${s.staffing.required}`, start: zonedToUtc(s.date, s.start, ctx.timeZone), end: zonedToUtc(s.date, s.end, ctx.timeZone), kind: "bus" as const, href: `${ctx.busBase}/shifts/${s.id}` }))} />
            </div>
          </>
        ) : byDate.length ? (
          <div className="grid gap-4">
            {byDate.map(([date, list]) => (
              <section key={date} aria-labelledby={`sd-${date}`}>
                <h3 id={`sd-${date}`} className="mb-2 text-sm font-semibold">
                  {dayLabel(date)}
                </h3>
                <ul className="grid gap-2">{list.map(card)}</ul>
              </section>
            ))}
          </div>
        ) : (
          <EmptyState icon={CalendarDaysIcon} title="No shifts here" description={filters.open || filters.mine || filters.busId ? "Nothing matches these filters. Clear them to see every shift." : "There are no shifts in these two weeks."} />
        )}
      </SectionCard>

      {release ? (
        <ReleaseDialog
          shift={release}
          pending={busy === "release"}
          onClose={() => setRelease(null)}
          onConfirm={async (reason) => {
            const r = await exec("release", () => releaseShiftAction({ campId: ctx.campId, shiftId: release.id, reason, key: newKey() }), {
              success: (d) => (d.mine ? "Release sent to your coordinator. You stay on the shift until they approve." : "Shift released"),
            });
            if (r.ok) setRelease(null);
          }}
        />
      ) : null}
      {swap ? <SwapDialog ctx={ctx} shift={swap} onClose={() => setSwap(null)} /> : null}
    </div>
  );
}

function ReleaseDialog({ shift, pending, onClose, onConfirm }: { shift: Shift; pending: boolean; onClose: () => void; onConfirm: (reason?: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Release this shift?"
      description={`${shift.busName} ${directionLabel(shift.direction)}, ${dayLabel(shift.date)} at ${shift.start}. Close to the shift, your coordinator approves releases and you stay on it until then.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Keep shift
          </Button>
          <Button variant="destructive" className="min-h-11" disabled={pending} onClick={() => onConfirm(reason.trim() || undefined)}>
            {pending ? "Releasing…" : "Release shift"}
          </Button>
        </>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="rel-reason">Reason (optional)</Label>
        <Textarea placeholder="Why are you releasing this shift?" id="rel-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </div>
    </ResponsiveDialog>
  );
}

function SwapDialog({ ctx, shift, onClose }: { ctx: Ctx; shift: Shift; onClose: () => void }) {
  const { exec, busy } = useBusAction();
  const [list, setList] = useState<SwapCandidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [exchange, setExchange] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    void swapCandidatesAction({ campId: ctx.campId, shiftId: shift.id }).then((r) => {
      if (!live) return;
      if (r.ok) setList(r.data.items);
      else setError(problemText(r.problem));
    });
    return () => {
      live = false;
    };
  }, [ctx.campId, shift.id]);
  const chosen = list?.find((c) => c.userId === pick);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Ask someone to swap"
      description={`${shift.busName} ${directionLabel(shift.direction)}, ${dayLabel(shift.date)}. They accept, then your coordinator approves. You stay on the shift until then.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            disabled={!chosen?.eligible || busy === "swap"}
            onClick={async () => {
              const r = await exec("swap", () => requestSwapAction({ campId: ctx.campId, shiftId: shift.id, replacementUserId: pick, exchangeShiftId: exchange || undefined, note: note.trim() || undefined, key: newKey() }), { success: `Swap request sent to ${chosen?.name}` });
              if (r.ok) onClose();
            }}
          >
            {busy === "swap" ? "Sending…" : "Send request"}
          </Button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : !list ? (
        <p className="text-sm text-muted-foreground">Finding volunteers who can take this shift…</p>
      ) : list.length ? (
        <div className="grid gap-4">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Volunteer</legend>
            <RadioGroup value={pick} onValueChange={(v) => { setPick(v as string); setExchange(""); }} className="max-h-72 overflow-y-auto">
              {list.map((c) => (
                <Label key={c.userId} className={`flex min-h-11 items-start gap-3 rounded-md border px-3 py-2 ${c.eligible ? "" : "opacity-60"}`}>
                  <RadioGroupItem value={c.userId} disabled={!c.eligible} className="mt-1" />
                  <span>
                    <span className="block">
                      {c.name}
                      {c.houseNumber ? ` · House ${c.houseNumber}` : ""}
                    </span>
                    {!c.eligible && c.reason ? <span className="block text-xs text-muted-foreground">{c.reason}</span> : null}
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </fieldset>
          {chosen?.shifts.length ? (
            <PlainSelect id="swap-ex" label="Take one of their shifts in exchange (optional)" value={exchange || "none"} onChange={(v) => setExchange(v === "none" ? "" : v)} options={[{ value: "none", label: "No exchange" }, ...chosen.shifts.map((s) => ({ value: s.id, label: s.label }))]} />
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="swap-note">Message (optional)</Label>
            <Textarea placeholder="Add a note for the other volunteer" id="swap-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No other volunteers are on the roster yet. Ask your coordinator.</p>
      )}
    </ResponsiveDialog>
  );
}
