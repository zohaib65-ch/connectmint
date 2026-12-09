"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClockIcon, ClockIcon, PinIcon, SearchIcon, SparklesIcon, UsersIcon, VoteIcon, XIcon } from "lucide-react";
import { ChatThread } from "@/components/shared/feeds/ChatThread";
import { Composer } from "@/components/shared/feeds/Composer";
import { MediaViewer } from "@/components/shared/feeds/MediaViewer";
import type { ChatMenuAction, ChatMessage } from "@/components/shared/feeds/types";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { GroupDetail, GroupEvent, GroupMember, GroupMessagePage, GroupPoll, PollInput, ScheduledMessage, StickerPack } from "@/lib/api/domains/groups/types";
import type { ThreadMessage } from "@/lib/api/domains/messaging/types";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { blockAction } from "../../messaging/actions";
import { mediaItems } from "../../messaging/adapters";
import { ChatReportDialog } from "../../messaging/components/ChatReportDialog";
import { ThreadSearchSheet } from "../../messaging/components/ThreadSearchSheet";
import { ATTACH_ACCEPT, MESSAGE_MAX } from "../../messaging/labels";
import { uploadChatFiles } from "../../messaging/upload";
import { useThread } from "../../messaging/use-thread";
import {
  deleteGroupMessageAction,
  editGroupMessageAction,
  groupReactAction,
  loadGroupThreadAction,
  markGroupReadAction,
  reportGroupContentAction,
  searchGroupAction,
  sendGroupMessageAction,
  setPinAction,
} from "../actions";
import { AiPanel, MembersSheet, PollComposerDialog, ScheduleDialog, ScheduledSheet, StickerPicker } from "./GroupChatDialogs";
import { GroupEventEmbed, GroupPollEmbed } from "./GroupEmbeds";

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  me: { id: string; name: string };
  group: GroupDetail;
  page: GroupMessagePage;
  members: GroupMember[];
  stickers: StickerPack[];
  features: readonly string[];
  around?: string;
};

const slowLabel = (s: number) => (s >= 60 ? `${s / 60} minute${s === 60 ? "" : "s"}` : `${s} seconds`);

