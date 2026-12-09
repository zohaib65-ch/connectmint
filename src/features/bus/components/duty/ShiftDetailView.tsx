"use client";

// BUS-05 Shift detail: Check in, Complete, Report issue; timestamped history; "Waiting for verification", then
// verified credit. Coordinators verify or decline the credit and remove volunteers with a reason.

import { AlertTriangleIcon, ClipboardListIcon, RadioIcon } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { ShiftDetail } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { checkInAction, completeShiftAction, decideCreditAction, removeAssignmentAction, reportIssueAction } from "../../actions";
import { creditBadge, directionLabel, runStateBadge } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";

const CATEGORIES = ["Behaviour", "Safety", "Vehicle", "Route or traffic", "Medical", "Other"];

export function ShiftDetailView({ ctx, shift: s }: { ctx: { campId: string; busBase: string; timeZone: string }; shift: ShiftDetail }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const [issueOpen, setIssueOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const run = runStateBadge[s.runState];
  const credit = creditBadge[s.credit.status];
  const day = formatInZone(`${s.date}T12:00:00Z`, "dateLong", "UTC");
  const showRun = s.isAssigned || s.canReassign;

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Check in and complete need a connection." /> : null}
      {s.status === "blocked" ? (
        <Alert>
          <AlertTitle>No buses on this date</AlertTitle>
          <AlertDescription>{s.blockedReason}</AlertDescription>
        </Alert>
      ) : null}
      {s.runState === "swap_pending" ? (
        <Alert>
          <AlertTitle>Swap waiting for approval</AlertTitle>
          <AlertDescription>You asked {s.swapWith} to take this shift. You stay assigned until your coordinator approves it.</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard
          title="Shift"
          className="lg:col-span-2"
          action={
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={run.status} label={run.label} />
              {credit ? <StatusBadge status={credit.status} label={credit.label} /> : null}
            </div>
          }
        >
          <MetaList
            items={[
              { label: "When", value: `${day}, ${s.start}–${s.end}` },
              { label: "Bus", value: `${s.busName} · ${s.routeName}` },
              { label: "Run", value: `${s.templateName} (${directionLabel(s.direction)})` },
              ...(s.firstStop ? [{ label: "First stop", value: s.firstStop }] : []),
              { label: "Volunteers", value: `${s.staffing.filled} of ${s.staffing.required}${s.volunteers.length ? `: ${s.volunteers.map((v) => v.name).join(", ")}` : ""}` },
              ...(s.checkIns.length ? [{ label: "Checked in", value: s.checkIns.map((c) => `${c.name} at ${formatInZone(c.at, "time", ctx.timeZone)}`).join(", ") }] : []),
              ...(s.completedAt ? [{ label: "Completed", value: formatInZone(s.completedAt, "datetime", ctx.timeZone) }] : []),
              ...(s.credit.status === "declined" ? [{ label: "Credit", value: `Not credited: ${s.credit.reason}` }] : s.credit.by ? [{ label: "Credit", value: `Verified by ${s.credit.by}` }] : []),
            ]}
          />
          {s.isAssigned ? (
            <div className="mt-4 grid gap-3">
              <div className="flex flex-wrap gap-2">
                <OnlineOnly reason="Check-in needs a connection.">
                  <Button className="min-h-11" disabled={!s.canCheckIn.allowed || busy === "in"} onClick={() => void exec("in", () => checkInAction({ campId: ctx.campId, shiftId: s.id, key: newKey() }), { success: "Checked in" })}>
                    Check in
                  </Button>
                </OnlineOnly>
                <OnlineOnly reason="Completing needs a connection.">
                  <Button variant="outline" className="min-h-11" disabled={!s.canComplete.allowed || busy === "done"} onClick={() => void exec("done", () => completeShiftAction({ campId: ctx.campId, shiftId: s.id, key: newKey() }), { success: "Shift completed. Waiting for verification." })}>
                    Complete
                  </Button>
                </OnlineOnly>
                <Button variant="ghost" className="min-h-11" onClick={() => setIssueOpen(true)}>
                  <AlertTriangleIcon aria-hidden /> Report issue
                </Button>
              </div>
              {!s.canCheckIn.allowed && s.canCheckIn.code !== "already_checked_in" ? <p className="text-sm text-muted-foreground">{s.canCheckIn.reason}</p> : null}
              {s.canCheckIn.code === "already_checked_in" && !s.canComplete.allowed && s.canComplete.code !== "already_completed" ? <p className="text-sm text-muted-foreground">{s.canComplete.reason}</p> : null}
            </div>
          ) : null}
          {s.canVerify ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
              <p className="w-full text-sm">The volunteers completed this shift. Verify the credit or decline it with a reason.</p>
              <Button className="min-h-11" disabled={busy === "verify"} onClick={() => void exec("verify", () => decideCreditAction({ campId: ctx.campId, shiftId: s.id, decision: "verify", version: s.version }), { success: "Credit verified" })}>
                Verify credit
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => setDeclineOpen(true)}>
                Decline credit
              </Button>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard title="On the day">
          <div className="grid gap-2">
            {s.manifest && showRun ? (
              <ButtonLink href={`${ctx.busBase}/manifest/${s.manifest.busId}/${s.manifest.date}/${s.manifest.direction}`} variant="outline" className="min-h-11 justify-start">
                <ClipboardListIcon aria-hidden /> Open the manifest{s.manifest.closed ? " (closed)" : ""}
              </ButtonLink>
            ) : null}
            <ButtonLink href={`${ctx.busBase}/live/${s.busId}?date=${s.date}${s.direction !== "other" ? `&direction=${s.direction}` : ""}`} variant="outline" className="min-h-11 justify-start">
              <RadioIcon aria-hidden /> Live status
            </ButtonLink>
            <ButtonLink href={`${ctx.busBase}/duty`} variant="ghost" className="min-h-11 justify-start">
              Back to the duty calendar
            </ButtonLink>
          </div>
          {s.manifest && s.manifest.boardedNotDropped > 0 ? <p className="mt-3 text-sm">{s.manifest.boardedNotDropped} riders are marked Boarded.</p> : null}
        </SectionCard>
      </div>

      {s.canReassign && s.volunteers.length ? (
        <SectionCard title="Volunteers">
          <ul className="divide-y">
            {s.volunteers.map((v) => (
              <li key={v.assignmentId} className="flex items-center justify-between gap-3 py-2">
                <span>{v.name}</span>
                <ConfirmDialog
                  trigger={<Button variant="ghost" size="sm" className="min-h-11">Remove</Button>}
                  title={`Remove ${v.name}?`}
                  description="They're told they're off this shift. If this leaves it below the minimum, it stays short until someone claims it."
                  confirmLabel="Remove volunteer"
                  tone="destructive"
                  onConfirm={async () => (await exec("rm", () => removeAssignmentAction({ campId: ctx.campId, shiftId: s.id, assignmentId: v.assignmentId, reason: "Removed by coordinator from the shift page", confirm: true }), { success: `${v.name} removed` })).ok}
                />
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Issues">
          {s.issues.length ? (
            <ul className="grid gap-3">
              {s.issues.map((i) => (
                <li key={i.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{i.category}</span>
                    {i.urgency === "urgent" ? <StatusBadge status="emergency" label="Urgent" size="sm" /> : null}
                    <StatusBadge status={i.status === "open" ? "open" : "resolved"} label={i.status === "open" ? "Open" : "Resolved"} size="sm" />
                  </div>
                  <p className="mt-1">{i.description}</p>
                  <p className="text-muted-foreground">
                    {i.reporter} · {formatInZone(i.at, "datetime", ctx.timeZone)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No issues reported for this shift.</p>
          )}
        </SectionCard>
        <SectionCard title="History">
          {s.history.length ? <AuditTimeline entries={s.history} timeZone={ctx.timeZone} /> : <p className="text-sm text-muted-foreground">Nothing has happened on this shift yet.</p>}
        </SectionCard>
      </div>

      {issueOpen ? <IssueDialog onClose={() => setIssueOpen(false)} pending={busy === "issue"} onSave={async (v) => (await exec("issue", () => reportIssueAction({ campId: ctx.campId, shiftId: s.id, ...v }), { success: v.urgency === "urgent" ? "Urgent issue sent to the coordinators" : "Issue reported" })).ok && setIssueOpen(false)} /> : null}
      {declineOpen ? <DeclineCredit pending={busy === "decline"} onClose={() => setDeclineOpen(false)} onSave={async (reason) => (await exec("decline", () => decideCreditAction({ campId: ctx.campId, shiftId: s.id, decision: "decline", reason, version: s.version }), { success: "Credit declined" })).ok && setDeclineOpen(false)} /> : null}
    </div>
  );
}

function IssueDialog({ onClose, onSave, pending }: { onClose: () => void; onSave: (v: { category: string; urgency: "normal" | "urgent"; description: string }) => void; pending: boolean }) {
  const [category, setCategory] = useState("");
  const [urgency, setUrgency] = useState<"normal" | "urgent">("normal");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Report an issue"
      description="Coordinators see this on the shift. Urgent issues alert them straight away. In an emergency, call the emergency services first."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            disabled={pending}
            onClick={() => {
              if (!category) return setError("Choose a category.");
              if (description.trim().length < 10) return setError("Describe the issue in a sentence or two.");
              onSave({ category, urgency, description: description.trim() });
            }}
          >
            {pending ? "Sending…" : "Send report"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <PlainSelect id="is-cat" label="Category" value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <PlainSelect id="is-urg" label="Urgency" value={urgency} onChange={(v) => setUrgency(v as "normal" | "urgent")} options={[{ value: "normal", label: "Normal" }, { value: "urgent", label: "Urgent" }]} />
        <div className="grid gap-1.5">
          <Label htmlFor="is-desc">What happened</Label>
          <Textarea placeholder="Describe what happened" id="is-desc" value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} aria-invalid={Boolean(error)} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

function DeclineCredit({ onClose, onSave, pending }: { onClose: () => void; onSave: (reason: string) => void; pending: boolean }) {
  const [reason, setReason] = useState("");
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Decline the credit?"
      description="The volunteer sees your reason."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" className="min-h-11" disabled={pending || !reason.trim()} onClick={() => onSave(reason.trim())}>
            Decline credit
          </Button>
        </>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="dc-reason">Reason</Label>
        <Textarea placeholder="Why are you declining?" id="dc-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </div>
    </ResponsiveDialog>
  );
}
