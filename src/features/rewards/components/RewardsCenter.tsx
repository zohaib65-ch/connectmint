"use client";

import Link from "next/link";
import { useState } from "react";
import { AwardIcon, BusIcon, GiftIcon, HandHeartIcon, HistoryIcon, StarIcon, TrophyIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { DatePicker } from "@/components/forms/fields-advanced";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { PlainSelect } from "@/features/bus/components/BusClient";
import type { Problem } from "@/lib/api/problem";
import type { Achievement, CatalogueItem, LedgerEntry, Redemption, RewardBalance, RewardRules } from "@/lib/api/domains/rewards/types";
import { cn } from "@/lib/utils";
import { FilterField } from "../../common/FilterField";
import { FocusRefresh, OnlineOnlyPage, newKey, useAction } from "../../common/client";
import { cancelRedemptionAction, decideRedemptionAction, redeemAction } from "../actions";
import { ledgerTypeOptions, pointsText, redemptionStatus, signedPoints, unavailableText } from "../labels";

type Tab = "redeem" | "history" | "achievements";
type Ctx = { campId: string; base: string; timeZone: string };

const ICONS: Record<string, LucideIcon> = { bus: BusIcon, "heart-handshake": HandHeartIcon, star: StarIcon, users: UsersIcon, award: AwardIcon };

/** RWD-01: balance and redemptions beside tabbed catalogue, history and achievements. */
export function RewardsCenter({
  ctx,
  tab,
  me,
  rules,
  redemptions,
  catalogue,
  ledger,
  achievements,
  toHandle,
  query,
}: {
  ctx: Ctx;
  tab: Tab;
  me: RewardBalance;
  rules: RewardRules;
  redemptions: Redemption[];
  catalogue: { items: CatalogueItem[]; total: number } | null;
  ledger: { items: LedgerEntry[]; total: number } | null;
  achievements: { items: Achievement[] } | null;
  toHandle: Redemption[] | null;
  query: { page: number; pageSize: number; filtered: boolean };
}) {
  const [howTo, setHowTo] = useState(false);
  const href = (t: Tab) => `${ctx.base}/rewards${t === "redeem" ? "" : `?tab=${t}`}`;
  const redemptionCard = redemptions.length ? <RedemptionsCard ctx={ctx} items={redemptions} /> : null;
  return (
    <OnlineOnlyPage title="Rewards need a connection" description="You're offline. Connect to see your points and redeem rewards.">
      <FocusRefresh />
      <OfflineBanner message="You're offline. Connect to see your points and redeem rewards." />
      <div className={mainSideGrid}>
        <div className="flex min-w-0 flex-col gap-4">
          <NavTabs
            label="Rewards"
            scroll
            active={tab}
            tabs={[
              { id: "redeem", label: "Redeem", href: href("redeem") },
              { id: "history", label: "History", href: href("history") },
              { id: "achievements", label: "Achievements", href: href("achievements") },
            ]}
          />
          {tab === "redeem" && catalogue ? (
            <>
              {redemptionCard ? <div className="lg:hidden">{redemptionCard}</div> : null}
              <Catalogue ctx={ctx} items={catalogue.items} balance={me.balance} />
            </>
          ) : null}
          {tab === "history" && ledger ? <History ctx={ctx} ledger={ledger} query={query} onHowTo={() => setHowTo(true)} /> : null}
          {tab === "achievements" && achievements ? <Achievements ctx={ctx} items={achievements.items} /> : null}
        </div>
        <aside className="order-first flex flex-col gap-4 lg:order-none" aria-label="Your points">
          <BalancePanel me={me} onHowTo={() => setHowTo(true)} />
          {toHandle ? <HandleRedemptionsCard ctx={ctx} items={toHandle} /> : null}
          {redemptionCard ? <div className="hidden lg:block">{redemptionCard}</div> : null}
        </aside>
      </div>
      <ResponsiveDialog open={howTo} onOpenChange={setHowTo} title="How to earn points" description="Points are added after the help is verified by a coordinator.">
        {rules.sources.some((s) => s.enabled) ? (
          <ul className="flex flex-col divide-y">
            {rules.sources
              .filter((s) => s.enabled)
              .map((s) => (
                <li key={s.type} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span>{s.label}</span>
                  <span className="font-medium tabular-nums">{pointsText(s.points)}</span>
                </li>
              ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Your camp hasn&apos;t set up any ways to earn points yet.</p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">Each shift or task earns points once, even if it is recorded twice.</p>
      </ResponsiveDialog>
    </OnlineOnlyPage>
  );
}

function BalancePanel({ me, onHowTo }: { me: RewardBalance; onHowTo: () => void }) {
  return (
    <SectionCard
      title="Your points"
      action={
        <Button variant="link" className="min-h-11 px-0" onClick={onHowTo}>
          How to earn
        </Button>
      }
    >
      <p className={cn("font-heading text-4xl font-semibold tabular-nums", me.balance < 0 && "text-destructive")}>{pointsText(me.balance)}</p>
      <div className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
        {me.heldPoints > 0 ? <p className="tabular-nums">{pointsText(me.heldPoints)} held for pending redemptions</p> : null}
        <p className="tabular-nums">Earned in total: {new Intl.NumberFormat("en-GB").format(me.lifetimeEarned)}</p>
      </div>
      {me.balance < 0 ? <p className="mt-2 text-sm">Your balance is below zero because an earlier award was reversed.</p> : null}
    </SectionCard>
  );
}

function RedemptionsCard({ ctx, items }: { ctx: Ctx; items: Redemption[] }) {
  const [cancel, setCancel] = useState<Redemption | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const { exec } = useAction();
  const [key, setKey] = useState("");
  return (
    <SectionCard title="Your redemptions">
      {alert ? (
        <Alert className="mb-3 bg-attention-soft">
          <AlertDescription className="text-foreground">{alert}</AlertDescription>
        </Alert>
      ) : null}
      <ItemGroup className="gap-2">
        {items.map((r) => {
          const s = redemptionStatus[r.status];
          return (
            <Item key={r.id} variant="outline" size="sm" className="flex-wrap">
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full justify-between">
                  <span className="truncate">{r.item.name}</span>
                  <StatusBadge status={s.status} label={s.label} size="sm" />
                </ItemTitle>
                <ItemDescription className="tabular-nums">
                  {pointsText(r.pointsCost)} · <DateText value={r.requestedAt} format="date" timeZone={ctx.timeZone} />
                </ItemDescription>
                {r.status === "declined" && r.reason ? <p className="text-sm">Reason: {r.reason}</p> : null}
                {r.note && r.status !== "declined" ? <p className="text-sm text-muted-foreground">{r.note}</p> : null}
                {r.status === "pending" ? <p className="text-sm text-muted-foreground">Waiting for a camp admin to approve it.</p> : null}
              </ItemContent>
              {r.status === "pending" ? (
                <ItemActions className="w-full">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    onClick={() => {
                      setAlert(null);
                      setKey(newKey());
                      setCancel(r);
                    }}
                  >
                    Cancel redemption
                  </Button>
                </ItemActions>
              ) : null}
            </Item>
          );
        })}
      </ItemGroup>
      {cancel ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setCancel(null)}
          title="Cancel this redemption?"
          description={`${pointsText(cancel.pointsCost)} return to your balance.`}
          confirmLabel="Cancel redemption"
          cancelLabel="Keep it"
          tone="destructive"
          onConfirm={async () => {
            await exec("cancel", () => cancelRedemptionAction({ campId: ctx.campId, redemptionId: cancel.id, version: cancel.version, key }), {
              success: "Redemption cancelled",
              onProblem: (p) => {
                if (p.code !== "already_decided") return false;
                const st = (p.current as { status?: string } | undefined)?.status;
                setAlert(`This redemption was already ${st === "fulfilled" ? "fulfilled" : st === "declined" ? "declined" : (st ?? "decided")}.`);
                return true;
              },
            });
          }}
        />
      ) : null}
    </SectionCard>
  );
}

type Decision = "approve" | "fulfil" | "decline";
const DECISION: Record<Decision, { title: string; confirm: string; toast: string }> = {
  approve: { title: "Approve this redemption?", confirm: "Approve", toast: "Redemption approved" },
  fulfil: { title: "Mark as handed over?", confirm: "Mark fulfilled", toast: "Redemption fulfilled" },
  decline: { title: "Decline this redemption?", confirm: "Decline", toast: "Redemption declined" },
};

/** RWD-02 folded into RWD-01: camp-wide redemptions waiting for a manager (`rewards.manage`). */
function HandleRedemptionsCard({ ctx, items }: { ctx: Ctx; items: Redemption[] }) {
  const [open, setOpen] = useState<{ r: Redemption; d: Decision; key: string } | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { exec } = useAction();
  const start = (r: Redemption, d: Decision) => {
    setReason("");
    setError(null);
    setOpen({ r, d, key: newKey() });
  };
  return (
    <SectionCard title="Redemptions to handle">
      {items.length ? (
        <ItemGroup className="gap-2">
          {items.map((r) => {
            const s = redemptionStatus[r.status];
            return (
              <Item key={r.id} variant="outline" size="sm" className="flex-wrap">
                <ItemContent className="min-w-0">
                  <ItemTitle className="w-full justify-between">
                    <span className="truncate">{r.item.name}</span>
                    <StatusBadge status={s.status} label={s.label} size="sm" />
                  </ItemTitle>
                  <ItemDescription className="tabular-nums">
                    {r.person.name}
                    {r.person.houseNumber ? ` · House ${r.person.houseNumber}` : ""} · {pointsText(r.pointsCost)} · <DateText value={r.requestedAt} format="date" timeZone={ctx.timeZone} />
                  </ItemDescription>
                </ItemContent>
                <ItemActions className="w-full flex-wrap">
                  {r.status === "pending" ? (
                    <Button size="sm" className="min-h-11" onClick={() => start(r, "approve")}>
                      Approve
                    </Button>
                  ) : null}
                  <Button size="sm" variant={r.status === "pending" ? "outline" : "default"} className="min-h-11" onClick={() => start(r, "fulfil")}>
                    Mark fulfilled
                  </Button>
                  <Button size="sm" variant="outline" className="min-h-11" onClick={() => start(r, "decline")}>
                    Decline
                  </Button>
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      ) : (
        <p className="text-sm text-muted-foreground">No redemptions are waiting. New ones show here.</p>
      )}
      {open ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setOpen(null)}
          title={DECISION[open.d].title}
          description={
            open.d === "decline"
              ? `${pointsText(open.r.pointsCost)} return to ${open.r.person.name}'s balance. They see your reason.`
              : `${open.r.item.name} for ${open.r.person.name}. ${open.d === "fulfil" ? "The held points are spent." : "Points stay held until you hand it over."}`
          }
          confirmLabel={DECISION[open.d].confirm}
          tone={open.d === "decline" ? "destructive" : "default"}
          onConfirm={async () => {
            if (open.d === "decline" && (reason.trim().length < 5 || reason.trim().length > 300)) {
              setError("Give a reason of 5 to 300 characters.");
              return false;
            }
            const r = await exec(open.d, () => decideRedemptionAction({ campId: ctx.campId, redemptionId: open.r.id, decision: open.d, reason: open.d === "decline" ? reason.trim() : undefined, version: open.r.version, key: open.key }), {
              success: DECISION[open.d].toast,
              onProblem: (p) => {
                if (p.status !== 422) return false;
                setError(p.errors?.[0]?.message ?? "Check the reason.");
                return true;
              },
            });
            return r.ok;
          }}
        >
          {open.d === "decline" ? (
            <Field data-invalid={Boolean(error)}>
              <FieldLabel htmlFor="rd-reason">Reason</FieldLabel>
              <Textarea id="rd-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: this reward is no longer offered" aria-invalid={Boolean(error)} />
              {error ? <FieldError>{error}</FieldError> : null}
            </Field>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </SectionCard>
  );
}

function Catalogue({ ctx, items, balance }: { ctx: Ctx; items: CatalogueItem[]; balance: number }) {
  const [redeem, setRedeem] = useState<CatalogueItem | null>(null);
  if (!items.length) return <EmptyState icon={GiftIcon} title="Rewards show here" description="Your camp hasn't added any rewards yet." />;
  return (
    <section aria-labelledby="catalogue-heading" className="flex flex-col gap-3">
      <h2 id="catalogue-heading" className="text-base font-semibold text-primary">
        Rewards
      </h2>
      <ItemGroup className="gap-3">
        {items.map((c) => {
          const reason = c.unavailableReason ? unavailableText(c.unavailableReason, c.pointsCost - balance) : null;
          return (
            <Item key={c.id} variant="outline" className="flex-wrap items-start">
              <ItemMedia variant="icon" className="size-12 rounded-control bg-info-soft text-primary">
                <GiftIcon aria-hidden />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="flex-wrap">
                  {c.name}
                  {c.requiresApproval ? <Badge variant="outline">Needs approval</Badge> : null}
                </ItemTitle>
                <ItemDescription>{c.description}</ItemDescription>
                <p className="flex flex-wrap gap-x-3 text-sm tabular-nums">
                  <span className="font-medium">{pointsText(c.pointsCost)}</span>
                  {c.stock !== null && c.stock > 0 ? <span className="text-muted-foreground">{c.stock} left</span> : null}
                  {c.remainingForMe !== null && c.remainingForMe > 0 ? <span className="text-muted-foreground">You can redeem {c.remainingForMe} more</span> : null}
                </p>
                {reason ? <p className="text-sm text-muted-foreground">{reason}</p> : null}
              </ItemContent>
              <ItemActions className="w-full sm:w-auto">
                <Button className="min-h-11 w-full sm:w-auto" disabled={!c.available} onClick={() => setRedeem(c)}>
                  Redeem for {new Intl.NumberFormat("en-GB").format(c.pointsCost)} points
                </Button>
              </ItemActions>
            </Item>
          );
        })}
      </ItemGroup>
      {redeem ? <RedeemDialog ctx={ctx} item={redeem} balance={balance} onClose={() => setRedeem(null)} /> : null}
    </section>
  );
}

const REDEEM_CONFLICT: Record<string, (p: Problem) => string> = {
  insufficient_points: (p) => `You now have ${pointsText((p.current as { balance?: number } | undefined)?.balance ?? 0)}, which isn't enough for this reward.`,
  out_of_stock: () => "This reward just ran out.",
  limit_reached: () => "You've reached the limit for this reward.",
  item_inactive: () => "This reward is no longer offered.",
};

function RedeemDialog({ ctx, item, balance, onClose }: { ctx: Ctx; item: CatalogueItem; balance: number; onClose: () => void }) {
  const { exec } = useAction();
  const [key] = useState(newKey);
  const [cost, setCost] = useState(item.pointsCost);
  const [alert, setAlert] = useState<{ text: string; tone: "attention" | "destructive" } | null>(null);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Redeem ${item.name}?`}
      description={`This uses ${pointsText(cost)}. Your balance will be ${pointsText(balance - cost)}.`}
      confirmLabel="Redeem reward"
      onConfirm={async () => {
        setAlert(null);
        const r = await exec("redeem", () => redeemAction({ campId: ctx.campId, itemId: item.id, expectedCost: cost, key }), {
          success: (d) => (d.redemption.status === "pending" ? "Redemption requested" : "Reward redeemed"),
          onProblem: (p) => {
            if (p.code === "price_changed") {
              const next = (p.current as { pointsCost?: number } | undefined)?.pointsCost ?? cost;
              setCost(next);
              setAlert({ text: `The cost changed to ${pointsText(next)}. Check and confirm again.`, tone: "attention" });
              return true;
            }
            if (REDEEM_CONFLICT[p.code]) {
              setAlert({ text: REDEEM_CONFLICT[p.code]!(p), tone: "attention" });
              return true;
            }
            if (p.status >= 500 || p.status === 0) {
              setAlert({ text: "We couldn't confirm your redemption. No points were used yet. Try again.", tone: "destructive" });
              return true;
            }
            return false;
          },
        });
        return r.ok;
      }}
    >
      {item.requiresApproval ? <p className="text-sm text-muted-foreground">A camp admin approves this reward before it&apos;s handed over. If it&apos;s declined, your points come back.</p> : null}
      {alert ? (
        <Alert variant={alert.tone === "destructive" ? "destructive" : "default"} className={alert.tone === "destructive" ? "bg-destructive-soft" : "bg-attention-soft"}>
          <AlertDescription className="text-foreground">{alert.text}</AlertDescription>
        </Alert>
      ) : null}
    </ConfirmDialog>
  );
}

function History({ ctx, ledger, query, onHowTo }: { ctx: Ctx; ledger: { items: LedgerEntry[]; total: number }; query: { page: number; pageSize: number; filtered: boolean }; onHowTo: () => void }) {
  const byId = new Map(ledger.items.map((e) => [e.id, e]));
  const description = (e: LedgerEntry) => (e.source.href ? <Link href={e.source.href} className="font-medium underline-offset-4 hover:underline">{e.source.label}</Link> : <span className="font-medium">{e.source.label}</span>);
  const status = (e: LedgerEntry) => {
    if (e.reversedByEntryId) return <StatusBadge status="corrected" label="Reversed" size="sm" />;
    if (e.reversesEntryId) {
      const target = byId.get(e.reversesEntryId);
      return <span className="text-sm text-muted-foreground">Reversal of {target ? <DateText value={target.occurredAt} format="date" timeZone={ctx.timeZone} /> : "an earlier"} entry</span>;
    }
    return null;
  };
  const columns: DataColumn<LedgerEntry>[] = [
    { id: "date", header: "Date", cell: (e) => <DateText value={e.occurredAt} format="date" timeZone={ctx.timeZone} /> },
    {
      id: "description",
      header: "Description",
      cell: (e) => (
        <div className="flex flex-col gap-0.5">
          {description(e)}
          {e.reason ? <span className="text-sm text-muted-foreground">{e.reason}</span> : null}
        </div>
      ),
    },
    { id: "points", header: "Points", align: "end", cell: (e) => <span className={cn("font-medium tabular-nums", e.points > 0 ? "text-success" : "")}>{signedPoints(e.points)}</span> },
    { id: "balance", header: "Balance after", align: "end", hideOnMobile: true, cell: (e) => <span className="tabular-nums">{new Intl.NumberFormat("en-GB").format(e.balanceAfter)}</span> },
    { id: "status", header: "Status", cell: status, hideOnMobile: true },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <FilterSheet keys={["type", "from", "to"]} title="Filter history" validate={(d) => (d.from && d.to && d.to < d.from ? { to: "Pick an end date on or after the start date." } : ({} as Record<string, string>))}>
          {(d, set, errors) => (
            <>
              <PlainSelect id="rh-type" label="Type" value={d.type ?? ""} onChange={(v) => set("type", v)} options={ledgerTypeOptions} placeholder="Any type" />
              <FilterField id="rh-from" label="From">
                <DatePicker id="rh-from" value={d.from} onChange={(v) => set("from", v)} clearable />
              </FilterField>
              <FilterField id="rh-to" label="To" error={errors.to}>
                <DatePicker id="rh-to" value={d.to} onChange={(v) => set("to", v)} clearable />
              </FilterField>
            </>
          )}
        </FilterSheet>
      </div>
      <DataTable
        caption="Points history"
        columns={columns}
        rows={ledger.items}
        getRowId={(e) => e.id}
        page={query.page}
        pageSize={query.pageSize}
        total={ledger.total}
        mobileRow={(e) => (
          <div className="flex w-full items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              {description(e)}
              <span className="text-sm text-muted-foreground">
                <DateText value={e.occurredAt} format="date" timeZone={ctx.timeZone} />
              </span>
              {status(e)}
            </div>
            <span className={cn("shrink-0 font-medium tabular-nums", e.points > 0 ? "text-success" : "")}>{signedPoints(e.points)}</span>
          </div>
        )}
        empty={
          query.filtered ? (
            <EmptyState icon={HistoryIcon} title="No entries match these filters" description="Change or clear the filters." />
          ) : (
            <EmptyState
              icon={HistoryIcon}
              title="Your points history shows here"
              description="You haven't earned points yet. Volunteer for a bus shift or a camp event to start."
              action={
                <Button variant="outline" onClick={onHowTo}>
                  How to earn
                </Button>
              }
            />
          )
        }
      />
    </div>
  );
}

function Achievements({ ctx, items }: { ctx: Ctx; items: Achievement[] }) {
  if (!items.length) return <EmptyState icon={TrophyIcon} title="Achievements show here" description="Achievements show here as you help around camp. None are set up yet." />;
  const sorted = [...items.filter((a) => a.earnedAt).sort((a, b) => b.earnedAt!.localeCompare(a.earnedAt!)), ...items.filter((a) => !a.earnedAt)];
  return (
    <ItemGroup className="gap-3">
      {sorted.map((a) => {
        const Icon = ICONS[a.icon] ?? AwardIcon;
        return (
          <Item key={a.id} variant="outline">
            <ItemMedia variant="icon" className={cn("size-11 rounded-full", a.earnedAt ? "bg-success-soft text-success" : "bg-muted text-muted-foreground")}>
              <Icon aria-hidden />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle>{a.name}</ItemTitle>
              <ItemDescription>{a.description}</ItemDescription>
              {a.earnedAt ? (
                <p className="text-sm">
                  Earned <DateText value={a.earnedAt} format="date" timeZone={ctx.timeZone} />
                </p>
              ) : a.progress ? (
                <div className="flex items-center gap-3">
                  <Progress value={(a.progress.current / a.progress.target) * 100} className="max-w-60 flex-1" aria-label={`${a.name} progress`} />
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {a.progress.current} of {a.progress.target}
                  </span>
                </div>
              ) : null}
            </ItemContent>
          </Item>
        );
      })}
    </ItemGroup>
  );
}