/** GRP-03: group chat with replies, reactions, mentions, pins, polls, events, stickers, scheduling and AI. */
export function GroupChat({ campId, base, timeZone, me, group: initialGroup, page: initialPage, members, stickers, features, around }: Props) {
  const [group, setGroup] = useState(initialGroup);
  const [page, setPage] = useState(initialPage);
  const [polls, setPolls] = useState<Record<string, GroupPoll>>(initialPage.polls);
  const [events, setEvents] = useState<Record<string, GroupEvent>>(initialPage.events);
  const [gone, setGone] = useState(false);
  const [highlight, setHighlight] = useState(around);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState<{ m: ChatMessage; moderator: boolean } | null>(null);
  const [blocking, setBlocking] = useState<{ id: string; name: string } | null>(null);
  const [reporting, setReporting] = useState<{ messageId?: string; subject: string } | null>(null);
  const [panel, setPanel] = useState<"search" | "members" | "scheduled" | "ai" | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollDraft, setPollDraft] = useState<PollInput | undefined>(undefined);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingScheduled, setEditingScheduled] = useState<ScheduledMessage | null>(null);
  const [announce, setAnnounce] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [pinIndex, setPinIndex] = useState(0);
  const [loadingEarlier, setLoadingEarlier] = useState(false);

  const thread = useThread({
    campId,
    target: "group",
    targetId: group.id,
    me,
    initial: page.items,
    send: (message, key) => sendGroupMessageAction({ campId, groupId: group.id, idempotencyKey: key, message }),
  });
  const { online, messages, items, setItems } = thread;
  const ctx = { campId, groupId: group.id, timeZone, online };

  // Slow mode: start the countdown the server reports (adjusting state during render).
  const [slowSeen, setSlowSeen] = useState<number | undefined>(undefined);
  if (group.slowWaitSeconds !== slowSeen) {
    setSlowSeen(group.slowWaitSeconds);
    if (group.slowWaitSeconds) thread.setWait(group.slowWaitSeconds);
  }

  const reload = useCallback(
    async (opts: { around?: string } = {}) => {
      const r = await loadGroupThreadAction({ campId, groupId: group.id, around: opts.around });
      if (!r.ok) {
        if (r.problem.status === 403 || r.problem.status === 404) setGone(true);
        return;
      }
      setGroup(r.data.group);
      setPage(r.data.page);
      setPolls((p) => ({ ...p, ...r.data.page.polls }));
      setEvents((e) => ({ ...e, ...r.data.page.events }));
      setItems(r.data.page.items);
    },
    [campId, group.id, setItems],
  );

  useRealtime(`group:${group.id}`, (event) => {
    const data = (event.data ?? {}) as { userId?: string };
    if ((event.type === "member.removed" || event.type === "member.banned") && data.userId === me.id) return setGone(true);
    if (event.type === "group.deleted") return setGone(true);
    if (event.actor === me.id && event.type === "message.created") return;
    void reload();
  });

  const lastId = items.at(-1)?.id;
  useEffect(() => {
    if (!lastId || !online) return;
    const t = setTimeout(() => void markGroupReadAction({ campId, groupId: group.id }), 1000);
    return () => clearTimeout(t);
  }, [lastId, online, campId, group.id]);

  const media = useMemo(() => mediaItems(messages), [messages]);
  const byId = useMemo(() => new Map(items.map((m) => [m.id, m])), [items]);
  const pinned = page.pins.map((id) => byId.get(id)).filter((m): m is ThreadMessage => Boolean(m));
  const currentPin = pinned.length ? pinned[Math.min(pinIndex, pinned.length - 1)] : undefined;

  if (gone)
    return <PermissionDenied reason="You're no longer a member of this group, or it was deleted." backHref={`${base}/groups`} backLabel="Back to groups" />;

  async function onSend(text: string, files: File[]) {
    if (editing) {
      const current = items.find((m) => m.id === editing.id);
      const r = await editGroupMessageAction({ campId, groupId: group.id, messageId: editing.id, body: text, version: current?.version ?? 1 });
      if (!r.ok) {
        toast.add({ title: r.problem.detail ?? "Couldn't edit the message.", type: "error" });
        if (r.problem.status === 412) void reload();
        throw new Error("handled");
      }
      setItems((cur) => cur.map((m) => (m.id === r.data.id ? r.data : m)));
      setEditing(null);
      return;
    }
    let attachments: Awaited<ReturnType<typeof uploadChatFiles>> = [];
    if (files.length) {
      if (!online) {
        toast.add({ title: "Connect to add photos, videos or files.", type: "error" });
        throw new Error("handled");
      }
      attachments = await uploadChatFiles(campId, files, { videoMb: 100 });
      if (attachments === null) throw new Error("handled");
    }
    if (announce && !online) {
      toast.add({ title: "You're offline. Announcements can't be queued.", type: "error" });
      throw new Error("handled");
    }
    const mentions = members.filter((m) => text.includes(`@${m.person.name}`)).map((m) => m.person.id);
    const sent = await thread.sendText({ body: text, replyToId: reply?.id, attachments, mentions, announcement: announce ? "normal" : undefined });
    if (sent === null && (attachments?.length || announce)) throw new Error("handled");
    if (group.posting.slowMode && sent) thread.setWait(group.posting.slowMode);
    setReply(null);
    setAnnounce(false);
  }

  async function sendSticker(stickerId: string) {
    if (!online) return toast.add({ title: "Connect to send stickers.", type: "error" });
    await thread.sendText({ body: "", stickerId });
  }

  async function react(messageId: string, emoji: string) {
    if (!online) return toast.add({ title: "You're offline. Connect to react.", type: "error" });
    const current = items.find((m) => m.id === messageId);
    const on = !current?.reactions.some((r) => r.emoji === emoji && r.mine);
    const r = await groupReactAction({ campId, groupId: group.id, messageId, emoji, on });
    if (r.ok) setItems((cur) => cur.map((m) => (m.id === r.data.id ? r.data : m)));
    else toast.add({ title: r.problem.detail ?? "Couldn't react.", type: "error" });
  }

  async function pin(messageId: string, on: boolean) {
    const r = await setPinAction({ campId, groupId: group.id, messageId, pinned: on });
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't change the pin.", type: "error" });
    setPage((p) => ({ ...p, pins: r.data.pins }));
    toast.add({ title: on ? "Message pinned" : "Message unpinned", type: "success" });
  }

  function menuFor(m: ChatMessage, own: boolean): ChatMenuAction[] {
    if (thread.isPending(m.id)) return [{ label: "Delete", destructive: true, onSelect: () => void thread.discard(m.id) }];
    const actions: ChatMenuAction[] = [];
    if (m.body) actions.push({ label: "Copy text", onSelect: () => void navigator.clipboard.writeText(m.body).then(() => toast.add({ title: "Copied", type: "success" })) });
    if (group.canModerate) {
      const isPinned = page.pins.includes(m.id);
      actions.push({ label: isPinned ? "Unpin" : "Pin", disabled: !online, onSelect: () => void pin(m.id, !isPinned) });
    }
    if (!own) {
      actions.push({ label: "Report", disabled: !online, onSelect: () => setReporting({ messageId: m.id, subject: "message" }) });
      if (group.canModerate) actions.push({ label: "Remove message", destructive: true, disabled: !online, onSelect: () => setDeleting({ m, moderator: true }) });
      actions.push({ label: `Block ${m.author.name}`, destructive: true, disabled: !online, onSelect: () => setBlocking(m.author) });
    }
    return actions;
  }

  function renderEmbed(m: ChatMessage) {
    const src = byId.get(m.id);
    if (src?.pollId && polls[src.pollId]) return <GroupPollEmbed poll={polls[src.pollId]!} ctx={ctx} onChange={(p) => setPolls((cur) => ({ ...cur, [p.id]: p }))} />;
    if (src?.eventId && events[src.eventId]) return <GroupEventEmbed event={events[src.eventId]!} ctx={ctx} onChange={(e) => setEvents((cur) => ({ ...cur, [e.id]: e }))} />;
    return null;
  }

  const seen = page.seen
    ? {
        messageId: page.seen.messageId,
        label: (
          <Tooltip>
            <TooltipTrigger render={<span className="cursor-default underline decoration-dotted underline-offset-2" tabIndex={0} />}>Seen by {page.seen.count}</TooltipTrigger>
            <TooltipContent>{page.seen.names.join(", ") || "No one yet"}</TooltipContent>
          </Tooltip>
        ),
      }
    : null;

  const blockText =
    group.postBlock === "archived"
      ? "This group is archived. You can read it, but no one can post."
      : group.postBlock === "staff_only"
        ? "Only admins and moderators can post in this group."
        : null;
  const waitText = thread.wait ? (group.posting.slowMode ? `Slow mode is on. You can send again in ${thread.wait} seconds.` : `You're sending messages quickly. Try again in ${thread.wait} seconds.`) : undefined;

  const tools = (
    <>
      <StickerPicker packs={stickers} disabled={!online || Boolean(editing) || Boolean(thread.wait)} onPick={(id) => void sendSticker(id)} />
      {group.canCreatePoll ? (
        <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Create a poll" disabled={!online || Boolean(editing)} onClick={() => (setPollDraft(undefined), setPollOpen(true))}>
          <VoteIcon aria-hidden />
        </Button>
      ) : null}
      <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Schedule a message" disabled={!online || Boolean(editing)} onClick={() => (setEditingScheduled(null), setScheduleOpen(true))}>
        <ClockIcon aria-hidden />
      </Button>
    </>
  );

  return (
    <section aria-label={`${group.name} chat`} className="flex h-[calc(100svh-15rem)] min-h-[480px] flex-col overflow-hidden rounded-card border bg-card">
      <OfflineBanner message="You're offline. Recent messages are saved and new text messages will send when you reconnect." />
      <div className="flex items-center gap-1 border-b px-2 py-1">
        {group.posting.slowMode ? (
          <span className="flex items-center gap-1 px-2 text-xs text-muted-foreground">
            <ClockIcon aria-hidden className="size-3.5" />
            Slow mode: one message every {slowLabel(group.posting.slowMode)}
          </span>
        ) : null}
        <span className="ms-auto" />
        <Button variant="ghost" size="icon" className="size-11" aria-label="Search this group" onClick={() => setPanel("search")}>
          <SearchIcon aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Members" onClick={() => setPanel("members")}>
          <UsersIcon aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Scheduled messages" onClick={() => setPanel("scheduled")}>
          <CalendarClockIcon aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-11" aria-label="AI help" onClick={() => setPanel("ai")}>
          <SparklesIcon aria-hidden />
        </Button>
      </div>
      {currentPin ? (
        <div className="flex items-center gap-2 border-b bg-muted px-3 py-2 text-sm">
          <PinIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <Button
            variant="ghost"
            className="h-auto min-w-0 flex-1 justify-start px-1 py-1 text-start font-normal"
            onClick={() => {
              setHighlight(currentPin.id);
              setPinIndex((i) => (i + 1) % pinned.length);
            }}
            aria-label={`Pinned message ${Math.min(pinIndex, pinned.length - 1) + 1} of ${pinned.length}. Show it.`}
          >
            <span className="truncate">
              {currentPin.announcement ? "Announcement: " : ""}
              {currentPin.body || "Attachment"}
            </span>
          </Button>
          {pinned.length > 1 ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              {Math.min(pinIndex, pinned.length - 1) + 1}/{pinned.length}
            </span>
          ) : null}
          {group.canModerate ? (
            <Button variant="ghost" size="icon" className="size-9" aria-label="Unpin" disabled={!online} onClick={() => void pin(currentPin.id, false)}>
              <XIcon aria-hidden />
            </Button>
          ) : null}
        </div>
      ) : null}
      <ChatThread
        className="relative min-h-0 flex-1"
        messages={messages}
        currentUserId={me.id}
        timeZone={timeZone}
        pinnedIds={page.pins}
        highlightId={highlight}
        seen={seen}
        before={
          page.hasBefore ? (
            <Button
              variant="outline"
              className="mx-auto h-11"
              disabled={loadingEarlier || !online}
              onClick={async () => {
                setLoadingEarlier(true);
                const r = await loadGroupThreadAction({ campId, groupId: group.id, before: items[0]?.id });
                setLoadingEarlier(false);
                if (r.ok) {
                  setItems((cur) => [...r.data.page.items.filter((m) => !cur.some((c) => c.id === m.id)), ...cur]);
                  setPolls((p) => ({ ...p, ...r.data.page.polls }));
                  setEvents((e) => ({ ...e, ...r.data.page.events }));
                  setPage((p) => ({ ...p, hasBefore: r.data.page.hasBefore }));
                }
              }}
            >
              Load earlier messages
            </Button>
          ) : null
        }
        empty={<p className="m-auto max-w-sm py-12 text-center text-muted-foreground">No messages yet. Say hello to the group, or start a poll.</p>}
        onReact={(id, emoji) => void react(id, emoji)}
        onReply={(m) => {
          setEditing(null);
          setReply(m);
        }}
        onEdit={(m) => {
          if (!online) return toast.add({ title: "You're offline. Connect to edit.", type: "error" });
          setReply(null);
          setEditing(m);
        }}
        onDelete={(m) => (thread.isPending(m.id) ? void thread.discard(m.id) : online ? setDeleting({ m, moderator: false }) : toast.add({ title: "You're offline. Connect to delete.", type: "error" }))}
        onRetry={(m) => void thread.retry(m.id)}
        menuFor={menuFor}
        renderEmbed={renderEmbed}
        onOpenMedia={(_, a) => setViewer(Math.max(0, media.findIndex((x) => x.id === a.id)))}
        readOnly={!group.canPost && group.postBlock !== "slow_mode"}
      />
      {group.canPost || group.postBlock === "slow_mode" ? (
        <Composer
          key={editing ? `edit-${editing.id}` : "new"}
          onSend={onSend}
          initialText={editing?.body ?? ""}
          submitLabel={editing ? "Save" : announce ? "Post announcement" : "Send"}
          maxLength={MESSAGE_MAX}
          placeholder="Write a message"
          allowAttachments={online && !editing}
          accept={ATTACH_ACCEPT}
          allowVoice={online && !editing}
          voiceMaxSeconds={300}
          mentions={members.filter((m) => m.person.id !== me.id).map((m) => m.person)}
          tools={tools}
          note={!online ? "Connect to add photos, videos, files or voice notes." : waitText}
          disabledReason={waitText}
          context={
            reply || editing ? (
              <div className="flex items-center gap-2 rounded-control bg-muted px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{editing ? "Editing message" : `Replying to ${reply!.author.name}: ${reply!.body || "Attachment"}`}</span>
                <Button variant="ghost" size="icon" className="size-9" aria-label={editing ? "Cancel editing" : "Cancel reply"} onClick={() => (editing ? setEditing(null) : setReply(null))}>
                  <XIcon aria-hidden />
                </Button>
              </div>
            ) : group.isAdmin ? (
              <div className="flex items-center gap-2">
                <Switch id="group-announce" checked={announce} onCheckedChange={setAnnounce} />
                <Label htmlFor="group-announce">Post as a group announcement</Label>
              </div>
            ) : null
          }
        />
      ) : blockText ? (
        <div className="border-t bg-muted px-4 py-3 text-sm" role="status">
          {blockText}
        </div>
      ) : null}

      <ThreadSearchSheet
        open={panel === "search"}
        onOpenChange={(o) => setPanel(o ? "search" : null)}
        timeZone={timeZone}
        search={(q) => searchGroupAction({ campId, groupId: group.id, q })}
        onPick={async (m) => {
          setPanel(null);
          if (!items.some((x) => x.id === m.id)) await reload({ around: m.id });
          setHighlight(m.id);
        }}
      />
      <MembersSheet open={panel === "members"} onOpenChange={(o) => setPanel(o ? "members" : null)} members={members} settingsHref={group.canModerate ? `${base}/groups/${group.id}/settings?section=members` : undefined} />
      <ScheduledSheet
        open={panel === "scheduled"}
        onOpenChange={(o) => setPanel(o ? "scheduled" : null)}
        ctx={ctx}
        onEdit={(m) => {
          setPanel(null);
          setEditingScheduled(m);
          setScheduleOpen(true);
        }}
      />
      <AiPanel
        open={panel === "ai"}
        onOpenChange={(o) => setPanel(o ? "ai" : null)}
        ctx={ctx}
        group={group}
        features={features}
        billingHref={`${base}/admin/billing`}
        onUsePoll={(p) => {
          setPanel(null);
          setPollDraft(p);
          setPollOpen(true);
        }}
        onChanged={() => void reload()}
      />
      <PollComposerDialog open={pollOpen} onOpenChange={setPollOpen} ctx={ctx} initial={pollDraft} onCreated={() => void reload()} />
      <ScheduleDialog open={scheduleOpen} onOpenChange={setScheduleOpen} ctx={ctx} canAnnounce={group.isAdmin} editing={editingScheduled} onSaved={() => void reload()} />
      <MediaViewer items={media} open={viewer !== null} onOpenChange={(o) => !o && setViewer(null)} index={viewer ?? 0} onIndexChange={setViewer} downloadable={online} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting?.moderator ? "Remove this message?" : "Delete this message?"}
        description={deleting?.moderator ? "Members will see “Removed by a moderator”. The author isn't told who removed it." : "Everyone in the group will see that a message was deleted."}
        confirmLabel={deleting?.moderator ? "Remove" : "Delete"}
        tone="destructive"
        onConfirm={async () => {
          if (!deleting) return;
          const r = await deleteGroupMessageAction({ campId, groupId: group.id, messageId: deleting.m.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't delete the message.", type: "error" });
            return false;
          }
          const byMod = r.data.removedByModerator;
          setItems((cur) => cur.map((m) => (m.id === deleting.m.id ? { ...m, deleted: !byMod, removedByModerator: byMod, body: "", attachments: [], reactions: [] } : m)));
          toast.add({ title: byMod ? "Message removed" : "Message deleted", type: "success" });
          setDeleting(null);
        }}
      />
      <ConfirmDialog
        open={blocking !== null}
        onOpenChange={(o) => !o && setBlocking(null)}
        title={`Block ${blocking?.name ?? ""}?`}
        description="Their messages in this group are hidden behind “Show”, and they can't message you directly."
        confirmLabel="Block"
        tone="destructive"
        onConfirm={async () => {
          if (!blocking) return;
          const r = await blockAction({ campId, personId: blocking.id, block: true });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't block.", type: "error" });
            return false;
          }
          toast.add({ title: `${blocking.name} blocked`, type: "success" });
          setBlocking(null);
          void reload();
        }}
      />
      <ChatReportDialog
        open={reporting !== null}
        onOpenChange={(o) => !o && setReporting(null)}
        subject={reporting?.subject ?? "message"}
        allowContext={Boolean(reporting?.messageId)}
        onSubmit={async (values) => {
          const r = await reportGroupContentAction({
            campId,
            groupId: group.id,
            messageId: reporting?.messageId,
            category: values.category,
            details: values.details || undefined,
            includeContext: values.includeContext,
          });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't send the report.", type: "error" });
            return false;
          }
          toast.add({
            title: values.category === "safety" ? "Report sent to the camp's safeguarding team." : "Report sent to the group's moderators.",
            type: "success",
          });
          return true;
        }}
      />
    </section>
  );
}
