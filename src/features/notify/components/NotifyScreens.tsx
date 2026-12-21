"use client";

// Shared notification module (M4 Batch 6), the same components in CampConnect, HomeConnect and BusinessConnect:
// - NotifyCenter: inbox for this tenant with filters, read, mark all read, mute per category and deep links;
// - NotifySettings: channels per category, quiet hours, delivery (instant or digest) and what is scheduled;
// - DeviceList: this device's push (explain first, then ask the browser) and every registered device, with revoke;
// - NotifyAdmin: templates (with the lock-screen text a phone shows) and the delivery log;
// - InstallGuide: how to install the app and allow notifications on iOS, Android and desktop browsers.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BellIcon, BellOffIcon, CheckCheckIcon, LaptopIcon, LockIcon, MonitorSmartphoneIcon, SmartphoneIcon, WifiOffIcon } from "lucide-react";
import { TimeSelect } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PushDeviceCard } from "@/features/account/components/PushDeviceCard";
import { SelectInput, TextArea, useAdminWrite } from "@/features/admin/components/kit";
import { useOnline } from "@/hooks/use-online";
import type { NotifyAdminView, NotifyChannel, NotifyDelivery, NotifyDevice, NotifyInbox, NotifyItem, NotifyPrefs, NotifySide, NotifyTemplate } from "@/lib/api/domains/notify/types";
import { cn } from "@/lib/utils";
import { notifyMuteAction, notifyPrefsAction, notifyReadAction, notifyTemplateAction, revokeDeviceAction } from "../actions";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const channelLabel: Record<NotifyChannel, string> = { inApp: "In-app", push: "Push", email: "Email" };
const deliveryStatus: Record<NotifyDelivery["status"], { key: "completed" | "queued" | "scheduled" | "sync_failed" | "skipped"; label: string }> = {
  delivered: { key: "completed", label: "Delivered" },
  queued: { key: "queued", label: "Queued" },
  held_quiet_hours: { key: "scheduled", label: "Held: quiet hours" },
  failed: { key: "sync_failed", label: "Failed" },
  suppressed: { key: "skipped", label: "Not sent" },
};

export function NotifyTabs({ base, active, admin, settingsHref }: { base: string; active: "inbox" | "settings" | "admin"; admin: boolean; settingsHref?: string }) {
  const tabs = [
    { id: "inbox", href: base, label: "Inbox" },
    { id: "settings", href: settingsHref ?? `${base}/settings`, label: "Settings and devices" },
    ...(admin ? [{ id: "admin", href: `${base}/admin`, label: "Templates and log" }] : []),
  ];
  return <NavTabs label="Notifications" tabs={tabs} active={active} />;
}

// ---- Inbox ---------------------------------------------------------------------------------------------------------------

