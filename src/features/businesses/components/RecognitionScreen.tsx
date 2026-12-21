"use client";

// Recognition and rewards: anyone on the team thanks colleagues against a company value, with points from a monthly
// allowance; points buy rewards a manager approves. Every point in or out is in the person's history.

import { useState } from "react";
import { AwardIcon, GiftIcon, HeartHandshakeIcon, TrophyIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { SelectInput, TextArea, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { formatInZone } from "@/lib/format/date";
import type { Business, RecognitionBoard } from "@/lib/api/domains/businesses/types";
import { decideRedemptionAction, giveRecognitionAction, redeemRewardAction } from "../actions";
import { can, redemptionBadge } from "../labels";

export type RecognitionTab = "feed" | "rewards" | "history";

export function RecognitionScreen({ business: b, board: r, tab, giving }: { business: Business; board: RecognitionBoard; tab: RecognitionTab; giving: boolean }) {
  const base = `/business/${b.slug}/team/recognition`;
  const [open, setOpen] = useState(giving && r.people.length > 0);
  const me = r.me;
  const left = me ? me.allowance - me.givenThisMonth : 0;
  const toDecide = r.redemptions.filter((x) => x.status === "requested" && x.memberId !== b.viewer.memberId);
  return (
    <div className="space-y-6">
      <StatGroup
        label="Your points"
        stats={[
          { label: "Your points", value: me?.points ?? 0, hint: "Spend them on rewards", href: `${base}?tab=rewards` },
          { label: "Left to give this month", value: left, hint: `Of ${me?.allowance ?? 0}`, href: `${base}?give=1` },
          { label: "Recognitions this month", value: r.leaderboard.reduce((n, x) => n + x.recognitions, 0), hint: `${r.leaderboard.length} people thanked`, href: base },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <NavTabs
          label="Recognition"
          active={tab}
          scroll
          tabs={[
            { id: "feed", label: "Recognition", href: base },
            { id: "rewards", label: "Rewards", href: `${base}?tab=rewards`, count: can(b, "team.manage") ? toDecide.length || undefined : undefined },
            { id: "history", label: "My points", href: `${base}?tab=history` },
          ]}
        />
        <Button onClick={() => setOpen(true)} disabled={!r.people.length}>
          <HeartHandshakeIcon aria-hidden />
          Recognise someone
        </Button>
      </div>
      {tab === "rewards" ? <Rewards business={b} board={r} /> : tab === "history" ? <History business={b} board={r} /> : <Feed business={b} board={r} onGive={() => setOpen(true)} />}
      {open ? <GiveDialog business={b} board={r} left={left} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function Feed({ business: b, board: r, onGive }: { business: Business; board: RecognitionBoard; onGive: () => void }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div>
        {r.feed.length ? (
          <ul className="space-y-3">
            {r.feed.map((x) => (
              <li key={x.id} className="rounded-card border bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <InitialsAvatar name={x.from.name} size={32} />
                  <span className="text-sm">
                    <span className="font-medium">{x.from.name}</span> recognised <span className="font-medium">{x.to.map((t) => t.name).join(", ")}</span>
                  </span>
                  <Badge variant="secondary" className="ml-auto">
                    <AwardIcon aria-hidden />
                    {x.value}
                  </Badge>
                </div>
                <p className="mt-2 whitespace-pre-line">{x.message}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatInZone(x.at, "datetime", b.timeZone)}
                  {x.points ? ` · ${x.points} points${x.to.length > 1 ? " each" : ""}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={HeartHandshakeIcon} title="No recognition yet" description="Be the first to thank a colleague for something they did well." action={<Button onClick={onGive}>Recognise someone</Button>} />
        )}
      </div>
      <SectionCard title="This month">
        {r.leaderboard.length ? (
          <ol className="space-y-2">
            {r.leaderboard.slice(0, 8).map((x, i) => (
              <li key={x.memberId} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-right tabular text-muted-foreground">{i + 1}</span>
                {i === 0 ? <TrophyIcon aria-hidden className="size-4 text-primary" /> : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{x.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{x.recognitions} recognition{x.recognitions === 1 ? "" : "s"}</span>
                </span>
                <span className="tabular font-medium">{x.received} pts</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">Nobody has been recognised this month yet.</p>
        )}
      </SectionCard>
    </div>
  );
}

function GiveDialog({ business: b, board: r, left, onClose }: { business: Business; board: RecognitionBoard; left: number; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [to, setTo] = useState<string[]>([]);
  const [value, setValue] = useState(r.values[0] ?? "");
  const [message, setMessage] = useState("");
  const [points, setPoints] = useState("10");
  const n = /^\d+$/.test(points) ? Number(points) : NaN;
  const cost = Number.isNaN(n) ? 0 : n * Math.max(1, to.length);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Recognise someone"
      description={`Everyone in ${b.name} sees it. You have ${left} point${left === 1 ? "" : "s"} left to give this month.`}
      footer={
        <SubmitButton
          pending={pending}
          disabled={!to.length}
          onClick={async () => {
            const res = await run(() => giveRecognitionAction(b.id, { toIds: to, value, message, points: Number.isNaN(n) ? -1 : n }, key), { success: "Recognition posted" });
            if (res) onClose();
          }}
        >
          Post{cost ? ` (${cost} points)` : ""}
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="text-sm font-medium">Who</legend>
          {errors.toIds ? <p className="text-sm text-destructive" role="alert">{errors.toIds}</p> : null}
          <ul className="mt-2 grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">
            {r.people.map((p) => (
              <li key={p.id} className="flex min-h-11 items-center gap-2">
                <Checkbox id={`rg-${p.id}`} checked={to.includes(p.id)} onCheckedChange={(v) => setTo(v ? [...to, p.id] : to.filter((x) => x !== p.id))} />
                <Label htmlFor={`rg-${p.id}`} className="font-normal">{p.name}</Label>
              </li>
            ))}
          </ul>
        </fieldset>
        <SelectInput id="rg-value" label="Value" value={value} onChange={setValue} options={r.values.map((v) => ({ value: v, label: v }))} error={errors.value} />
        <TextArea id="rg-msg" label="What did they do?" value={message} onChange={setMessage} error={errors.message} maxLength={500} />
        <TextInput id="rg-pts" label={`Points${to.length > 1 ? " each" : ""} (0–50)`} type="number" value={points} onChange={setPoints} error={errors.points} />
      </div>
    </ResponsiveDialog>
  );
}

function Rewards({ business: b, board: r }: { business: Business; board: RecognitionBoard }) {
  const { run, pending } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  const pts = r.me?.points ?? 0;
  const toDecide = r.redemptions.filter((x) => x.status === "requested" && x.memberId !== b.viewer.memberId);
  return (
    <div className="space-y-6">
      {can(b, "team.manage") && toDecide.length ? (
        <SectionCard title="Waiting for your approval">
          <ul className="divide-y">
            {toDecide.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="block font-medium">{x.memberName}: {x.reward}</span>
                  <span className="block text-sm text-muted-foreground">{x.points} points · asked {fmtDate(x.at.slice(0, 10), "dayMonth")}</span>
                </span>
                <span className="flex gap-2">
                  <SubmitButton size="sm" pending={pending && busy === `${x.id}a`} disabled={pending} onClick={async () => { setBusy(`${x.id}a`); await run(() => decideRedemptionAction(b.id, x.id, "approved", x.version), { success: "Reward approved" }); setBusy(null); }}>
                    Approve
                  </SubmitButton>
                  <SubmitButton size="sm" variant="outline" pending={pending && busy === `${x.id}d`} disabled={pending} onClick={async () => { setBusy(`${x.id}d`); await run(() => decideRedemptionAction(b.id, x.id, "declined", x.version), { success: "Declined; the points are back" }); setBusy(null); }}>
                    Decline
                  </SubmitButton>
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
      {r.rewards.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {r.rewards.map((w) => (
            <li key={w.id} className="flex flex-col gap-3 rounded-card border bg-card p-4">
              <GiftIcon aria-hidden className="size-5 text-primary" />
              <span className="font-medium">{w.name}</span>
              <span className="text-sm text-muted-foreground">{w.points} points</span>
              <ConfirmDialog
                trigger={
                  <Button variant="outline" disabled={pts < w.points} className="mt-auto">
                    {pts < w.points ? `${w.points - pts} more points` : "Redeem"}
                  </Button>
                }
                title={`Redeem ${w.name}?`}
                description={`Uses ${w.points} of your ${pts} points. A manager approves it; if they decline, you get the points back.`}
                confirmLabel="Redeem"
                onConfirm={async () => Boolean(await run(() => redeemRewardAction(b.id, w.id, newKey()), { success: "Sent for approval" }))}
              />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={GiftIcon} title="No rewards set up" description="The owner hasn't added rewards yet. Points still count." />
      )}
      {r.redemptions.filter((x) => x.memberId === b.viewer.memberId).length ? (
        <SectionCard title="Your requests">
          <ul className="divide-y">
            {r.redemptions.filter((x) => x.memberId === b.viewer.memberId).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>{x.reward} · {x.points} points</span>
                <StatusBadge size="sm" {...redemptionBadge[x.status]} />
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  );
}

function History({ business: b, board: r }: { business: Business; board: RecognitionBoard }) {
  const h = r.me?.history ?? [];
  if (!h.length) return <EmptyState icon={AwardIcon} title="No points yet" description="Points you're given and rewards you redeem show here." />;
  return (
    <SectionCard title={`${r.me?.points ?? 0} points`}>
      <ul className="divide-y">
        {h.map((x, i) => (
          <li key={i} className="flex items-center justify-between gap-2 py-2 text-sm">
            <span>
              <span className="block">{x.label}</span>
              <span className="block text-muted-foreground">{formatInZone(x.at, "date", b.timeZone)}</span>
            </span>
            <span className={x.points < 0 ? "tabular text-destructive" : "tabular text-success"}>{x.points > 0 ? "+" : ""}{x.points}</span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
