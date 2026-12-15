"use client";

// M3 Batch 3 rewards and bonuses (staff.manage): reward rules with points (perfect attendance, tasks completed, or given
// by hand), people who meet a rule now (a manager decides; nothing is automatic), bonuses that a manager with the
// payroll permission approves and that then join the open pay period, and the points table. Recognition itself is the
// HomeConnect Recognition screen (its own tab), so a reward shows in the staff member's workspace too.

import { AwardIcon, CheckIcon, GiftIcon, PencilIcon, PlusIcon, TrophyIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { SelectInput, TextArea, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate, fmtMoney } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import type { Bonus, RewardCandidate, RewardRule, RewardRuleKind, RewardsOverview } from "@/lib/api/domains/household-ops/types";
import { decideBonusAction, giveAwardAction, requestBonusAction, saveRewardRuleAction } from "../actions";
import { bonusBadge, fromMinor, rewardKindLabel, toMinor } from "../labels";

type Ctx = { householdId: string; currency: string; payrollHref?: string };
export type RewardsTab = "overview" | "bonuses" | "rules";

export function RewardsScreen({ ctx, data, tab }: { ctx: Ctx; data: RewardsOverview; tab: RewardsTab }) {
  const online = useOnline();
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing rewards as they were when you last loaded them. Changes need a connection." /> : null}
      {tab === "overview" ? <OverviewTab ctx={ctx} data={data} /> : null}
      {tab === "bonuses" ? <BonusesTab ctx={ctx} data={data} /> : null}
      {tab === "rules" ? <RulesTab ctx={ctx} data={data} /> : null}
    </div>
  );
}

// ---- Overview -----------------------------------------------------------------------------------------------------

