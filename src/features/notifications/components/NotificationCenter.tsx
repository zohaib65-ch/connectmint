"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BellIcon,
  BellOffIcon,
  BusFrontIcon,
  CalendarDaysIcon,
  CheckCheckIcon,
  CircleAlertIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  MoreVerticalIcon,
  UsersRoundIcon,
  WalletIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AppNotification, MuteDuration, NotificationCategory, NotificationPage } from "@/lib/api/types";
import { addDaysToLocalDate, formatFromNow, formatInZone, localDateInZone } from "@/lib/format/date";
import { useOnline } from "@/hooks/use-online";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { cn } from "@/lib/utils";
import { loadNotificationsAction, markNotificationsReadAction, muteNotificationsAction } from "../actions";

type Filter = "all" | "unread" | "urgent";

const categoryIcon: Record<NotificationCategory, LucideIcon> = {
  bus: BusFrontIcon,
  events: CalendarDaysIcon,
  messages: MessageSquareIcon,
  finance: WalletIcon,
  maintenance: WrenchIcon,
  committees: UsersRoundIcon,
  camp: MegaphoneIcon,
  safety: CircleAlertIcon,
};

const categoryName: Record<NotificationCategory, string> = {
  bus: "bus",
  events: "event",
  messages: "message",
  finance: "finance",
  maintenance: "maintenance",
  committees: "committee",
  camp: "camp",
  safety: "safety",
};

const empty: Record<Filter, string> = {
  all: "Notifications about your camp show here. You don't have any yet.",
  unread: "You're all caught up. New notifications will show here.",
  urgent: "Urgent notices show here. There are none right now.",
};

const OFFLINE = "You're offline. Connect to update your notifications.";

/** Tell the bell in the top bar about the new unread count. */
const broadcastUnread = (count: number) => window.dispatchEvent(new CustomEvent("connectmint:unread", { detail: count }));

