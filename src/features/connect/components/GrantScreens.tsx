"use client";

// Integration grants (shared on every side), listing moderation (camp admins and platform) and the business's
// marketplace profile. A grant says who is connected, which scopes were approved, who authorised it, when it expires
// and its status; revoking stops future exchange at once while the history stays visible.

import Link from "next/link";
import { useState } from "react";
import { ArrowRightIcon, BadgeCheckIcon, FlagIcon, ImageIcon, Link2Icon, ShieldIcon, XIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SelectInput, TextArea, useAdminWrite } from "@/features/admin/components/kit";
import { fmtDate } from "@/features/home-connect/labels";
import type { ConnectSide, Grant, GrantEvent, GrantsView, ListingVisibility, MarketProfile, ModerationAction, ModerationItem, ModerationView, ProviderKind } from "@/lib/api/domains/connect/types";
import { moderateListingAction, requestVerificationAction, revokeGrantAction, updateMarketProfileAction } from "../actions";
import { grantBadge, moderationActionLabel, moderationBadge, providerKindLabel, scopeLabel, suiteLabel, verificationLabel } from "../labels";
import { Stars } from "./MarketplaceScreens";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

// ---- Grants -------------------------------------------------------------------------------------------------------------

export function GrantsScreen({ side, data, base, requestBase }: { side: ConnectSide; data: GrantsView; base: string; requestBase?: string }) {
  const [revoking, setRevoking] = useState<Grant | null>(null);
  const active = data.grants.filter((g) => g.status === "active").length;
  const ended = data.grants.length - active;
  const columns: DataColumn<Grant>[] = [
    {
      id: "purpose",
      header: "Connection",
      cell: (g) => (
        <span className="block min-w-48">
          <span className="font-medium">{g.purpose}</span>
          <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            {g.source.name} ({suiteLabel[g.source.suite]}) <ArrowRightIcon aria-label="to" className="size-3" /> {g.destination.name} ({suiteLabel[g.destination.suite]})
          </span>
        </span>
      ),
    },
    { id: "scopes", header: "Approved scopes", cell: (g) => <ScopeList g={g} />, hideOnMobile: true },
    { id: "by", header: "Authorised", cell: (g) => <span>{g.authorisedBy}<span className="block text-xs text-muted-foreground">{fmtDate(g.authorisedOn)}</span></span>, hideOnMobile: true, sortable: true, sortValue: (g) => g.authorisedOn },
    { id: "expires", header: "Expires", cell: (g) => (g.expiresOn ? fmtDate(g.expiresOn) : "Until disconnected"), hideOnMobile: true },
    { id: "status", header: "Status", cell: (g) => <GrantStatus g={g} /> },
    { id: "act", header: <span className="sr-only">Actions</span>, cell: (g) => <GrantAction g={g} onRevoke={() => setRevoking(g)} />, align: "end" },
  ];
  return (
    <div className="space-y-6">
      <StatGroup
        label="Grants"
        stats={[
          { label: "Active grants", value: active, href: base },
          { label: "Revoked or expired", value: ended, href: base },
          { label: "Audit events", value: data.events.length, href: `${base}#audit` },
        ]}
      />
      <DataTable
        columns={columns}
        rows={data.grants}
        getRowId={(g) => g.id}
        sortMode="client"
        caption="Integration grants"
        mobileRow={(g) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium">{g.purpose}</span>
              <GrantStatus g={g} />
            </div>
            <p className="text-sm text-muted-foreground">{g.source.name} → {g.destination.name}</p>
            <ScopeList g={g} />
            <p className="text-xs text-muted-foreground">Authorised by {g.authorisedBy}, {fmtDate(g.authorisedOn)}{g.expiresOn ? ` · expires ${fmtDate(g.expiresOn)}` : ""}</p>
            <GrantAction g={g} onRevoke={() => setRevoking(g)} />
          </div>
        )}
        empty={<EmptyState icon={Link2Icon} title="No integrations yet" description="A grant is created when you send a marketplace request or link a provider, always after you consent." />}
      />
      {data.grants.some((g) => g.requestIds.length) && requestBase ? (
        <p className="text-sm text-muted-foreground">Each grant covers the requests it was created for. Open them from <Link className="text-primary underline-offset-4 hover:underline" href={requestBase}>Requests</Link>.</p>
      ) : null}
      <AuditHistory events={data.events} grants={data.grants} />
      {revoking ? <RevokeDialog side={side} grant={revoking} onClose={() => setRevoking(null)} /> : null}
    </div>
  );
}