function OverviewTab({ ctx, data }: { ctx: Ctx; data: RewardsOverview }) {
  const online = useOnline();
  const [giving, setGiving] = useState<{ ruleId?: string; staffId?: string } | null>(null);
  const pending = data.bonuses.filter((b) => b.status === "pending").length;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">Rewards add points and say thank you in the staff member’s workspace. A reward with a bonus asks for approval before it reaches payroll.</p>
        <Button disabled={!online || !data.rules.some((r) => r.active)} onClick={() => setGiving({})}>
          <AwardIcon aria-hidden /> Give a reward
        </Button>
      </div>
      {pending ? (
        <Alert>
          <GiftIcon aria-hidden />
          <AlertDescription>
            {pending} bonus{pending === 1 ? "" : "es"} waiting for approval. See the Bonuses tab.
          </AlertDescription>
        </Alert>
      ) : null}
      <SectionCard title="Ready to reward">
        {data.candidates.length ? (
          <ItemGroup className="gap-2">
            {data.candidates.map((c: RewardCandidate) => (
              <Item key={`${c.rule.id}~${c.staff.id}`} variant="outline" className="flex-wrap">
                <ItemContent>
                  <ItemTitle>
                    {c.staff.name} · {c.rule.name}
                  </ItemTitle>
                  <ItemDescription>
                    {c.reason} {c.points} points{c.bonus ? ` and a ${fmtMoney(c.bonus)} bonus (needs approval)` : ""}.
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button size="sm" disabled={!online} onClick={() => setGiving({ ruleId: c.rule.id, staffId: c.staff.id })}>
                    Reward
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <EmptyState icon={TrophyIcon} title="No one to review right now" description="We check attendance and completed tasks against your reward rules. You can still give a reward by hand." className="border-0" />
        )}
      </SectionCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Points">
          <DataTable
            bare
            rows={data.points}
            getRowId={(p) => p.staff.id}
            caption="Points by staff member"
            empty={<EmptyState icon={TrophyIcon} title="No points yet" description="Points appear when you give a reward." className="border-0" />}
            columns={[
              { id: "staff", header: "Staff", cell: (p) => <span className="font-medium">{p.staff.name}</span> },
              { id: "awards", header: "Rewards", align: "end", cell: (p) => <span className="tabular">{p.awards}</span> },
              { id: "points", header: "Points", align: "end", cell: (p) => <span className="font-semibold tabular">{p.points}</span> },
            ]}
          />
        </SectionCard>
        <SectionCard title="Recent rewards">
          {data.awards.length ? (
            <ItemGroup className="gap-2">
              {data.awards.slice(0, 6).map((a) => (
                <Item key={a.id} variant="muted" size="sm">
                  <ItemContent>
                    <ItemTitle>
                      {a.staff.name} · {a.rule?.name ?? "Reward"}
                    </ItemTitle>
                    <ItemDescription>
                      {a.points} points · {fmtDate(a.at.slice(0, 10))} · by {a.by}
                      {a.note ? ` · “${a.note}”` : ""}
                    </ItemDescription>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <p className="text-sm text-muted-foreground">No rewards given yet.</p>
          )}
        </SectionCard>
      </div>
      {giving ? <GiveDialog ctx={ctx} data={data} initial={giving} onClose={() => setGiving(null)} /> : null}
    </div>
  );
}

function GiveDialog({ ctx, data, initial, onClose }: { ctx: Ctx; data: RewardsOverview; initial: { ruleId?: string; staffId?: string }; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const active = data.rules.filter((r) => r.active);
  const [ruleId, setRuleId] = useState(initial.ruleId ?? active[0]?.id ?? "");
  const [staffId, setStaffId] = useState(initial.staffId ?? data.staff[0]?.id ?? "");
  const [note, setNote] = useState("");
  const rule = data.rules.find((r) => r.id === ruleId);
  const submit = async () => {
    const r = await run(() => giveAwardAction(ctx.householdId, { ruleId, staffId, note: note || undefined }, key), { success: rule?.bonus ? "Reward given. The bonus is waiting for approval." : "Reward given" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Give a reward"
      description={rule ? `${rule.points} points${rule.bonus ? ` and a ${fmtMoney(rule.bonus)} bonus, which a manager with payroll access approves before it’s paid` : ""}. They see your note in their workspace.` : undefined}
      footer={
        <SubmitButton pending={pending} onClick={submit} disabled={!ruleId || !staffId}>
          Give reward
        </SubmitButton>
      }
    >
      <div className="grid gap-4">
        <SelectInput id="aw-rule" label="Reward" value={ruleId} onChange={setRuleId} options={active.map((r) => ({ value: r.id, label: r.name }))} error={errors.ruleId} />
        <SelectInput id="aw-staff" label="Staff member" value={staffId} onChange={setStaffId} options={data.staff.map((s) => ({ value: s.id, label: s.name }))} error={errors.staffId} />
        <TextArea id="aw-note" label="Note (optional)" value={note} onChange={setNote} maxLength={300} error={errors.note} description="A thank-you in your own words." />
      </div>
    </ResponsiveDialog>
  );
}

// ---- Bonuses ------------------------------------------------------------------------------------------------------

function BonusesTab({ ctx, data }: { ctx: Ctx; data: RewardsOverview }) {
  const online = useOnline();
  const decide = useAdminWrite();
  const [requesting, setRequesting] = useState(false);
  const [declining, setDeclining] = useState<Bonus | null>(null);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          Approved bonuses join the open pay period{ctx.payrollHref ? " in Payroll" : ""}.{data.canApprove ? "" : " Approving needs the payroll permission; ask the household owner."}
        </p>
        <Button disabled={!online || !data.staff.length} onClick={() => setRequesting(true)}>
          <PlusIcon aria-hidden /> Propose a bonus
        </Button>
      </div>
      <DataTable
        rows={data.bonuses}
        getRowId={(b) => b.id}
        caption="Bonuses"
        empty={<EmptyState icon={GiftIcon} title="No bonuses yet" description="Propose a one-off bonus, or give a reward that includes one." className="border-0" />}
        columns={[
          { id: "staff", header: "Staff", cell: (b) => <span className="font-medium">{b.staff.name}</span> },
          { id: "reason", header: "For", cell: (b) => <span className="grid"><span>{b.reason}</span>{b.declineReason ? <span className="text-xs text-muted-foreground">Declined: {b.declineReason}</span> : null}</span> },
          { id: "amount", header: "Amount", align: "end", cell: (b) => <span className="tabular">{fmtMoney(b.amount)}</span> },
          { id: "status", header: "Status", cell: (b) => <StatusBadge size="sm" {...bonusBadge[b.status]} /> },
          {
            id: "meta",
            header: "Details",
            hideOnMobile: true,
            cell: (b) => (
              <span className="text-xs text-muted-foreground">
                Proposed by {b.requestedBy} on {fmtDate(b.requestedOn)}
                {b.decidedBy ? ` · ${b.status === "approved" ? "approved" : "declined"} by ${b.decidedBy}` : ""}
                {b.status === "approved" ? (b.payPeriod ? ` · paid with ${b.payPeriod.name}` : " · joins the next pay period") : ""}
              </span>
            ),
          },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (b) =>
              b.status === "pending" && data.canApprove ? (
                <span className="flex justify-end gap-1">
                  <Button size="sm" className="min-h-11" disabled={!online || decide.pending} onClick={() => void decide.run(() => decideBonusAction(ctx.householdId, b.id, "approve", undefined, b.version), { success: "Bonus approved. It joins the open pay period." })}>
                    <CheckIcon aria-hidden /> Approve
                  </Button>
                  <Button size="sm" variant="outline" className="min-h-11" disabled={!online} onClick={() => setDeclining(b)}>
                    <XIcon aria-hidden /> Decline
                  </Button>
                </span>
              ) : null,
          },
        ]}
      />
      {requesting ? <BonusDialog ctx={ctx} data={data} onClose={() => setRequesting(false)} /> : null}
      {declining ? <DeclineDialog ctx={ctx} bonus={declining} onClose={() => setDeclining(null)} /> : null}
    </div>
  );
}

function BonusDialog({ ctx, data, onClose }: { ctx: Ctx; data: RewardsOverview; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [staffId, setStaffId] = useState(data.staff[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const submit = async () => {
    const minor = toMinor(amount);
    if (!minor) {
      setLocal("Enter an amount above zero.");
      return;
    }
    setLocal(null);
    const r = await run(() => requestBonusAction(ctx.householdId, { staffId, amountMinor: minor, reason }, key), { success: "Bonus proposed" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Propose a bonus"
      description="It waits for approval by a manager with the payroll permission, then joins the open pay period."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Propose bonus
        </SubmitButton>
      }
    >
      <div className="grid gap-4">
        <SelectInput id="bn-staff" label="Staff member" value={staffId} onChange={setStaffId} options={data.staff.map((s) => ({ value: s.id, label: s.name }))} error={errors.staffId} />
        <TextInput id="bn-amount" label={`Amount (${ctx.currency})`} type="number" value={amount} onChange={setAmount} error={local ?? errors.amountMinor} />
        <TextArea id="bn-reason" label="What it’s for" value={reason} onChange={setReason} maxLength={160} error={errors.reason} />
      </div>
    </ResponsiveDialog>
  );
}

function DeclineDialog({ ctx, bonus, onClose }: { ctx: Ctx; bonus: Bonus; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [reason, setReason] = useState("");
  const submit = async () => {
    const r = await run(() => decideBonusAction(ctx.householdId, bonus.id, "decline", reason || undefined, bonus.version), { success: "Bonus declined" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Decline ${fmtMoney(bonus.amount)} for ${bonus.staff.name.split(" ")[0]}?`}
      description="The person who proposed it sees your reason. The reward and its points stay."
      footer={
        <SubmitButton pending={pending} variant="destructive" onClick={submit}>
          Decline bonus
        </SubmitButton>
      }
    >
      <TextArea id="bn-decline" label="Reason (optional)" value={reason} onChange={setReason} maxLength={200} error={errors.reason} />
    </ResponsiveDialog>
  );
}

// ---- Rules --------------------------------------------------------------------------------------------------------

function ruleText(r: RewardRule) {
  const what = r.kind === "perfect_attendance" ? `On time every scheduled day for ${r.periodDays} days` : r.kind === "tasks_completed" ? `${r.threshold} tasks completed in ${r.periodDays} days` : "Given by hand";
  return `${what} · ${r.points} points${r.bonus ? ` · ${fmtMoney(r.bonus)} bonus` : ""}`;
}

function RulesTab({ ctx, data }: { ctx: Ctx; data: RewardsOverview }) {
  const online = useOnline();
  const [editing, setEditing] = useState<RewardRule | "new" | null>(null);
  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <Button disabled={!online} onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden /> New reward
        </Button>
      </div>
      {data.rules.length ? (
        <ItemGroup className="gap-2">
          {data.rules.map((r) => (
            <Item key={r.id} variant="outline" className="flex-wrap">
              <ItemContent>
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  {r.name}
                  <Badge variant="outline">{rewardKindLabel[r.kind]}</Badge>
                  {r.active ? null : <StatusBadge size="sm" status="inactive" label="Paused" />}
                </ItemTitle>
                <ItemDescription>{ruleText(r)}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button size="sm" variant="outline" disabled={!online} onClick={() => setEditing(r)}>
                  <PencilIcon aria-hidden /> Edit
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      ) : (
        <EmptyState icon={AwardIcon} title="No rewards set up" description="Create rewards like perfect attendance or tasks completed. You decide who gets each one." action={<Button disabled={!online} onClick={() => setEditing("new")}>New reward</Button>} />
      )}
      {editing ? <RuleDialog ctx={ctx} rule={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function RuleDialog({ ctx, rule, onClose }: { ctx: Ctx; rule?: RewardRule; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [name, setName] = useState(rule?.name ?? "");
  const [kind, setKind] = useState<RewardRuleKind>(rule?.kind ?? "perfect_attendance");
  const [threshold, setThreshold] = useState(String(rule?.threshold ?? 10));
  const [periodDays, setPeriodDays] = useState(String(rule?.periodDays ?? 30));
  const [points, setPoints] = useState(String(rule?.points ?? 25));
  const [bonus, setBonus] = useState(fromMinor(rule?.bonus?.amountMinor));
  const [active, setActive] = useState(rule?.active ?? true);
  const [local, setLocal] = useState<string | null>(null);
  const submit = async () => {
    const minor = bonus.trim() ? toMinor(bonus) : undefined;
    if (minor === null) {
      setLocal("Enter an amount, or leave it empty for no bonus.");
      return;
    }
    setLocal(null);
    const input = { name, kind, threshold: kind === "tasks_completed" ? Number(threshold) : undefined, periodDays: Number(periodDays), points: Number(points), bonusMinor: minor || undefined, active };
    const r = await run(() => saveRewardRuleAction(ctx.householdId, rule?.id ?? null, input, rule?.version ?? null, key), { success: rule ? "Reward saved" : "Reward added" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={rule ? `Edit ${rule.name}` : "New reward"}
      description="We show who meets it. You decide who gets it."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          {rule ? "Save reward" : "Add reward"}
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextInput id="rr-name" label="Name" value={name} onChange={setName} maxLength={60} error={errors.name} placeholder="For example, Perfect attendance" />
        </div>
        <SelectInput id="rr-kind" label="Earned by" value={kind} onChange={(v) => setKind(v as RewardRuleKind)} options={Object.entries(rewardKindLabel).map(([value, label]) => ({ value, label }))} error={errors.kind} />
        <TextInput id="rr-days" label="Over the last (days)" type="number" value={periodDays} onChange={setPeriodDays} error={errors.periodDays} />
        {kind === "tasks_completed" ? <TextInput id="rr-threshold" label="Tasks completed" type="number" value={threshold} onChange={setThreshold} error={errors.threshold} /> : null}
        <TextInput id="rr-points" label="Points" type="number" value={points} onChange={setPoints} error={errors.points} />
        <TextInput id="rr-bonus" label={`Bonus (${ctx.currency}, optional)`} type="number" value={bonus} onChange={setBonus} error={local ?? errors.bonusMinor} description="Needs approval before it’s paid." />
        <SelectInput id="rr-active" label="Status" value={active ? "on" : "off"} onChange={(v) => setActive(v === "on")} options={[{ value: "on", label: "On" }, { value: "off", label: "Paused" }]} />
      </div>
    </ResponsiveDialog>
  );
}
