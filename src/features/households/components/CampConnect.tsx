"use client";

// M3 Batch 4 authorized CampConnect integration. A camp resident who runs this household connects it to their camp
// account and approves, item by item, what the camp's calendar may show. "What is shared" lists exactly that, beside
// what can never be shared; the preview is the camp's view, built from the approved items only. The coordination tab
// is the resident's own planning view (staff schedules beside community events) and stays private to the household.

import { useState } from "react";
import { AlertTriangleIcon, CalendarDaysIcon, CheckIcon, EyeIcon, Link2Icon, LockIcon, UnlinkIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { SelectInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import type { CampLink, CampShareKey, Coordination } from "@/lib/api/domains/camp-link/types";
import { connectCampAction, disconnectCampAction, setCampSharesAction } from "../actions";
import { CAMP_SHARE_KEYS, campShareLabel, NEVER_SHARED } from "../labels";

type Ctx = { householdId: string; householdName: string };

function ShareChoices({ value, onChange, disabled }: { value: CampShareKey[]; onChange: (v: CampShareKey[]) => void; disabled?: boolean }) {
  const toggle = (k: CampShareKey, on: boolean) => {
    let next = on ? [...value, k] : value.filter((x) => x !== k);
    // Names and leave sit on the working times: turning times off turns them off too.
    if (k === "staff_schedule_times" && !on) next = [];
    onChange(CAMP_SHARE_KEYS.filter((x) => next.includes(x)));
  };
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Calendar items the camp may show</legend>
      {CAMP_SHARE_KEYS.map((k) => {
        const needsTimes = k !== "staff_schedule_times" && !value.includes("staff_schedule_times");
        return (
          <label key={k} className={`flex min-h-11 items-start gap-3 rounded-lg border p-3 ${needsTimes ? "opacity-60" : ""}`}>
            <Checkbox className="mt-0.5" checked={value.includes(k)} disabled={disabled || needsTimes} onCheckedChange={(v) => toggle(k, Boolean(v))} />
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">{campShareLabel[k].title}</span>
              <span className="text-sm text-muted-foreground">
                {campShareLabel[k].description}
                {needsTimes ? " Turn on working times first." : ""}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

function NeverShared() {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">Never shared, whatever you approve</p>
      <ul className="grid gap-1.5 text-sm text-muted-foreground">
        {NEVER_SHARED.map((n) => (
          <li key={n} className="flex items-start gap-2">
            <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CampLinkScreen({ ctx, link }: { ctx: Ctx; link: CampLink }) {
  const online = useOnline();
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Changes to sharing need a connection." /> : null}
      {link.connection ? <Connected ctx={ctx} link={link} /> : <NotConnected ctx={ctx} link={link} />}
    </div>
  );
}

function NotConnected({ ctx, link }: { ctx: Ctx; link: CampLink }) {
  const online = useOnline();
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [campId, setCampId] = useState(link.eligibleCamps[0]?.campId ?? "");
  const [shares, setShares] = useState<CampShareKey[]>([]);
  if (!link.eligibleCamps.length)
    return (
      <EmptyState
        icon={Link2Icon}
        title="No camp account to connect"
        description="CampConnect links this household to a CollabMint camp where you live, so you can plan staff around community events. Your account isn’t a resident of a camp."
      />
    );
  if (!link.canManage)
    return <EmptyState icon={LockIcon} title="Not connected" description="Only the household owner who lives in the camp can connect this household and choose what’s shared." />;
  const camp = link.eligibleCamps.find((c) => c.campId === campId);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <SectionCard title="Connect to your camp">
        <div className="grid gap-4">
          <p className="text-sm text-muted-foreground">Nothing is shared until you tick it. You can change this or disconnect at any time.</p>
          {link.eligibleCamps.length > 1 ? (
            <SelectInput id="cc-camp" label="Camp" value={campId} onChange={setCampId} options={link.eligibleCamps.map((c) => ({ value: c.campId, label: `${c.name}, House ${c.houseNumber}` }))} error={errors.campId} />
          ) : (
            <p className="text-sm">
              <span className="font-medium">{camp?.name}</span>, House {camp?.houseNumber}
            </p>
          )}
          <ShareChoices value={shares} onChange={setShares} disabled={!online} />
          {errors.shares ? <p className="text-sm text-destructive">{errors.shares}</p> : null}
          <ConfirmDialog
            trigger={
              <Button disabled={!online || !campId || pending} className="w-fit">
                <Link2Icon aria-hidden /> Connect
              </Button>
            }
            title={`Connect ${ctx.householdName} to ${camp?.name ?? "your camp"}?`}
            description={shares.length ? `The camp will show: ${shares.map((k) => campShareLabel[k].title.toLowerCase()).join(", ")}. Nothing else.` : "The camp will show nothing from your household until you approve an item."}
            confirmLabel="Connect"
            onConfirm={() => run(() => connectCampAction(ctx.householdId, campId, shares, key), { success: "Connected to your camp" }).then((r) => r !== null)}
          />
        </div>
      </SectionCard>
      <SectionCard title="What is shared">
        <NeverShared />
      </SectionCard>
    </div>
  );
}

function Connected({ ctx, link }: { ctx: Ctx; link: CampLink }) {
  const c = link.connection!;
  const online = useOnline();
  const { run, pending, errors } = useAdminWrite();
  const [shares, setShares] = useState<CampShareKey[]>(c.shares);
  const changed = shares.join() !== c.shares.join();
  return (
    <>
      <Alert>
        <Link2Icon aria-hidden />
        <AlertTitle>
          Connected to {c.camp.name}
          {c.camp.houseNumber ? `, House ${c.camp.houseNumber}` : ""}
        </AlertTitle>
        <AlertDescription>
          By {c.connectedBy} on {fmtDate(c.connectedOn, "long")}. {c.shares.length ? "The camp shows only what’s listed under What is shared." : "Nothing is shared yet."}
        </AlertDescription>
      </Alert>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="What is shared">
          <div className="grid gap-4">
            {c.shares.length ? (
              <ul className="grid gap-1.5 text-sm">
                {c.shares.map((k) => (
                  <li key={k} className="flex items-start gap-2">
                    <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
                    <span>
                      <span className="font-medium">{campShareLabel[k].title}.</span> {campShareLabel[k].description}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing. The camp sees no information from your household.</p>
            )}
            <NeverShared />
          </div>
        </SectionCard>
        <SectionCard title="Change what’s shared">
          {link.canManage ? (
            <div className="grid gap-4">
              <ShareChoices value={shares} onChange={setShares} disabled={!online} />
              {errors.shares ? <p className="text-sm text-destructive">{errors.shares}</p> : null}
              <div className="flex flex-wrap gap-2">
                <SubmitButton pending={pending} disabled={!online || !changed} onClick={() => void run(() => setCampSharesAction(ctx.householdId, shares, c.version), { success: "Sharing updated" })}>
                  Save sharing
                </SubmitButton>
                <ConfirmDialog
                  trigger={
                    <Button variant="outline" disabled={!online}>
                      <UnlinkIcon aria-hidden /> Disconnect
                    </Button>
                  }
                  title={`Disconnect from ${c.camp.name}?`}
                  description="The camp stops showing anything from your household straight away. Your household’s records aren’t changed."
                  confirmLabel="Disconnect"
                  tone="destructive"
                  onConfirm={() => run(() => disconnectCampAction(ctx.householdId, c.version), { success: "Disconnected" }).then((r) => r !== null)}
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Only {c.connectedBy}, the resident who connected this household, can change sharing or disconnect.</p>
          )}
        </SectionCard>
      </div>
      <SectionCard title="Preview: what the camp sees">
        <p className="mb-3 text-sm text-muted-foreground">The next 14 days in {c.camp.name}’s calendar for House {c.camp.houseNumber}, built from the items you approved and nothing else.</p>
        {link.preview.length ? (
          <ItemGroup className="gap-2">
            {link.preview.map((p, i) => (
              <Item key={`${p.date}-${i}`} variant="muted" size="sm">
                <ItemContent>
                  <ItemTitle>{p.title}</ItemTitle>
                  <ItemDescription>
                    {fmtDate(p.date, "long")}
                    {p.start ? ` · ${p.start}–${p.end}` : " · all day"}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <EmptyState icon={EyeIcon} title="The camp sees nothing" description="Approve staff working times to show them in your camp calendar." className="border-0" />
        )}
      </SectionCard>
      {link.history.length ? (
        <SectionCard title="History">
          <ol className="grid gap-2 text-sm">
            {link.history.map((h) => (
              <li key={h.id}>
                <span className="font-medium">{h.action}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {h.actor}, {fmtDate(h.at.slice(0, 10))}
                </span>
              </li>
            ))}
          </ol>
        </SectionCard>
      ) : null}
    </>
  );
}

export function CoordinationScreen({ data }: { data: Coordination }) {
  return (
    <div className="grid gap-4">
      <Alert>
        <LockIcon aria-hidden />
        <AlertTitle>Private to your household</AlertTitle>
        <AlertDescription>Staff names and full schedules show here for your planning. The camp only sees what you approved under Sharing.</AlertDescription>
      </Alert>
      {data.clashCount ? (
        <Alert>
          <AlertTriangleIcon aria-hidden />
          <AlertTitle>
            {data.clashCount} shift{data.clashCount === 1 ? "" : "s"} overlap{data.clashCount === 1 ? "s" : ""} a community event
          </AlertTitle>
          <AlertDescription>Change a staff schedule from their profile if you’d like to go, or to give them the time.</AlertDescription>
        </Alert>
      ) : null}
      <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Next 14 days">
        {data.days.map((d) => (
          <li key={d.date}>
            <SectionCard title={fmtDate(d.date, "long")} headingLevel={3}>
              {!d.shifts.length && !d.events.length ? (
                <p className="text-sm text-muted-foreground">No staff working and no community events.</p>
              ) : (
                <div className="grid gap-3">
                  {d.events.length ? (
                    <ul className="grid gap-1.5" aria-label="Community events">
                      {d.events.map((e) => (
                        <li key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
                          <CalendarDaysIcon aria-hidden className="size-4 text-brand" />
                          <span className="font-medium">{e.title}</span>
                          <span className="text-muted-foreground">{e.allDay ? "All day" : `${e.start ?? ""}${e.end ? `–${e.end}` : ""}`}</span>
                          <Badge variant="outline">{e.kind === "school" ? "School" : e.kind === "meeting" ? "Meeting" : "Event"}</Badge>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {d.shifts.length ? (
                    <ul className="grid gap-1.5" aria-label="Staff working">
                      {d.shifts.map((s) => (
                        <li key={s.staffId} className="grid gap-0.5 text-sm">
                          <span className="flex flex-wrap items-center gap-2">
                            <span>{s.staffName}</span>
                            <span className="tabular text-muted-foreground">
                              {s.start}–{s.end}
                            </span>
                            {s.onLeave ? <StatusBadge size="sm" status="on_leave" label="On leave" /> : null}
                          </span>
                          {s.clashes.length ? (
                            <span className="flex items-center gap-1 text-xs font-medium text-destructive">
                              <AlertTriangleIcon aria-hidden className="size-3.5" />
                              Overlaps {s.clashes.join(", ")}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
            </SectionCard>
          </li>
        ))}
      </ol>
    </div>
  );
}
