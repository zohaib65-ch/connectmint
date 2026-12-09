"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AtSignIcon,
  BellOffIcon,
  MegaphoneIcon,
  MessageSquarePlusIcon,
  MoreVerticalIcon,
  PinIcon,
  SearchIcon,
  UsersIcon,
} from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Avatar, AvatarFallback, AvatarGroup, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnline } from "@/hooks/use-online";
import type { Inbox, InboxRow, InboxTab } from "@/lib/api/domains/messaging/types";
import { listOutbox, onOutboxChange } from "@/lib/offline/outbox";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { cn } from "@/lib/utils";
import { BlockedPeopleDialog } from "@/features/wall/components/BlockedPeopleDialog";
import { loadInboxAction, markReadAction, setPreferencesAction } from "../actions";
import { inboxTabs } from "../labels";
import { NotificationLevelMenu } from "./NotificationLevelMenu";

type Props = { campId: string; base: string; timeZone: string; initial: Inbox; accountHref: string };

/** MSG-01: every conversation, newest activity first, with tabs, search, row actions and live updates. */
export function InboxPanel({ campId, base, timeZone, initial, accountHref }: Props) {
  const online = useOnline();
  const router = useRouter();
  const params = useParams<{ conversationId?: string }>();
  const [tab, setTab] = useState<InboxTab>("all");
  const [q, setQ] = useState("");
  const [inbox, setInbox] = useState(initial);
  const [rows, setRows] = useState(initial.items);
  const [error, setError] = useState(false);
  const [loading, startLoading] = useTransition();
  const [more, startMore] = useTransition();
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [queued, setQueued] = useState<Set<string>>(new Set());
  const [cachedAt] = useState(() => new Date());
  const first = useRef(true);

  const load = useCallback(
    (nextTab: InboxTab, nextQ: string) =>
      startLoading(async () => {
        const r = await loadInboxAction({ campId, tab: nextTab, q: nextQ || undefined }).catch(() => null);
        if (!r || !r.ok) return setError(true);
        setError(false);
        setInbox(r.data);
        setRows(r.data.items);
      }),
    [campId],
  );

  // Debounced server-side search; offline it filters the cached rows instead.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!online) return;
    const t = setTimeout(() => load(tab, q), 300);
    return () => clearTimeout(t);
  }, [tab, q, online, load]);

  useEffect(() => {
    const read = async () => {
      const list = await listOutbox().catch(() => []);
      setQueued(
        new Set(
          list
            .filter((i) => i.kind === "message" && i.campId === campId)
            .map((i) =>
              (i.payload as { target: string; targetId: string }).target === "group"
                ? `group:${(i.payload as { targetId: string }).targetId}`
                : (i.payload as { targetId: string }).targetId,
            ),
        ),
      );
    };
    void read();
    return onOutboxChange(() => void read());
  }, [campId]);

  useRealtime(
    (topic) => topic.startsWith("conversation:") || topic.startsWith("group:") || topic === "user:notifications",
    () => {
      if (online) load(tab, q);
    },
  );

  const visible = online ? rows : rows.filter((r) => !q || r.title.toLowerCase().includes(q.toLowerCase()));

  async function prefs(row: InboxRow, input: { pinned?: boolean; level?: InboxRow["level"]; mutedUntil?: string | null }, title: string) {
    const r = await setPreferencesAction({ campId, conversationId: row.id, ...input });
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't update the conversation.", type: "error" });
    toast.add({ title, type: "success" });
    load(tab, q);
  }

  async function toggleRead(row: InboxRow) {
    setRows((cur) => cur.map((x) => (x.id === row.id ? { ...x, unread: row.unread ? 0 : 1 } : x)));
    const r = await markReadAction({ campId, conversationId: row.id, unread: row.unread ? undefined : true });
    if (!r.ok) load(tab, q);
  }

  const hrefOf = (r: InboxRow) => (r.groupId ? `${base.replace(/\/messages$/, "")}/groups/${r.groupId}` : `${base}/${r.id}`);

  return (
    <section aria-labelledby="inbox-title" className="flex h-full flex-col">
      <OfflineBanner
        message={`You're offline. Showing messages from ${cachedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`}
      />
      <div className="flex items-center gap-2 border-b p-4">
        <h1 id="inbox-title" className="me-auto text-xl">
          Messages
        </h1>
        <Tooltip>
          <TooltipTrigger
            render={
              <ButtonLink
                href={`${base}/new`}
                size="icon"
                className="size-11"
                aria-label="New message"
                aria-disabled={!online || undefined}
                onClick={(e) => !online && e.preventDefault()}
              />
            }
          >
            <MessageSquarePlusIcon aria-hidden />
          </TooltipTrigger>
          <TooltipContent>{online ? "New message" : "You're offline. Connect to start a conversation."}</TooltipContent>
        </Tooltip>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label="Messages menu" />}>
            <MoreVerticalIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-60">
            <DropdownMenuItem onClick={() => router.push(`${base}/channels`)}>Channels and announcements</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setBlockedOpen(true)}>Blocked people</DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push(accountHref)}>Notification settings</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="space-y-3 border-b p-4">
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="text-base md:text-sm"
          />
        </InputGroup>
        {!online ? <p className="text-[13px] text-muted-foreground">Searching saved conversations</p> : null}
        <Tabs value={tab} onValueChange={(v) => setTab(v as InboxTab)}>
          <TabsList className="w-full">
            {inboxTabs.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="min-h-9 flex-1">
                {t.label}
                {inbox.unreadByTab[t.value] ? (
                  <Badge className="ms-1 h-5 min-w-5 px-1 tabular" aria-label={`${inbox.unreadByTab[t.value]} unread`}>
                    {inbox.unreadByTab[t.value]}
                  </Badge>
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={loading}>
        {error ? (
          <div className="p-4">
            <ErrorState
              title="We couldn't load your messages"
              description="Check your connection and try again."
              onRetry={() => load(tab, q)}
            />
          </div>
        ) : loading && !rows.length ? (
          <InboxSkeleton />
        ) : visible.length === 0 ? (
          <div className="p-4">
            {q ? (
              <EmptyState icon={SearchIcon} title="No results" description={`No conversations match '${q}'.`} />
            ) : tab === "channels" ? (
              <EmptyState
                icon={MegaphoneIcon}
                title="No channels yet"
                description="Camp channels you follow show here. No channels include you yet."
              />
            ) : (
              <EmptyState
                icon={MessageSquarePlusIcon}
                title="No conversations yet"
                description="Your conversations show here. You haven't messaged anyone yet. Start one with a neighbour, your committee or your household."
                action={
                  <ButtonLink href={`${base}/new`} className="h-11">
                    New message
                  </ButtonLink>
                }
              />
            )}
          </div>
        ) : (
          <ul aria-label="Conversations" className="divide-y">
            {visible.map((row) => (
              <li key={row.id} className="flex items-center">
                <Item
                  render={<Link href={hrefOf(row)} aria-current={params.conversationId === row.id ? "page" : undefined} />}
                  className={cn("min-w-0 flex-1 rounded-none px-4 py-3", params.conversationId === row.id && "bg-muted")}
                >
                  <ItemMedia>
                    <RowAvatar row={row} />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="w-full">
                      <span className={cn("truncate", row.unread > 0 && "font-semibold")}>{row.title}</span>
                      {row.pinned ? <PinIcon aria-label="Pinned" className="size-3.5 shrink-0 text-muted-foreground" /> : null}
                      {row.level === "muted" ? (
                        <BellOffIcon aria-label="Muted" className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : null}
                      <span className="ms-auto shrink-0 text-xs font-normal text-muted-foreground">
                        <DateText value={row.lastAt} format="relative" timeZone={timeZone} />
                      </span>
                    </ItemTitle>
                    <ItemDescription className="flex items-center gap-2">
                      <span className="truncate">{row.preview}</span>
                      {queued.has(row.id) ? <PendingSyncBadge state="queued" /> : null}
                      {row.mentioned ? (
                        <AtSignIcon aria-label="You were mentioned" className="ms-auto size-4 shrink-0 text-primary" />
                      ) : null}
                      {row.unread > 0 ? (
                        <Badge
                          className={cn("h-5 min-w-5 shrink-0 px-1 tabular", !row.mentioned && "ms-auto")}
                          variant={row.level === "muted" ? "secondary" : "default"}
                        >
                          <span className="sr-only">Unread messages: </span>
                          {row.unread}
                        </Badge>
                      ) : null}
                    </ItemDescription>
                  </ItemContent>
                </Item>
                {row.groupId ? null : (
                  <ItemActions className="pe-2">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${row.title}`} />}
                      >
                        <MoreVerticalIcon aria-hidden />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void toggleRead(row)}>
                          {row.unread ? "Mark as read" : "Mark as unread"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={!online}
                          onClick={() =>
                            void prefs(row, { pinned: !row.pinned }, row.pinned ? "Conversation unpinned" : "Conversation pinned")
                          }
                        >
                          {row.pinned ? "Unpin" : "Pin to top"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {row.level === "muted" ? (
                          <DropdownMenuItem
                            disabled={!online}
                            onClick={() => void prefs(row, { level: "all", mutedUntil: null }, "Notifications set to All messages")}
                          >
                            Unmute
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {row.level === "muted" ? null : (
                      <NotificationLevelMenu
                        level={row.level}
                        disabled={!online}
                        onChange={(level, mutedUntil) =>
                          void prefs(
                            row,
                            { level, mutedUntil: mutedUntil ?? null },
                            level === "muted"
                              ? "Conversation muted"
                              : `Notifications set to ${level === "all" ? "All messages" : "Mentions only"}`,
                          )
                        }
                        trigger={
                          <Button variant="ghost" size="icon" className="size-11" aria-label={`Mute ${row.title}`}>
                            <BellOffIcon aria-hidden />
                          </Button>
                        }
                      />
                    )}
                  </ItemActions>
                )}
              </li>
            ))}
          </ul>
        )}
        {inbox.nextCursor ? (
          <div className="p-4">
            <Button
              variant="outline"
              className="h-11 w-full"
              disabled={more || !online}
              onClick={() =>
                startMore(async () => {
                  const r = await loadInboxAction({ campId, tab, q: q || undefined, cursor: inbox.nextCursor });
                  if (r.ok) {
                    setRows((cur) => [...cur, ...r.data.items]);
                    setInbox(r.data);
                  }
                })
              }
            >
              Load more
            </Button>
          </div>
        ) : null}
      </div>
      <BlockedPeopleDialog campId={campId} open={blockedOpen} onOpenChange={setBlockedOpen} />
    </section>
  );
}

function RowAvatar({ row }: { row: InboxRow }) {
  if (row.kind === "channel")
    return (
      <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
        <MegaphoneIcon aria-hidden className="size-5" />
      </span>
    );
  if (row.kind === "resident_group")
    return (
      <Avatar className="size-10 rounded-tile">
        {row.avatarUrl ? <AvatarImage src={row.avatarUrl} alt="" /> : null}
        <AvatarFallback className="rounded-tile">
          <UsersIcon aria-hidden className="size-4" />
        </AvatarFallback>
      </Avatar>
    );
  if (row.kind === "group")
    return (
      <AvatarGroup>
        {row.members.slice(0, 2).map((m) => (
          <Avatar key={m.id} className="size-8">
            <AvatarFallback className="bg-muted">
              <PersonPlaceholder />
            </AvatarFallback>
          </Avatar>
        ))}
      </AvatarGroup>
    );
  const other = row.members[0];
  return (
    <Avatar className="size-10">
      {other?.avatarUrl ? <AvatarImage src={other.avatarUrl} alt="" /> : null}
      <AvatarFallback className="bg-muted">
        <PersonPlaceholder />
      </AvatarFallback>
    </Avatar>
  );
}

export function InboxSkeleton() {
  return (
    <div role="status" aria-label="Loading conversations" className="divide-y">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-5/6" />
          </div>
          <Skeleton className="h-3 w-8" />
        </div>
      ))}
    </div>
  );
}
