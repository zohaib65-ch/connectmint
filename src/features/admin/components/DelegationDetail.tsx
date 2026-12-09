"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { DelegationChange, DelegationDetail as Detail } from "@/lib/api/domains/delegations/types";
import { areaByKey, functionLabels, type FunctionKey } from "@/lib/permissions/delegation-keys";
import { formatMoney, parseMoneyInput } from "@/lib/format/money";
import { adminAction } from "../actions";
import { daysUntil, delegationStatus } from "./DelegationsList";
import { SelectInput, TextArea, TextInput, useAdminWrite, DateInput } from "./kit";
import { SpendingMeter } from "./SpendingMeter";

type Dialog = "tools" | "limit" | "expiry" | "transfer" | null;

/** ADM-15: one delegation: scope, spending, assistants, history; activate, narrow, transfer, revoke. */
export function DelegationDetail({ campId, base, timeZone, d, people }: { campId: string; base: string; timeZone: string; d: Detail; people: { id: string; name: string }[] }) {
  const router = useRouter();
  const { run, pending, online, errors } = useAdminWrite();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [keys, setKeys] = useState<FunctionKey[]>(d.keys);
  const [limit, setLimit] = useState(d.limit ? String(d.limit.amountMinor / 100) : "");
  const [expiry, setExpiry] = useState(d.expiresAt?.slice(0, 10) ?? "");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const live = d.status === "active" || d.status === "scheduled";
  const area = areaByKey(d.area);
  const currency = d.limit?.currency ?? "AED";

  const open = (x: Dialog) => {
    setReason("");
    setKeys(d.keys);
    setLimit(d.limit ? String(d.limit.amountMinor / 100) : "");
    setExpiry(d.expiresAt?.slice(0, 10) ?? "");
    setDialog(x);
  };
  const close = () => !pending && setDialog(null);
  const update = async (change: DelegationChange) => {
    if (await run(() => adminAction("updateDelegation", campId, d.id, change, d.version), { success: "Delegation updated" })) setDialog(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={delegationStatus[d.status].s} label={delegationStatus[d.status].l} />
        {d.parentId ? <Badge variant="outline">Assistant</Badge> : null}
        {d.status === "active" && d.expiresAt && daysUntil(d.expiresAt) <= 14 ? <Badge variant="outline">Ends in {daysUntil(d.expiresAt)} days</Badge> : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Scope">
          <MetaList
            items={[
              { label: "Coordinator", value: `${d.person.name}${d.person.house ? ` · House ${d.person.house}` : ""}` },
              { label: "Area", value: d.areaLabel },
              ...(d.committee ? [{ label: "Committee", value: d.committee.name }] : []),
              { label: "Control", value: d.mode === "full" ? "Full control" : "Chosen tools" },
              { label: "Starts", value: <DateText value={d.startsAt} format="dateLong" timeZone={timeZone} /> },
              { label: "Ends", value: d.expiresAt ? <DateText value={d.expiresAt} format="dateLong" timeZone={timeZone} /> : "No end date" },
              { label: "Appointed by", value: d.appointedBy },
              ...(d.endReason ? [{ label: "Ended because", value: d.endReason }] : []),
            ]}
          />
        </SectionCard>
        <SectionCard title="Tools">
          <ul className="flex flex-wrap gap-1.5">
            {d.keys.map((k) => (
              <li key={k}>
                <Badge variant="secondary">{functionLabels[k].label}</Badge>
              </li>
            ))}
          </ul>
          {d.limit && d.used ? (
            <div className="mt-4">
              <SpendingMeter used={d.used} limit={d.limit} />
            </div>
          ) : null}
        </SectionCard>
      </div>

      {live ? (
        <div className="flex flex-wrap gap-2">
          {d.status === "scheduled" ? (
            <Button disabled={!online || pending} onClick={() => run(() => adminAction("activateDelegation", campId, d.id, d.version), { success: "Delegation started" })}>
              Start now
            </Button>
          ) : null}
          <Button variant="outline" disabled={!online || pending} onClick={() => open("tools")}>
            Change tools
          </Button>
          {d.keys.includes("finance.request") ? (
            <Button variant="outline" disabled={!online || pending} onClick={() => open("limit")}>
              Change spending limit
            </Button>
          ) : null}
          <Button variant="outline" disabled={!online || pending} onClick={() => open("expiry")}>
            Change end date
          </Button>
          {!d.parentId ? (
            <Button variant="outline" disabled={!online || pending} onClick={() => open("transfer")}>
              Transfer
            </Button>
          ) : null}
          <ConfirmDialog
            trigger={<Button variant="destructive" disabled={!online || pending}>Revoke</Button>}
            title={`Revoke ${d.person.name}'s ${d.areaLabel} delegation?`}
            description={`Their ${d.areaLabel} tools disappear at once${d.assistants.some((a) => a.status === "active") ? ", and their assistants' delegations end too" : ""}. This can't be undone; appoint them again if needed.`}
            confirmLabel="Revoke delegation"
            tone="destructive"
            requireText={d.person.name}
            onConfirm={async () => (reason.trim() ? !!(await run(() => adminAction("revokeDelegation", campId, d.id, reason.trim(), d.version), { success: "Delegation revoked" })) : false)}
          >
            <TextArea id="rv-reason" label="Reason (they see it)" value={reason} onChange={setReason} />
          </ConfirmDialog>
        </div>
      ) : (
        <ButtonLink href={`${base}/admin/delegations/new?person=${d.person.id}`} variant="outline">
          Appoint {d.person.name} again
        </ButtonLink>
      )}

      {d.assistants.length ? (
        <SectionCard title="Assistants">
          <ul className="divide-y">
            {d.assistants.map((a) => (
              <li key={a.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                <a className="font-medium hover:underline" href={`${base}/admin/delegations/${a.id}`}>
                  {a.name}
                </a>
                <StatusBadge status={delegationStatus[a.status].s} label={delegationStatus[a.status].l} size="sm" />
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-base">History</h2>
          <AuditTimeline entries={d.history.map((h) => ({ id: h.id, actor: h.actor, action: h.action, at: h.at, reason: h.reason, change: h.change ? [{ field: "Change", from: "", to: h.change }] : undefined }))} timeZone={timeZone} />
        </section>
        <section className="space-y-3">
          <h2 className="text-base">Recent activity</h2>
          {d.activity.length ? (
            <ul className="divide-y rounded-card border bg-card">
              {d.activity.map((a) => (
                <li key={a.id} className="px-4 py-3 text-sm">
                  <span className="font-medium">{a.action}</span>
                  {a.target ? `: ${a.target}` : ""}
                  <span className="block text-[13px] text-muted-foreground">
                    {a.actor} · <DateText value={a.at} format="relative" timeZone={timeZone} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing done under this delegation yet.</p>
          )}
        </section>
      </div>

      <ResponsiveDialog
        open={dialog === "tools"}
        onOpenChange={(o) => !o && close()}
        title="Change tools"
        description="Removing a tool takes it away at once. Assistants keep only tools their coordinator still has."
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={pending}>Cancel</Button>
            <Button disabled={pending || !online || !keys.length || !reason.trim()} onClick={() => update({ keys, reason: reason.trim() })}>Save tools</Button>
          </>
        }
      >
        <div className="space-y-3">
          {area?.keys.map((k) => (
            <div key={k} className="flex items-start gap-2">
              <Checkbox id={`t-${k}`} checked={keys.includes(k)} onCheckedChange={(c) => setKeys((x) => (c ? [...x, k] : x.filter((y) => y !== k)))} />
              <Label htmlFor={`t-${k}`} className="flex flex-col items-start gap-0.5 font-normal">
                <span>{functionLabels[k].label}</span>
                <span className="text-[13px] text-muted-foreground">{functionLabels[k].description}</span>
              </Label>
            </div>
          ))}
          <TextArea id="t-reason" label="Reason" value={reason} onChange={setReason} error={errors.reason} />
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={dialog === "limit"}
        onOpenChange={(o) => !o && close()}
        title="Change spending limit"
        description={d.used ? `${formatMoney(d.used)} is already spent. The new limit can't be lower.` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={pending}>Cancel</Button>
            <Button disabled={pending || !online || !reason.trim()} onClick={() => update({ limitMinor: limit ? (parseMoneyInput(limit, currency) ?? 0) : null, reason: reason.trim() })}>Save limit</Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextInput id="l-limit" type="number" label={`Limit (${currency})`} value={limit} onChange={setLimit} error={errors.limitMinor} description="Leave empty to remove spending." />
          <TextArea id="l-reason" label="Reason" value={reason} onChange={setReason} />
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={dialog === "expiry"}
        onOpenChange={(o) => !o && close()}
        title="Change end date"
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={pending}>Cancel</Button>
            <Button disabled={pending || !online || !reason.trim()} onClick={() => update({ expiresOn: expiry || null, reason: reason.trim() })}>Save end date</Button>
          </>
        }
      >
        <div className="space-y-4">
          <DateInput id="x-date" label="Ends on" value={expiry} onChange={setExpiry} error={errors.expiresOn} description="Leave empty for no end date." />
          <TextArea id="x-reason" label="Reason" value={reason} onChange={setReason} />
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={dialog === "transfer"}
        onOpenChange={(o) => !o && close()}
        title={`Transfer ${d.areaLabel}`}
        description={`${d.person.name} loses these tools and the new coordinator gets the same scope and limit. Spending starts again from zero.`}
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={pending}>Cancel</Button>
            <Button
              disabled={pending || !online || !to || !reason.trim()}
              onClick={async () => {
                const next = await run(() => adminAction("transferDelegation", campId, d.id, { toPersonId: to, reason: reason.trim() }, d.version), { success: "Delegation transferred", refresh: false });
                if (next) router.push(`${base}/admin/delegations/${next.id}`);
              }}
            >
              Transfer
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <SelectInput id="tr-to" label="New coordinator" value={to} onChange={setTo} options={people.filter((p) => p.id !== d.person.id).map((p) => ({ value: p.id, label: p.name }))} error={errors.toPersonId} />
          <TextArea id="tr-reason" label="Reason" value={reason} onChange={setReason} />
        </div>
      </ResponsiveDialog>
    </div>
  );
}