export function NotifyCenter({ side, appBase, pageBase, inbox, filter }: { side: NotifySide; appBase: string; pageBase: string; inbox: NotifyInbox; filter: "all" | "unread" | "urgent" }) {
  const router = useRouter();
  const online = useOnline();
  const { run, pending } = useAdminWrite();
  const [busyId, setBusyId] = useState<string | null>(null);
  const open = (i: NotifyItem) => {
    if (!i.read && online) void notifyReadAction({ side, ids: [i.id] });
    router.push(`${appBase}${i.link}`);
  };
  const mute = (category: string, muted: boolean) => {
    setBusyId(category);
    void run(() => notifyMuteAction({ side, category, muted }), { success: muted ? "Category muted" : "Category unmuted" }).finally(() => setBusyId(null));
  };
  const filters = [
    { id: "all", href: pageBase, label: "All" },
    { id: "unread", href: `${pageBase}?filter=unread`, label: "Unread", count: inbox.unreadCount },
    { id: "urgent", href: `${pageBase}?filter=urgent`, label: "Urgent" },
  ];
  return (
    <div className="space-y-4">
      {!online ? (
        <Alert role="status">
          <WifiOffIcon aria-hidden />
          <AlertTitle>You&apos;re offline</AlertTitle>
          <AlertDescription>You&apos;re seeing what was loaded last. New notifications arrive when you reconnect, and push delivery to this device isn&apos;t guaranteed while it&apos;s offline.</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <NavTabs label="Filter notifications" tabs={filters} active={filter} scroll />
        <Button variant="outline" className="min-h-11 sm:ml-auto" disabled={!online || pending || inbox.unreadCount === 0} onClick={() => void run(() => notifyReadAction({ side, ids: "all" }), { success: "All marked as read" })}>
          <CheckCheckIcon aria-hidden /> Mark all as read
        </Button>
      </div>
      {inbox.items.length === 0 ? (
        <EmptyState icon={BellIcon} title={filter === "unread" ? "You're all caught up" : filter === "urgent" ? "Nothing urgent" : "No notifications yet"} description={`Updates from ${inbox.tenantName} appear here.`} />
      ) : (
        <ul className="divide-y rounded-card border bg-card" aria-label={`Notifications from ${inbox.tenantName}`}>
          {inbox.items.map((i) => (
            <li key={i.id} className={cn("flex items-start gap-3 p-3 sm:p-4", !i.read && "bg-accent/40")}>
              <span aria-hidden className={cn("mt-2 size-2 shrink-0 rounded-full", i.read ? "bg-transparent" : "bg-primary")} />
              <Button type="button" variant="ghost" onClick={() => open(i)} className="h-auto min-h-11 min-w-0 flex-1 flex-col items-start gap-0.5 px-1 py-1 text-left font-normal whitespace-normal">
                <span className="flex flex-wrap items-center gap-2">
                  <span className={cn("font-medium", !i.read && "font-semibold")}>{i.title}</span>
                  {i.urgent ? <StatusBadge status="urgent" size="sm" /> : null}
                  {!i.read ? <span className="sr-only">Unread.</span> : null}
                </span>
                <span className="block text-sm text-muted-foreground">{i.body}</span>
                <span className="block text-xs text-muted-foreground">
                  {i.categoryLabel} · {when(i.at)}
                  {i.muted ? " · Muted" : ""}
                </span>
              </Button>
              <Button variant="ghost" className="min-h-11 shrink-0" disabled={!online || busyId === i.category} onClick={() => mute(i.category, !i.muted)} aria-label={`${i.muted ? "Unmute" : "Mute"} ${i.categoryLabel}`}>
                {i.muted ? <BellIcon aria-hidden /> : <BellOffIcon aria-hidden />}
                <span className="hidden sm:inline">{i.muted ? "Unmute" : "Mute"}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {inbox.mutedCategories.length ? (
        <p className="text-sm text-muted-foreground">
          Muted: {inbox.categories.filter((c) => inbox.mutedCategories.includes(c.key)).map((c) => c.label).join(", ")}. Muted categories still show here but don&apos;t count as unread or send push.
        </p>
      ) : null}
    </div>
  );
}

// ---- Settings ------------------------------------------------------------------------------------------------------------

export function NotifySettings({ side, prefs, devices, installHref }: { side: NotifySide; prefs: NotifyPrefs; devices: NotifyDevice[]; installHref: string }) {
  const { run, pending, errors } = useAdminWrite();
  const online = useOnline();
  const [cats, setCats] = useState(prefs.categories);
  const [quiet, setQuiet] = useState(prefs.quietHours);
  const [delivery, setDelivery] = useState(prefs.delivery);
  const set = (key: string, ch: NotifyChannel, v: boolean) => setCats((cs) => cs.map((c) => (c.key === key ? { ...c, [ch]: v } : c)));
  const save = () => void run(() => notifyPrefsAction({ side, version: prefs.version, categories: cats.map(({ key, inApp, push, email }) => ({ key, inApp, push, email })), quietHours: quiet, delivery }), { success: "Notification settings saved" });
  const columns: DataColumn<NotifyPrefs["categories"][number]>[] = [
    { id: "cat", header: "Category", cell: (c) => <span className="block min-w-40"><span className="font-medium">{c.label}</span><span className="block text-xs text-muted-foreground">{c.locked ? "Can't be turned off in-app or push." : c.description}</span></span> },
    ...(["inApp", "push", "email"] as const).map((ch) => ({
      id: ch,
      header: channelLabel[ch],
      align: "center" as const,
      cell: (c: NotifyPrefs["categories"][number]) => {
        const locked = c.locked && ch !== "email";
        return (
          <span className="inline-flex min-h-11 items-center">
            <Switch checked={locked ? true : c[ch]} disabled={locked || !online} onCheckedChange={(v) => set(c.key, ch, Boolean(v))} aria-label={`${c.label}: ${channelLabel[ch]}`} />
          </span>
        );
      },
    })),
  ];
  return (
    <div className="space-y-6">
      <SectionCard title="What you get, and where">
        <DataTable
          columns={columns}
          rows={cats}
          getRowId={(c) => c.key}
          mobile="items"
          mobileRow={(c) => (
            <div className="space-y-2">
              <p className="font-medium">{c.label}</p>
              <p className="text-xs text-muted-foreground">{c.locked ? "Can't be turned off in-app or push." : c.description}</p>
              <div className="flex flex-wrap gap-4">
                {(["inApp", "push", "email"] as const).map((ch) => {
                  const locked = c.locked && ch !== "email";
                  const id = `m-${c.key}-${ch}`;
                  return (
                    <span key={ch} className="inline-flex min-h-11 items-center gap-2">
                      <Switch id={id} checked={locked ? true : c[ch]} disabled={locked || !online} onCheckedChange={(v) => set(c.key, ch, Boolean(v))} />
                      <Label htmlFor={id}>{channelLabel[ch]}</Label>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        />
      </SectionCard>
      <SectionCard title="Quiet hours and delivery">
        <div className="space-y-4">
          <div className="flex min-h-11 items-center gap-3">
            <Switch id="quiet-on" checked={quiet.enabled} disabled={!online} onCheckedChange={(v) => setQuiet((q) => ({ ...q, enabled: Boolean(v) }))} />
            <Label htmlFor="quiet-on">Quiet hours: hold push and email overnight (urgent and safety alerts still come through)</Label>
          </div>
          {quiet.enabled ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="quiet-start">From</Label>
                <TimeSelect id="quiet-start" value={quiet.start} onChange={(v) => setQuiet((q) => ({ ...q, start: v }))} invalid={Boolean(errors.quietHours)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="quiet-end">Until</Label>
                <TimeSelect id="quiet-end" value={quiet.end} onChange={(v) => setQuiet((q) => ({ ...q, end: v }))} invalid={Boolean(errors.quietHours)} />
              </div>
              {errors.quietHours ? <p role="alert" className="text-sm text-destructive sm:col-span-2">{errors.quietHours}</p> : null}
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectInput
              id="delivery-mode"
              label="Non-urgent email and push"
              value={delivery.mode}
              onChange={(v) => setDelivery((d) => ({ ...d, mode: v as NotifyPrefs["delivery"]["mode"] }))}
              options={[
                { value: "instant", label: "Send each one as it happens" },
                { value: "hourly", label: "Hourly digest" },
                { value: "daily", label: "Daily digest" },
              ]}
            />
            {delivery.mode === "daily" ? (
              <div className="space-y-1">
                <Label htmlFor="daily-at">Daily digest at</Label>
                <TimeSelect id="daily-at" value={delivery.dailyAt} onChange={(v) => setDelivery((d) => ({ ...d, dailyAt: v }))} />
              </div>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">Times are in {prefs.timeZone}.</p>
        </div>
      </SectionCard>
      <SectionCard title="Scheduled delivery">
        {prefs.scheduled.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is waiting. With quiet hours or a digest on, held notifications show here with when they&apos;ll go.</p>
        ) : (
          <ul className="divide-y">
            {prefs.scheduled.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{s.title}</span>
                  <span className="block text-xs text-muted-foreground">{channelLabel[s.channel]} · {s.reason === "quiet_hours" ? "Held for quiet hours" : "Digest"}</span>
                </span>
                <Badge variant="outline">Goes {when(s.deliverAt)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <div className="sticky bottom-0 -mx-1 flex justify-end bg-background/95 px-1 py-3 backdrop-blur">
        <SubmitButton pending={pending} disabled={!online} onClick={save}>
          Save notification settings
        </SubmitButton>
      </div>
      <DeviceList devices={devices} installHref={installHref} />
    </div>
  );
}

const deviceIcon = { ios: SmartphoneIcon, android: SmartphoneIcon, desktop: LaptopIcon };

export function DeviceList({ devices, installHref }: { devices: NotifyDevice[]; installHref: string }) {
  const { run, pending } = useAdminWrite();
  const [revoking, setRevoking] = useState<NotifyDevice | null>(null);
  const columns: DataColumn<NotifyDevice>[] = [
    {
      id: "name",
      header: "Device",
      cell: (d) => {
        const Icon = deviceIcon[d.platform];
        return (
          <span className="flex items-center gap-2">
            <Icon aria-hidden className="size-4 text-muted-foreground" />
            <span>
              <span className="font-medium">{d.name}</span>
              {d.current ? <Badge variant="secondary" className="ml-2">This device</Badge> : null}
              <span className="block text-xs text-muted-foreground">{d.browser}</span>
            </span>
          </span>
        );
      },
    },
    { id: "added", header: "Added", cell: (d) => when(d.addedOn), hideOnMobile: true },
    { id: "seen", header: "Last seen", cell: (d) => when(d.lastSeen), hideOnMobile: true },
    { id: "status", header: "Status", cell: (d) => <StatusBadge status={d.status === "active" ? "active" : "revoked"} /> },
    {
      id: "act",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (d) =>
        d.status === "active" ? (
          <Button variant="outline" className="min-h-11" onClick={() => setRevoking(d)} aria-label={`Revoke ${d.name}`}>
            Revoke
          </Button>
        ) : null,
    },
  ];
  return (
    <div className="space-y-4">
      <PushDeviceCard installHref={installHref} />
      <SectionCard title="Registered devices">
        <DataTable columns={columns} rows={devices} getRowId={(d) => d.id} empty={<EmptyState icon={MonitorSmartphoneIcon} title="No devices yet" description="Turn on push on a device to see it here." />} />
        <p className="mt-2 text-xs text-muted-foreground">Devices are shared across CampConnect, HomeConnect and BusinessConnect. A revoked device gets no more push from any of them.</p>
      </SectionCard>
      {revoking ? (
        <ResponsiveDialog
          open
          onOpenChange={(o) => !o && setRevoking(null)}
          title={`Revoke ${revoking.name}?`}
          description="It stops getting push notifications at once. Sign in on it again to turn push back on."
          footer={
            <SubmitButton pending={pending} variant="destructive" onClick={() => void run(() => revokeDeviceAction({ deviceId: revoking.id }), { success: "Device revoked", onDone: () => setRevoking(null) })}>
              Revoke device
            </SubmitButton>
          }
        >
          <p className="text-sm text-muted-foreground">Added {when(revoking.addedOn)}, last seen {when(revoking.lastSeen)}.</p>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

// ---- Admin ---------------------------------------------------------------------------------------------------------------

export function NotifyAdmin({ side, data }: { side: NotifySide; data: NotifyAdminView }) {
  const [editing, setEditing] = useState<NotifyTemplate | null>(null);
  const templateCols: DataColumn<NotifyTemplate>[] = [
    { id: "t", header: "Template", cell: (t) => <span className="block min-w-48"><span className="font-medium">{t.title}</span><span className="block text-xs text-muted-foreground">{t.key} · {t.categoryLabel}</span></span> },
    { id: "lock", header: "Lock screen shows", cell: (t) => <span className="inline-flex items-center gap-1 text-sm"><LockIcon aria-hidden className="size-3.5" />{t.lockScreen}{t.sensitive ? <Badge variant="outline" className="ml-1">No details</Badge> : null}</span>, hideOnMobile: true },
    { id: "aud", header: "Goes to", cell: (t) => t.audience, hideOnMobile: true },
    { id: "ch", header: "Channels", cell: (t) => t.channels.map((c) => channelLabel[c]).join(", "), hideOnMobile: true },
    { id: "on", header: "Status", cell: (t) => <StatusBadge status={t.enabled ? "active" : "inactive"} /> },
    { id: "act", header: <span className="sr-only">Actions</span>, align: "end", cell: (t) => (data.canEdit ? <Button variant="outline" className="min-h-11" onClick={() => setEditing(t)} aria-label={`Edit ${t.key}`}>Edit</Button> : null) },
  ];
  const logCols: DataColumn<NotifyDelivery>[] = [
    { id: "at", header: "When", cell: (l) => when(l.at), sortable: true, sortValue: (l) => l.at },
    { id: "tpl", header: "Template", cell: (l) => <span className="font-mono text-xs">{l.template}</span> },
    { id: "to", header: "Recipient", cell: (l) => l.recipient, hideOnMobile: true },
    { id: "ch", header: "Channel", cell: (l) => channelLabel[l.channel], hideOnMobile: true },
    { id: "payload", header: "Payload", cell: (l) => <span className="text-sm">{l.payload}</span>, hideOnMobile: true },
    { id: "st", header: "Status", cell: (l) => <span><StatusBadge status={deliveryStatus[l.status].key} label={deliveryStatus[l.status].label} /><span className="mt-1 block text-xs text-muted-foreground">{l.detail}</span></span> },
  ];
  return (
    <div className="space-y-6">
      <Alert>
        <LockIcon aria-hidden />
        <AlertTitle>What a locked phone shows</AlertTitle>
        <AlertDescription>Push payloads use each template&apos;s lock-screen text. Templates about children, health or location never put names or details there. Bus alerts go only to the families and personnel on that ride.</AlertDescription>
      </Alert>
      <SectionCard title="Templates">
        <DataTable columns={templateCols} rows={data.templates} getRowId={(t) => t.id} empty={<EmptyState icon={BellIcon} title="No templates" description="Templates appear here." />} />
      </SectionCard>
      <SectionCard title="Delivery log">
        <DataTable columns={logCols} rows={data.log} getRowId={(l) => l.id} sortMode="client" empty={<EmptyState icon={BellIcon} title="Nothing sent yet" description="Deliveries appear here." />} />
      </SectionCard>
      {editing ? <TemplateDialog side={side} t={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function TemplateDialog({ side, t, onClose }: { side: NotifySide; t: NotifyTemplate; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [title, setTitle] = useState(t.title);
  const [body, setBody] = useState(t.body);
  const [enabled, setEnabled] = useState(t.enabled);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit ${t.key}`}
      description="Placeholders in braces are filled in when it's sent. The lock-screen text is fixed for privacy."
      footer={
        <SubmitButton pending={pending} onClick={() => void run(() => notifyTemplateAction({ side, templateId: t.id, version: t.version, title, body, enabled }), { success: "Template saved", onDone: onClose })}>
          Save template
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="tpl-title">Title</Label>
          <Input id="tpl-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} aria-invalid={Boolean(errors.title)} />
          {errors.title ? <p role="alert" className="text-sm text-destructive">{errors.title}</p> : null}
        </div>
        <TextArea id="tpl-body" label="Message" value={body} onChange={setBody} error={errors.body} maxLength={400} />
        <p className="flex items-center gap-1 text-sm text-muted-foreground"><LockIcon aria-hidden className="size-3.5" /> Lock screen: {t.lockScreen}</p>
        <div className="flex min-h-11 items-center gap-3">
          <Switch id="tpl-on" checked={enabled} onCheckedChange={(v) => setEnabled(Boolean(v))} />
          <Label htmlFor="tpl-on">Send this notification</Label>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Install guide -------------------------------------------------------------------------------------------------------

const GUIDES = [
  {
    key: "ios",
    title: "iPhone and iPad",
    steps: [
      "Open CollabMint in Safari.",
      "Tap Share, then Add to Home Screen, then Add.",
      "Open CollabMint from the new icon on your home screen. Push only works from the installed app (iOS 16.4 or later).",
      "Go to Notifications, then Settings and devices, and tap Turn on push. Tap Allow when iOS asks.",
      "Denied by mistake? Open Settings, then Notifications, then CollabMint, and turn on Allow Notifications.",
    ],
  },
  {
    key: "android",
    title: "Android",
    steps: [
      "Open CollabMint in Chrome.",
      "Tap the menu (three dots), then Install app or Add to Home screen.",
      "Turn on push in Notifications, then Settings and devices, and tap Allow.",
      "Denied by mistake? Long-press the CollabMint icon, tap App info, then Notifications, and allow them.",
    ],
  },
  {
    key: "desktop",
    title: "Desktop browsers (Chrome, Edge, Firefox, Safari)",
    steps: [
      "Optional: install the app from the install icon in the address bar (Chrome and Edge) or File, then Add to Dock (Safari).",
      "Turn on push in Notifications, then Settings and devices, and click Allow.",
      "Denied by mistake? Click the lock or settings icon next to the address, set Notifications to Allow, then reload.",
      "Your computer's Focus or Do Not Disturb mode can hide notifications even when CollabMint sends them.",
    ],
  },
];

export function InstallGuide() {
  return (
    <div className="space-y-4">
      <Alert role="status">
        <WifiOffIcon aria-hidden />
        <AlertTitle>Push isn&apos;t guaranteed</AlertTitle>
        <AlertDescription>A phone that is off, offline or in Do Not Disturb gets notifications late or not at all. Everything also appears in the app&apos;s notification inbox, so nothing is lost.</AlertDescription>
      </Alert>
      <div className="grid gap-4 lg:grid-cols-3">
        {GUIDES.map((g) => (
          <SectionCard key={g.key} title={g.title}>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {g.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </SectionCard>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Questions? See <Link href="/help/notifications#privacy" className="text-primary underline-offset-4 hover:underline">what notifications show on a locked phone</Link>.
      </p>
      <section id="privacy" aria-labelledby="privacy-h" className="rounded-card border bg-card p-4 text-sm">
        <h2 id="privacy-h" className="font-heading text-base font-semibold">What a locked phone shows</h2>
        <p className="mt-1 text-muted-foreground">Notifications about children, health or locations show only a general line, such as &quot;Bus update from your camp&quot;. Open the app to see the details. Bus alerts go only to the families and personnel on that ride.</p>
      </section>
    </div>
  );
}