function ScopeList({ g }: { g: Grant }) {
  return (
    <ul className="flex flex-wrap gap-1">
      {g.scopes.map((s) => (
        <li key={s}><Badge variant="secondary" className="font-normal">{scopeLabel[s]}</Badge></li>
      ))}
    </ul>
  );
}

function GrantStatus({ g }: { g: Grant }) {
  return (
    <span className="flex flex-col items-start gap-1">
      <StatusBadge status={grantBadge[g.status].status} label={grantBadge[g.status].label} size="sm" />
      {g.revoked ? <span className="text-xs text-muted-foreground">Future exchange stopped {fmtDate(g.revoked.on)}</span> : null}
    </span>
  );
}

function GrantAction({ g, onRevoke }: { g: Grant; onRevoke: () => void }) {
  if (g.manageHref) return <ButtonLink href={g.manageHref} variant="ghost" size="sm" className="min-h-11">Manage</ButtonLink>;
  if (g.canRevoke)
    return (
      <Button variant="outline" size="sm" onClick={onRevoke} className="min-h-11">
        Revoke
      </Button>
    );
  return null;
}

function RevokeDialog({ side, grant: g, onClose }: { side: ConnectSide; grant: Grant; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [reason, setReason] = useState("");
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title="Revoke this grant?"
      description={`${g.destination.name === g.source.name ? "" : `${g.source.name} and ${g.destination.name} stop exchanging information at once. `}Requests under it can't move forward; their history stays visible to both sides.`}
      footer={
        <SubmitButton pending={pending} variant="destructive" onClick={() => run(() => revokeGrantAction({ side, grantId: g.id, reason, version: g.version }), { success: "Grant revoked: future exchange stopped", onDone: onClose })}>
          Revoke grant
        </SubmitButton>
      }
    >
      <TextArea id="rv-reason" label="Reason (optional)" value={reason} onChange={setReason} error={errors.reason} maxLength={200} description="Shown in the audit history to both sides." />
    </ResponsiveDialog>
  );
}

