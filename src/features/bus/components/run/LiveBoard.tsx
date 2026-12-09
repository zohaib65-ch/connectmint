"use client";

// BUS-07 Live status (manual, not GPS): Heading home, 5 minutes away, Delay, Departed, Arrived, Route change,
// Cancelled, Emergency notice. Templates, duplicate warning, timeline, correct and retract. ETA only when the route
// has it on and the volunteer consented to share location. Posting is never queued offline.

import { RadioIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConsentGate } from "@/components/shared/gating/ConsentGate";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { LiveBoard as Board, LiveStatus, LiveStatusType } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { correctLiveAction, etaConsentAction, etaSharingAction, loadLiveAction, postLiveAction, retractLiveAction } from "../../actions";
import { directionLabel, liveTypeLabel, liveTypeStatus } from "../../labels";
import { newKey, useBusAction } from "../BusClient";

type Ctx = { campId: string; busBase: string; timeZone: string };

export function LiveBoard({ ctx, board: initial }: { ctx: Ctx; board: Board }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const [b, setB] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setB(initial);
  }
  const [type, setType] = useState<LiveStatusType | "">("");
  const [message, setMessage] = useState("");
  const [delay, setDelay] = useState("");
  const [routeChange, setRouteChange] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<LiveStatus | null>(null);
  const [correcting, setCorrecting] = useState<LiveStatus | null>(null);
  const [retracting, setRetracting] = useState<LiveStatus | null>(null);

  const reload = useCallback(async () => {
    const r = await loadLiveAction({ campId: ctx.campId, busId: b.bus.id, date: b.date, direction: b.direction });
    if (r.ok) setB(r.data);
  }, [ctx.campId, b.bus.id, b.date, b.direction]);
  useRealtime(`bus:${b.bus.id}:live`, () => void reload());

  const fill = (t: string, minutes?: string) => t.replaceAll("{bus}", b.bus.name).replaceAll("{stop}", "your stop").replaceAll("{minutes}", minutes || "10");
  function pickType(t: LiveStatusType) {
    setType(t);
    setError(null);
    const tpl = b.templates.find((x) => x.type === t);
    setMessage(tpl ? fill(tpl.message, delay) : "");
  }

  async function post(confirmDuplicate = false) {
    if (!type) return setError("Choose a status.");
    if (!message.trim()) return setError("Write the update.");
    if (type === "delay" && !/^\d+$/.test(delay)) return setError("Add the expected delay in minutes.");
    if (type === "route_change" && !routeChange.trim()) return setError("Say what changed on the route.");
    const r = await exec(
      "post",
      () =>
        postLiveAction({
          campId: ctx.campId,
          busId: b.bus.id,
          key: newKey(),
          date: b.date,
          direction: b.direction,
          type,
          message: message.trim(),
          delayMinutes: type === "delay" ? Number(delay) : undefined,
          routeChange: type === "route_change" ? routeChange.trim() : undefined,
          templateId: b.templates.find((x) => x.type === type)?.id,
          confirmDuplicate,
        }),
      {
        refresh: false,
        success: `${liveTypeLabel[type]} posted to ${b.bus.name} families`,
        onProblem: (p) => {
          if (p.code === "duplicate_status" && p.current) {
            setDup(p.current as LiveStatus);
            return true;
          }
        },
      },
    );
    if (r.ok) {
      setType("");
      setMessage("");
      setDelay("");
      setRouteChange("");
      setDup(null);
      void reload();
    }
  }

  const cur = b.current;
  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Live status may be out of date, and posting needs a connection." /> : null}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Run">
        {b.runs.map((r) => (
          <ButtonLink key={r.direction} href={`?date=${b.date}&direction=${r.direction}`} variant={r.direction === b.direction ? "default" : "outline"} className="min-h-11" aria-current={r.direction === b.direction ? "page" : undefined}>
            {directionLabel(r.direction)}
            {!r.exists ? " (no run)" : ""}
          </ButtonLink>
        ))}
        <span className="text-sm text-muted-foreground">{formatInZone(`${b.date}T12:00:00Z`, "dateLong", "UTC")}</span>
      </div>

      <SectionCard title="Now" action={cur ? <StatusBadge status={liveTypeStatus[cur.type]} label={liveTypeLabel[cur.type]} /> : undefined}>
        {cur ? (
          <div className="grid gap-1">
            <p className="text-lg">{cur.message}</p>
            {cur.delayMinutes ? <p className="text-sm">About {cur.delayMinutes} minutes late.</p> : null}
            {cur.routeChange ? <p className="text-sm">Route change: {cur.routeChange}</p> : null}
            {cur.eta ? (
              <p className="text-sm font-medium" role="status">
                About {cur.eta.minutesAway} {cur.eta.minutesAway === 1 ? "minute" : "minutes"} away
                <span className="font-normal text-muted-foreground"> · estimated at your stop {formatInZone(cur.eta.stopTime, "time", ctx.timeZone)}</span>
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground">
              {cur.actor.name} · {formatInZone(cur.postedAt, "time", ctx.timeZone)}
              {cur.corrected ? " · corrected" : ""}
            </p>
          </div>
        ) : (
          <EmptyState icon={RadioIcon} title="No update yet" description={`Volunteers on ${b.bus.name} post updates here during the run. This is manual: there's no GPS tracking.`} />
        )}
      </SectionCard>

      {b.canPost ? (
        <SectionCard title="Post an update">
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
              {b.allowedTypes.map((t) => (
                <Button key={t} type="button" variant={type === t ? "default" : "outline"} className="min-h-11" aria-pressed={type === t} onClick={() => pickType(t)}>
                  {liveTypeLabel[t]}
                </Button>
              ))}
            </div>
            {type === "delay" ? (
              <div className="grid max-w-40 gap-1.5">
                <Label htmlFor="lv-delay">Delay (minutes)</Label>
                <Input placeholder="10"
                  id="lv-delay"
                  inputMode="numeric"
                  className="min-h-11"
                  value={delay}
                  onChange={(e) => {
                    setDelay(e.target.value);
                    const tpl = b.templates.find((x) => x.type === "delay");
                    if (tpl) setMessage(fill(tpl.message, e.target.value));
                  }}
                />
              </div>
            ) : null}
            {type === "route_change" ? (
              <div className="grid gap-1.5">
                <Label htmlFor="lv-route">What changed</Label>
                <Input placeholder="Describe the route change" id="lv-route" className="min-h-11" value={routeChange} maxLength={200} onChange={(e) => setRouteChange(e.target.value)} />
              </div>
            ) : null}
            <div className="grid gap-1.5">
              <Label htmlFor="lv-msg">Message to families</Label>
              <Textarea placeholder="Message families will see" id="lv-msg" value={message} maxLength={280} onChange={(e) => setMessage(e.target.value)} aria-invalid={Boolean(error)} />
              <p className="text-xs text-muted-foreground">{message.length}/280. Only this bus&apos;s families and the people running it see this.</p>
            </div>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <div>
              <OnlineOnly reason="Posting live status needs a connection.">
                <Button className="min-h-11" disabled={busy === "post"} onClick={() => void post()}>
                  {busy === "post" ? "Posting…" : "Post update"}
                </Button>
              </OnlineOnly>
            </div>
          </div>
        </SectionCard>
      ) : null}

      {b.canPost && b.bus.etaEnabled ? (
        <SectionCard title="ETA for families">
          <ConsentGate
            consentKey="bus_eta"
            given={b.etaConsent}
            title="Share your location for ETA?"
            description="While sharing is on for this run, your phone's location estimates arrival times at each stop. Families see only the time, never your location. Turn it off any time."
            confirmLabel="I agree"
            onConsent={async () => {
              await exec("consent", () => etaConsentAction({ campId: ctx.campId, granted: true }), { refresh: false, onOk: () => setB((x) => ({ ...x, etaConsent: true })) });
            }}
          >
            <div className="grid gap-3">
              <Label className="flex min-h-11 items-center gap-3">
                <Switch
                  checked={b.etaSharing}
                  disabled={!online || busy === "share"}
                  onCheckedChange={(v) => void exec("share", () => etaSharingAction({ campId: ctx.campId, busId: b.bus.id, date: b.date, direction: b.direction, active: Boolean(v) }), { refresh: false, success: v ? "ETA sharing on for this run" : "ETA sharing off", onOk: (d) => setB((x) => ({ ...x, etaSharing: d.active })) })}
                />
                Share ETA for this run
              </Label>
              <Button variant="ghost" className="min-h-11 justify-self-start" onClick={() => void exec("consent", () => etaConsentAction({ campId: ctx.campId, granted: false }), { refresh: false, success: "Consent withdrawn", onOk: () => setB((x) => ({ ...x, etaConsent: false, etaSharing: false })) })}>
                Withdraw consent
              </Button>
            </div>
          </ConsentGate>
        </SectionCard>
      ) : null}

      <SectionCard title="Timeline">
        {b.items.length ? (
          <ol className="grid gap-3">
            {b.items.map((l) => {
              const mine = l.actor.id === b.myId;
              return (
                <li key={l.id} className={`rounded-md border p-3 ${l.retracted ? "opacity-70" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={liveTypeStatus[l.type]} label={liveTypeLabel[l.type]} size="sm" />
                    <span className="text-sm text-muted-foreground">
                      {formatInZone(l.postedAt, "time", ctx.timeZone)} · {l.actor.name}
                    </span>
                    {l.corrected ? <StatusBadge status="pending" label="Corrected" size="sm" /> : null}
                    {l.retracted ? <StatusBadge status="withdrawn" label="Retracted" size="sm" /> : null}
                  </div>
                  <p className={`mt-1 ${l.retracted ? "line-through" : ""}`}>{l.message}</p>
                  {l.corrected ? <p className="text-xs text-muted-foreground">Was: “{l.corrected.original}” (corrected by {l.corrected.by} at {formatInZone(l.corrected.at, "time", ctx.timeZone)})</p> : null}
                  {l.retracted ? <p className="text-xs text-muted-foreground">Retracted by {l.retracted.by}: {l.retracted.reason}</p> : null}
                  {!l.retracted && (mine || b.moderator) ? (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setCorrecting(l)}>
                        Correct
                      </Button>
                      <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setRetracting(l)}>
                        Retract
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No updates for this run yet.</p>
        )}
      </SectionCard>

      {dup ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDup(null)}
          title="Post this again?"
          description={`${dup.actor.name} posted “${liveTypeLabel[dup.type]}” at ${formatInZone(dup.postedAt, "time", ctx.timeZone)}: “${dup.message}”. Families will get a second alert.`}
          confirmLabel="Post anyway"
          onConfirm={async () => {
            await post(true);
            return true;
          }}
        />
      ) : null}
      {correcting ? <TextDialog title="Correct the update" label="Corrected message" initial={correcting.message} confirm="Save correction" onClose={() => setCorrecting(null)} onSave={async (text) => (await exec("fix", () => correctLiveAction({ campId: ctx.campId, busId: b.bus.id, statusId: correcting.id, message: text, version: correcting.version }), { refresh: false, success: "Update corrected", onOk: () => void reload() })).ok && setCorrecting(null)} /> : null}
      {retracting ? <TextDialog title="Retract the update?" label="Reason" initial="" confirm="Retract" destructive description="Families see that it was retracted and why." onClose={() => setRetracting(null)} onSave={async (text) => (await exec("retract", () => retractLiveAction({ campId: ctx.campId, busId: b.bus.id, statusId: retracting.id, reason: text }), { refresh: false, success: "Update retracted", onOk: () => void reload() })).ok && setRetracting(null)} /> : null}
    </div>
  );
}

function TextDialog({ title, label, initial, confirm, description, destructive, onClose, onSave }: { title: string; label: string; initial: string; confirm: string; description?: string; destructive?: boolean; onClose: () => void; onSave: (text: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={destructive ? "destructive" : "default"} className="min-h-11" disabled={!text.trim()} onClick={() => onSave(text.trim())}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="td-text">{label}</Label>
        <Textarea placeholder="Type here" id="td-text" value={text} maxLength={280} onChange={(e) => setText(e.target.value)} />
      </div>
    </ResponsiveDialog>
  );
}