export function NotificationCenter({
  campId,
  base,
  filter,
  initial,
  timeZone,
}: {
  campId: string;
  base: string;
  filter: Filter;
  initial: NotificationPage;
  timeZone: string;
}) {
  const router = useRouter();
  const online = useOnline();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [unread, setUnread] = useState(initial.unreadCount);
  const [incoming, setIncoming] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [muting, setMuting] = useState<AppNotification | null>(null);
  const [loadingMore, startLoadMore] = useTransition();
  const [markingAll, startMarkAll] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    broadcastUnread(unread);
  }, [unread]);

  const refetchTop = async () => {
    const r = await loadNotificationsAction({ campId, filter, cursor: null });
    if (!r.ok) return;
    setItems((current) => {
      const ids = new Set(current.map((i) => i.id));
      return [...r.data.items.filter((i) => !ids.has(i.id)), ...current];
    });
    setUnread(r.data.unreadCount);
  };

  // Real-time: insert at the top, or count into the pill when the user has scrolled away (no scroll jump).
  useRealtime(
    (t) => t.startsWith("user:"),
    (event) => {
      if (event.type === "notifications.read") {
        setUnread((event.data as { unreadCount: number }).unreadCount);
        return;
      }
      if (event.type !== "notification.created") return;
      const data = event.data as { title: string; urgent: boolean };
      if (data.urgent) setAnnounce(`Urgent notification: ${data.title}`);
      setUnread((u) => u + 1);
      const atTop = (topRef.current?.getBoundingClientRect().top ?? 0) >= -50;
      if (atTop) void refetchTop();
      else setIncoming((n) => n + 1);
    },
  );

  const markRead = async (ids: string[]) => {
    const before = items;
    setItems((cur) => cur.map((i) => (ids.includes(i.id) ? { ...i, read: true } : i)));
    const r = await markNotificationsReadAction({ campId, ids });
    if (r.ok) setUnread(r.data.unreadCount);
    else setItems(before);
  };

  const open = (n: AppNotification) => {
    if (!n.read && online) void markRead([n.id]);
    router.push(`${base}${n.deepLink}`);
  };

  const groups = groupByDay(items, timeZone);

  return (
    <div ref={topRef} className="mx-auto max-w-[720px] space-y-4">
      <p aria-live="assertive" className="sr-only">
        {announce}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          className="h-11"
          disabled={!online || unread === 0 || markingAll}
          title={unread === 0 ? "Everything is already read" : !online ? OFFLINE : undefined}
          onClick={() =>
            startMarkAll(async () => {
              const r = await markNotificationsReadAction({ campId, ids: "all" });
              if (r.ok) {
                setItems((cur) => cur.map((i) => ({ ...i, read: true })));
                setUnread(r.data.unreadCount);
                toast.add({ title: "All notifications marked as read", type: "success" });
              } else toast.add({ title: "Not marked as read", description: "Check your connection and try again.", type: "error" });
            })
          }
        >
          {markingAll ? <Spinner /> : <CheckCheckIcon aria-hidden />}
          Mark all as read
        </Button>
        <ButtonLink href={`${base}/account?tab=notifications`} variant="ghost" className="h-11">
          Preferences
        </ButtonLink>
        {unread === 0 ? <span className="text-sm text-muted-foreground">Everything is already read</span> : null}
      </div>
      {!online ? <p className="text-sm text-muted-foreground">{OFFLINE}</p> : null}
      <PushPrompt base={base} />
      <nav aria-label="Filter notifications" className="flex gap-1 border-b">
        {(["all", "unread", "urgent"] as const).map((f) => (
          <Link
            key={f}
            href={`?filter=${f}`}
            aria-current={filter === f ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex h-11 items-center border-b-2 px-3 text-sm font-medium",
              filter === f ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {f === "all" ? "All" : f === "unread" ? `Unread (${unread})` : "Urgent"}
          </Link>
        ))}
      </nav>
      {incoming > 0 ? (
        <div className="sticky top-16 z-10 flex justify-center">
          <Button
            className="h-11 rounded-full shadow"
            onClick={() => {
              setIncoming(0);
              void refetchTop();
              topRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            New notifications
          </Button>
        </div>
      ) : null}
      {items.length === 0 ? (
        <EmptyState icon={BellIcon} title="No notifications" description={empty[filter]} />
      ) : (
        groups.map(([label, rows]) => (
          <section key={label} aria-label={label} className="space-y-1">
            <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
            <ul className="divide-y overflow-hidden rounded-card border bg-card">
              {rows.map((n) => (
                <NotificationRow
                  key={n.id}
                  n={n}
                  base={base}
                  online={online}
                  onOpen={() => open(n)}
                  onMarkRead={() => void markRead([n.id])}
                  onMute={() => setMuting(n)}
                />
              ))}
            </ul>
          </section>
        ))
      )}
      {cursor ? (
        <Button
          variant="outline"
          className="h-11 w-full"
          disabled={!online || loadingMore}
          onClick={() =>
            startLoadMore(async () => {
              const r = await loadNotificationsAction({ campId, filter, cursor });
              if (r.ok) {
                setItems((cur) => [...cur, ...r.data.items.filter((i) => !cur.some((c) => c.id === i.id))]);
                setCursor(r.data.nextCursor);
              }
            })
          }
        >
          {loadingMore ? <Spinner /> : null}
          Load more
        </Button>
      ) : null}
      {muting ? <MuteDialog campId={campId} notification={muting} onClose={() => setMuting(null)} /> : null}
    </div>
  );
}

function groupByDay(items: AppNotification[], tz: string): [string, AppNotification[]][] {
  const today = localDateInZone(new Date(), tz);
  const yesterday = addDaysToLocalDate(today, -1);
  const map = new Map<string, AppNotification[]>();
  for (const n of items) {
    const d = localDateInZone(n.createdAt, tz);
    const label = d === today ? "Today" : d === yesterday ? "Yesterday" : formatInZone(d, "dateLong", tz);
    map.set(label, [...(map.get(label) ?? []), n]);
  }
  return [...map.entries()];
}

function NotificationRow({
  n,
  base,
  online,
  onOpen,
  onMarkRead,
  onMute,
}: {
  n: AppNotification;
  base: string;
  online: boolean;
  onOpen: () => void;
  onMarkRead: () => void;
  onMute: () => void;
}) {
  const Icon = categoryIcon[n.category];
  const [now] = useState(() => new Date());
  return (
    <li className={cn("flex items-start gap-3 px-4 py-3", !n.read && "bg-info-soft/40")}>
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon aria-hidden className="size-4" />
      </span>
      <Button
        variant="ghost"
        onClick={onOpen}
        className="h-auto min-w-0 flex-1 flex-col items-stretch gap-0 px-0 py-0 text-left font-normal whitespace-normal hover:bg-transparent"
      >
        <span className={cn("block", n.read ? "font-normal" : "font-semibold")}>
          {n.read ? null : <span className="sr-only">Unread: </span>}
          {n.title}
        </span>
        <span className="block truncate text-sm text-muted-foreground">{n.body}</span>
        <span className="mt-1 flex items-center gap-2 text-[13px] text-muted-foreground">
          <time dateTime={n.createdAt}>{formatFromNow(n.createdAt, now)}</time>
          {n.urgent ? <StatusBadge status="emergency" label="Urgent" size="sm" /> : null}
        </span>
      </Button>
      {n.read ? null : <span aria-hidden className="mt-2 size-2.5 shrink-0 rounded-full bg-info" />}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`More actions for ${n.title}`} />}
        >
          <MoreVerticalIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {n.read ? null : (
            <DropdownMenuItem disabled={!online} onClick={onMarkRead}>
              Mark as read
            </DropdownMenuItem>
          )}
          {n.muteTarget && n.category !== "safety" ? (
            <DropdownMenuItem disabled={!online} onClick={onMute}>
              Mute {n.muteTarget.label}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem render={<Link href={`${base}/account?tab=notifications&category=${n.category}`} />}>
            Turn off {categoryName[n.category]} notifications
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function MuteDialog({ campId, notification, onClose }: { campId: string; notification: AppNotification; onClose: () => void }) {
  const [duration, setDuration] = useState<MuteDuration | null>("8h");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = notification.muteTarget?.label ?? "this source";
  const submit = () =>
    start(async () => {
      if (!duration) {
        setError("Choose how long to mute.");
        return;
      }
      const r = await muteNotificationsAction({ campId, notificationId: notification.id, duration });
      if (r.ok) {
        toast.add({ title: `${r.data.label} muted`, type: "success" });
        onClose();
      } else if (r.problem.code === "safety_unmutable") setError("Safety alerts can't be muted.");
      else setError(r.problem.errors?.[0]?.message ?? r.problem.detail ?? "That didn't work. Try again.");
    });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Mute ${label}`}
      description="You won't get notifications from this source for the time you choose."
      footer={
        <>
          <Button variant="ghost" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button className="h-11" onClick={submit} disabled={pending}>
            {pending ? <Spinner /> : <BellOffIcon aria-hidden />}
            Mute
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2" aria-describedby={error ? "mute-error" : undefined}>
        <legend className="mb-2 text-sm font-medium">Mute for</legend>
        <ToggleGroup
          variant="outline"
          aria-label="Mute for"
          value={duration ? [duration] : []}
          onValueChange={(v) => setDuration((v[0] as MuteDuration | undefined) ?? null)}
          className="flex-wrap"
        >
          <ToggleGroupItem value="8h" className="h-11 px-3">
            8 hours
          </ToggleGroupItem>
          <ToggleGroupItem value="1w" className="h-11 px-3">
            1 week
          </ToggleGroupItem>
          <ToggleGroupItem value="forever" className="h-11 px-3">
            Until I turn it back on
          </ToggleGroupItem>
        </ToggleGroup>
        {error ? (
          <p id="mute-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </fieldset>
    </ResponsiveDialog>
  );
}

const PUSH_KEY = "connectmint:push-prompt-dismissed";

function PushPrompt({ base }: { base: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(PUSH_KEY) === "1";
    } catch {
      // storage blocked
    }
    const supported = "Notification" in window && "serviceWorker" in navigator;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only capability check
    if (supported && Notification.permission === "default" && !dismissed) setShow(true);
  }, []);
  if (!show) return null;
  return (
    <Alert>
      <BellIcon aria-hidden />
      <AlertTitle>Push notifications</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>Get urgent notices on this device, even when ConnectMint is closed.</p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`${base}/account?tab=notifications`} size="sm" className="h-11">
            Turn on push notifications
          </ButtonLink>
          <Button
            variant="ghost"
            size="sm"
            className="h-11"
            onClick={() => {
              try {
                localStorage.setItem(PUSH_KEY, "1");
              } catch {
                // storage blocked: hide for this visit only
              }
              setShow(false);
            }}
          >
            Not now
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
