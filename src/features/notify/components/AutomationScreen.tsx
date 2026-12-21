"use client";

// BusinessConnect Automation (M4 Batch 6 completion): reminders and follow-ups that run on their own and send
// through the shared notification module. Owners and admins switch each one on or off and set its timing.

import { useState } from "react";
import { ZapIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SelectInput, useAdminWrite } from "@/features/admin/components/kit";
import type { NotifyAutomation, NotifyAutomationView, NotifySide } from "@/lib/api/domains/notify/types";
import { notifyAutomationAction } from "../actions";

const channelLabel = { inApp: "In-app", push: "Push", email: "Email" } as const;
export function timingLabel(h: number) {
  const abs = Math.abs(h);
  const amount = abs % 24 === 0 && abs >= 24 ? `${abs / 24} day${abs / 24 === 1 ? "" : "s"}` : `${abs} hour${abs === 1 ? "" : "s"}`;
  return h === 0 ? "At the time" : `${amount} ${h < 0 ? "before" : "after"}`;
}

export function AutomationScreen({ side, data }: { side: NotifySide; data: NotifyAutomationView }) {
  const { run, pending } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<NotifyAutomation | null>(null);
  const toggle = (a: NotifyAutomation, enabled: boolean) => {
    setBusy(a.id);
    void run(() => notifyAutomationAction({ side, automationId: a.id, version: a.version, enabled, offsetHours: a.offsetHours }), { success: enabled ? `${a.name} is on` : `${a.name} is off` }).finally(() => setBusy(null));
  };
  const columns: DataColumn<NotifyAutomation>[] = [
    { id: "name", header: "Automation", cell: (a) => <span className="block min-w-48"><span className="font-medium">{a.name}</span><span className="block text-xs text-muted-foreground">When {a.trigger.toLowerCase()}: {a.action.toLowerCase()}</span></span> },
    { id: "when", header: "Timing", cell: (a) => timingLabel(a.offsetHours), hideOnMobile: true },
    { id: "ch", header: "Channels", cell: (a) => a.channels.map((c) => channelLabel[c]).join(", "), hideOnMobile: true },
    { id: "runs", header: "Sent in 7 days", cell: (a) => <span className="tabular">{a.runs7d}</span>, align: "end", hideOnMobile: true },
    { id: "status", header: "Status", cell: (a) => <StatusBadge status={a.enabled ? "active" : "inactive"} /> },
    {
      id: "act",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (a) =>
        data.canEdit ? (
          <span className="inline-flex items-center gap-2">
            <Switch checked={a.enabled} disabled={busy === a.id || pending} onCheckedChange={(v) => toggle(a, Boolean(v))} aria-label={`${a.name}: ${a.enabled ? "on" : "off"}`} />
            <Button variant="outline" className="min-h-11" onClick={() => setEditing(a)} aria-label={`Change timing for ${a.name}`}>
              Timing
            </Button>
          </span>
        ) : null,
    },
  ];
  return (
    <SectionCard title="Reminders and follow-ups">
      <DataTable columns={columns} rows={data.items} getRowId={(a) => a.id} empty={<EmptyState icon={ZapIcon} title="No automations" description="Automations appear here." />} />
      {!data.canEdit ? <p className="mt-2 text-sm text-muted-foreground">Only owners and admins can change automations.</p> : null}
      <p className="mt-2 text-xs text-muted-foreground">Messages use the notification templates and each person&apos;s quiet hours and channel choices.</p>
      {editing ? <TimingDialog side={side} a={editing} onClose={() => setEditing(null)} /> : null}
    </SectionCard>
  );
}

function TimingDialog({ side, a, onClose }: { side: NotifySide; a: NotifyAutomation; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [unit, setUnit] = useState(Math.abs(a.offsetHours) % 24 === 0 && a.offsetHours !== 0 ? "days" : "hours");
  const [amount, setAmount] = useState(String(unit === "days" ? Math.abs(a.offsetHours) / 24 : Math.abs(a.offsetHours)));
  const [dir, setDir] = useState(a.offsetHours < 0 ? "before" : "after");
  const n = Number.parseInt(amount, 10);
  const valid = Number.isFinite(n) && n >= 0;
  const offset = valid ? (dir === "before" ? -1 : 1) * n * (unit === "days" ? 24 : 1) : 0;
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Timing: ${a.name}`}
      description={`Runs when ${a.trigger.toLowerCase()}.`}
      footer={
        <SubmitButton pending={pending} disabled={!valid} onClick={() => void run(() => notifyAutomationAction({ side, automationId: a.id, version: a.version, enabled: a.enabled, offsetHours: offset }), { success: "Timing saved", onDone: onClose })}>
          Save timing
        </SubmitButton>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="au-amount">Amount</Label>
          <Input id="au-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} aria-invalid={!valid || Boolean(errors.offsetHours)} />
        </div>
        <SelectInput id="au-unit" label="Unit" value={unit} onChange={setUnit} options={[{ value: "hours", label: "Hours" }, { value: "days", label: "Days" }]} />
        <SelectInput id="au-dir" label="Before or after" value={dir} onChange={setDir} options={[{ value: "before", label: "Before" }, { value: "after", label: "After" }]} />
      </div>
      {errors.offsetHours ? <p role="alert" className="mt-2 text-sm text-destructive">{errors.offsetHours}</p> : null}
      <p className="mt-3 text-sm text-muted-foreground">Preview: {valid ? timingLabel(offset) : "Enter a number"}.</p>
    </ResponsiveDialog>
  );
}