function AuditHistory({ events, grants }: { events: GrantEvent[]; grants: Grant[] }) {
  const name = (id: string) => grants.find((g) => g.id === id)?.purpose ?? "Grant";
  return (
    <SectionCard title="Audit history">
      <div id="audit" />
      {events.length ? (
        <ol className="space-y-3 border-l pl-4">
          {events.map((e) => (
            <li key={e.id} className="relative text-sm">
              <span aria-hidden className="absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full bg-primary" />
              <span className="font-medium">{e.action}</span>
              <span className="block text-xs text-muted-foreground">{name(e.grantId)} · {e.actor} · {when(e.at)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">No grant events yet. Entries can&rsquo;t be edited or removed.</p>
      )}
    </SectionCard>
  );
}

// ---- Moderation ---------------------------------------------------------------------------------------------------------

const MOD_ACTIONS = (i: ModerationItem, platform: boolean): ModerationAction[] => [
  ...(i.status !== "approved" ? (["approve"] as const) : []),
  ...(i.status !== "hidden" ? (["hide"] as const) : []),
  ...(i.reports.length ? (["dismiss_reports"] as const) : []),
  ...(platform && i.verification === "requested" ? (["verify", "reject_verification"] as const) : []),
];

export function ModerationScreen({ side, data, base }: { side: ConnectSide; data: ModerationView; base: string }) {
  const { run, pending } = useAdminWrite();
  const platform = data.scope === "platform";
  const queue = data.items.filter((i) => i.status === "pending" || i.reports.length || (platform && i.verification === "requested"));
  const act = (i: ModerationItem, a: ModerationAction) => run(() => moderateListingAction({ side, providerId: i.providerId, audience: i.audience, action: a, version: i.version }), { success: `${i.providerName}: ${moderationActionLabel[a].toLowerCase()} done` });
  const columns: DataColumn<ModerationItem>[] = [
    { id: "provider", header: "Provider", cell: (i) => <span className="font-medium">{i.providerName}<span className="block text-xs text-muted-foreground">{i.audienceLabel}</span></span>, sortable: true, sortValue: (i) => i.providerName },
    { id: "status", header: "Listing", cell: (i) => <StatusBadge status={moderationBadge[i.status].status} label={moderationBadge[i.status].label} size="sm" /> },
    { id: "verify", header: "Verification", cell: (i) => <span className="text-sm">{verificationLabel[i.verification]}</span>, hideOnMobile: true },
    {
      id: "reports",
      header: "Reports",
      cell: (i) =>
        i.reports.length ? (
          <ul className="space-y-1 text-sm">
            {i.reports.map((r) => (
              <li key={r.id} className="flex items-start gap-1"><FlagIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-destructive" />{r.reason} <span className="text-muted-foreground">({r.by})</span></li>
            ))}
          </ul>
        ) : (
          <span className="text-muted-foreground">None</span>
        ),
      hideOnMobile: true,
    },
    {
      id: "act",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (i) => (
        <span className="flex flex-wrap justify-end gap-1">
          {MOD_ACTIONS(i, platform).map((a) => (
            <Button key={a} size="sm" variant={a === "approve" || a === "verify" ? "default" : "outline"} disabled={pending} onClick={() => act(i, a)} className="min-h-11">
              {moderationActionLabel[a]}
            </Button>
          ))}
        </span>
      ),
    },
  ];
  return (
    <div className="space-y-6">
      <StatGroup
        label="Moderation"
        stats={[
          { label: "Waiting for approval", value: data.items.filter((i) => i.status === "pending").length, href: base },
          { label: "Reported", value: data.items.filter((i) => i.reports.length).length, href: base },
          { label: "Hidden", value: data.items.filter((i) => i.status === "hidden").length, href: base },
          ...(platform ? [{ label: "Verification requests", value: data.items.filter((i) => i.verification === "requested").length, href: base }] : []),
        ]}
      />
      {queue.length ? (
        <Alert>
          <ShieldIcon aria-hidden />
          <AlertTitle>{queue.length} listing{queue.length === 1 ? "" : "s"} need a decision</AlertTitle>
          <AlertDescription>Approved listings show in {platform ? "HomeConnect and camps" : "your camp's marketplace"}; hidden ones don&rsquo;t. Providers keep their requests and history either way.</AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        columns={columns}
        rows={data.items}
        getRowId={(i) => `${i.providerId}~${i.audience}`}
        sortMode="client"
        caption="Marketplace listings"
        mobileRow={(i) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium">{i.providerName}<span className="block text-xs text-muted-foreground">{i.audienceLabel} · {verificationLabel[i.verification]}</span></span>
              <StatusBadge status={moderationBadge[i.status].status} label={moderationBadge[i.status].label} size="sm" />
            </div>
            {i.reports.map((r) => (
              <p key={r.id} className="text-sm"><FlagIcon aria-hidden className="mr-1 inline size-3.5 text-destructive" />{r.reason}</p>
            ))}
            <div className="flex flex-wrap gap-1">
              {MOD_ACTIONS(i, platform).map((a) => (
                <Button key={a} size="sm" variant={a === "approve" || a === "verify" ? "default" : "outline"} disabled={pending} onClick={() => act(i, a)} className="min-h-11">
                  {moderationActionLabel[a]}
                </Button>
              ))}
            </div>
          </div>
        )}
        empty={<EmptyState icon={ShieldIcon} title="Nothing to moderate" description="Provider listings for your community appear here." />}
      />
    </div>
  );
}

// ---- Business: marketplace profile -----------------------------------------------------------------------------------------

export function MarketProfileCard({ profile: p, canEdit, settingsHref }: { profile: MarketProfile; canEdit: boolean; settingsHref: string }) {
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState({ categories: p.categories, visibility: p.visibility, photos: p.photos, kind: p.kind });
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const vis = (v: ListingVisibility, on: boolean) => setF({ ...f, visibility: on ? [...new Set([...f.visibility, v])] : f.visibility.filter((x) => x !== v) });
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        {!p.listed ? (
          <Alert>
            <Link2Icon aria-hidden />
            <AlertTitle>Your directory listing is off</AlertTitle>
            <AlertDescription>
              The marketplace uses the same profile as the public directory (what you do, areas, contacts). <Link href={settingsHref} className="text-primary underline-offset-4 hover:underline">Turn it on in Settings</Link> to appear anywhere.
            </AlertDescription>
          </Alert>
        ) : null}
        <SectionCard title="Marketplace profile">
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">Registered once. Your description, areas and contacts come from your directory listing in Settings.</p>
            <fieldset className="space-y-2" disabled={!canEdit}>
              <legend className="text-sm font-medium">Service categories (up to three)</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {p.allCategories.map((c) => (
                  <div key={c} className="flex items-center gap-2">
                    <Checkbox id={`mp-c-${c}`} checked={f.categories.includes(c)} onCheckedChange={() => setF({ ...f, categories: toggle(f.categories, c) })} disabled={!canEdit} />
                    <Label htmlFor={`mp-c-${c}`}>{c}</Label>
                  </div>
                ))}
              </div>
              {errors.categories ? <p className="text-sm text-destructive" role="alert">{errors.categories}</p> : null}
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Where your listing appears</legend>
              {(["campconnect", "homeconnect"] as const).map((v) => (
                <div key={v} className="flex items-center gap-2">
                  <Switch id={`mp-v-${v}`} checked={f.visibility.includes(v)} onCheckedChange={(on) => vis(v, on)} disabled={!canEdit} />
                  <Label htmlFor={`mp-v-${v}`}>{suiteLabel[v]} {v === "campconnect" ? "(camps may approve listings first)" : "(households)"}</Label>
                </div>
              ))}
            </fieldset>
            <SelectInput id="mp-kind" label="You are a" value={f.kind} onChange={(kind) => setF({ ...f, kind: kind as ProviderKind })} options={(Object.keys(providerKindLabel) as ProviderKind[]).map((k) => ({ value: k, label: providerKindLabel[k] }))} description="Staffing agencies see only the agreed service scope of each request." />
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Photos</legend>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {f.photos.map((ph) => (
                  <li key={ph} className="relative flex aspect-video flex-col items-center justify-center gap-1 rounded-card border bg-primary/5 p-2 text-center text-xs text-muted-foreground">
                    <ImageIcon aria-hidden className="size-5 text-primary" />
                    {ph}
                    {canEdit ? (
                      <Button variant="ghost" size="icon" aria-label={`Remove ${ph}`} className="absolute top-1 right-1 size-8" onClick={() => setF({ ...f, photos: f.photos.filter((x) => x !== ph) })}>
                        <XIcon aria-hidden />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              {canEdit && f.photos.length < 6 ? (
                <div className="space-y-1">
                  <Label htmlFor="mp-photo">Add a photo</Label>
                  <Input id="mp-photo" type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) setF({ ...f, photos: [...f.photos, file.name.replace(/\.[^.]+$/, "")] }); e.target.value = ""; }} />
                </div>
              ) : null}
              {errors.photos ? <p className="text-sm text-destructive" role="alert">{errors.photos}</p> : null}
            </fieldset>
            {canEdit ? (
              <SubmitButton pending={pending} onClick={() => run(() => updateMarketProfileAction({ businessId: p.businessId, version: p.version, ...f }), { success: "Marketplace profile saved" })}>
                Save profile
              </SubmitButton>
            ) : (
              <p className="text-sm text-muted-foreground">Only owners and admins change the marketplace profile.</p>
            )}
          </div>
        </SectionCard>
      </div>
      <div className="space-y-6">
        <SectionCard title="Verification badge">
          <p className="flex items-center gap-2 text-sm">
            <BadgeCheckIcon aria-hidden className="size-4 text-primary" />
            {verificationLabel[p.verification]}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">Optional. CollabMint checks your trade licence and insurance, then shows a badge on your listing.</p>
          {canEdit && p.verification === "none" ? (
            <SubmitButton pending={pending} variant="outline" className="mt-3" onClick={() => run(() => requestVerificationAction(p.businessId), { success: "Verification requested" })}>
              Request verification
            </SubmitButton>
          ) : null}
        </SectionCard>
        <SectionCard title="Listing status">
          {p.moderation.length ? (
            <ul className="space-y-2 text-sm">
              {p.moderation.map((m) => (
                <li key={m.audience} className="flex flex-wrap items-center justify-between gap-2">
                  {m.audience}
                  <span className="flex items-center gap-2">
                    {m.reports ? <Badge variant="outline">{m.reports} report{m.reports === 1 ? "" : "s"}</Badge> : null}
                    <StatusBadge status={moderationBadge[m.status].status} label={moderationBadge[m.status].label} size="sm" />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Approved everywhere you&rsquo;re visible.</p>
          )}
        </SectionCard>
        <SectionCard title="Reviews">
          <Stars value={p.rating.average} count={p.rating.count} />
          <ul className="mt-3 space-y-3">
            {p.reviews.slice(0, 5).map((r) => (
              <li key={r.id} className="text-sm">
                <Stars value={r.rating} /> <span className="font-medium">{r.author}</span>
                {r.text ? <p>{r.text}</p> : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
