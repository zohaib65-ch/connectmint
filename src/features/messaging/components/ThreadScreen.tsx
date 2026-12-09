"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, BellIcon, BellOffIcon, AtSignIcon, InfoIcon, MegaphoneIcon, SearchIcon, XIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ChatThread } from "@/components/shared/feeds/ChatThread";
import { Composer } from "@/components/shared/feeds/Composer";
import { MediaViewer } from "@/components/shared/feeds/MediaViewer";
import type { ChatMenuAction, ChatMessage } from "@/components/shared/feeds/types";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Conversation, MessagePage, ThreadMessage } from "@/lib/api/domains/messaging/types";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import {
  blockAction,
  deleteMessageAction,
  editMessageAction,
  loadThreadAction,
  markReadAction,
  reactAction,
  reportAction,
  sendMessageAction,
  setPreferencesAction,
} from "../actions";
import { mediaItems, newKey } from "../adapters";
import { blockNotice, levelLabels, MESSAGE_MAX } from "../labels";
import { uploadChatFiles } from "../upload";
import { useThread } from "../use-thread";
import { ChatReportDialog } from "./ChatReportDialog";
import { ConversationInfoSheet } from "./ConversationInfoSheet";
import { NotificationLevelMenu } from "./NotificationLevelMenu";
import { ThreadSearchSheet } from "./ThreadSearchSheet";

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  me: { id: string; name: string };
  conversation: Conversation;
  page: MessagePage;
  around?: string;
};

/** MSG-02: one conversation with optimistic sending, offline queue, actions, info and search. */
export function ThreadScreen({ campId, base, timeZone, me, conversation: initialConv, page: initialPage, around }: Props) {
  const router = useRouter();
  const [conv, setConv] = useState(initialConv);
  const [page, setPage] = useState(initialPage);
  const [gone, setGone] = useState(false);
  const [highlight, setHighlight] = useState(around);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [blocking, setBlocking] = useState<{ id: string; name: string } | null>(null);
  const [reporting, setReporting] = useState<{ id: string; subject: string } | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);

  const thread = useThread({
    campId,
    target: "conversation",
    targetId: conv.id,
    me,
    initial: page.items,
    send: (message, key) => sendMessageAction({ campId, conversationId: conv.id, idempotencyKey: key, message }),
  });
  const { online, messages, items, setItems } = thread;

  const reload = useCallback(
    async (opts: { around?: string } = {}) => {
      const r = await loadThreadAction({ campId, conversationId: conv.id, around: opts.around });
      if (!r.ok) {
        if (r.problem.status === 404 || r.problem.status === 403) setGone(true);
        return;
      }
      setConv(r.data.conversation);
      setPage(r.data.page);
      setItems(r.data.page.items);
    },
    [campId, conv.id, setItems],
  );

  useRealtime(`conversation:${conv.id}`, (event) => {
    const data = (event.data ?? {}) as { userId?: string };
    if (event.type === "member.removed" && data.userId === me.id) return setGone(true);
    if (event.actor === me.id && event.type === "message.created") return;
    void reload();
  });

  // Mark read once the latest message is on screen (debounced 1 second).
  const lastId = items.at(-1)?.id;
  useEffect(() => {
    if (!lastId || !online) return;
    const t = setTimeout(() => void markReadAction({ campId, conversationId: conv.id, lastReadMessageId: lastId }), 1000);
    return () => clearTimeout(t);
  }, [lastId, online, campId, conv.id]);

  const media = useMemo(() => mediaItems(messages), [messages]);
  const other = conv.kind === "direct" ? conv.members.find((m) => m.id !== me.id) : undefined;
  const isChannel = conv.kind === "channel";
  const announceMode = isChannel && conv.canAnnounce;

  if (gone)
    return (
      <div className="p-4">
        <PermissionDenied
          reason="You can't open this conversation. It may be private or you may no longer be a member."
          backHref={base}
          backLabel="Back to messages"
        />
      </div>
    );

  async function onSend(text: string, files: File[]) {
    if (editing) {
      const current = items.find((m) => m.id === editing.id);
      const r = await editMessageAction({
        campId,
        conversationId: conv.id,
        messageId: editing.id,
        body: text,
        version: current?.version ?? 1,
      });
      if (!r.ok) {
        toast.add({
          title: r.problem.status === 412 ? "This message changed. Try editing again." : (r.problem.detail ?? "Couldn't edit the message."),
          type: "error",
        });
        if (r.problem.status === 412) void reload();
        throw new Error("handled");
      }
      setItems((cur) => cur.map((m) => (m.id === r.data.id ? r.data : m)));
      setEditing(null);
      return;
    }
    if (announceMode) {
      if (!online) {
        toast.add({ title: "You're offline. Announcements can't be queued. Connect to post.", type: "error" });
        throw new Error("handled");
      }
      const r = await sendMessageAction({
        campId,
        conversationId: conv.id,
        idempotencyKey: newKey(),
        message: { body: text, announcement: urgent ? "urgent" : "normal" },
      });
      if (!r.ok) {
        toast.add({ title: r.problem.detail ?? "Couldn't post the announcement.", type: "error" });
        throw new Error("handled");
      }
      setItems((cur) => [...cur, r.data]);
      setUrgent(false);
      toast.add({ title: "Announcement posted", type: "success" });
      return;
    }
    let attachments: Awaited<ReturnType<typeof uploadChatFiles>> = [];
    if (files.length) {
      if (!online) {
        toast.add({ title: "Connect to add attachments.", type: "error" });
        throw new Error("handled");
      }
      attachments = await uploadChatFiles(campId, files);
      if (attachments === null) throw new Error("handled");
    }
    const mentions = conv.members.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id);
    const sent = await thread.sendText({ body: text, replyToId: reply?.id, attachments, mentions });
    if (sent === null && attachments?.length) throw new Error("handled");
    setReply(null);
  }

  async function react(messageId: string, emoji: string) {
    if (!online) return toast.add({ title: "You're offline. Connect to react.", type: "error" });
    const current = items.find((m) => m.id === messageId);
    const on = !current?.reactions.some((r) => r.emoji === emoji && r.mine);
    setItems((cur) =>
      cur.map((m) => {
        if (m.id !== messageId) return m;
        const has = m.reactions.find((r) => r.emoji === emoji);
        const reactions = has
          ? m.reactions.map((r) => (r.emoji === emoji ? { ...r, count: r.count + (on ? 1 : -1), mine: on } : r)).filter((r) => r.count > 0)
          : [...m.reactions, { emoji, count: 1, mine: true }];
        return { ...m, reactions };
      }),
    );
    const r = await reactAction({ campId, conversationId: conv.id, messageId, emoji, on });
    if (r.ok) setItems((cur) => cur.map((m) => (m.id === r.data.id ? r.data : m)));
    else void reload();
  }

  function menuFor(m: ChatMessage, own: boolean): ChatMenuAction[] {
    if (thread.isPending(m.id)) return [{ label: "Delete", destructive: true, onSelect: () => void thread.discard(m.id) }];
    const actions: ChatMenuAction[] = [];
    if (m.body)
      actions.push({
        label: "Copy text",
        onSelect: () => void navigator.clipboard.writeText(m.body).then(() => toast.add({ title: "Copied", type: "success" })),
      });
    if (!own) {
      actions.push({ label: "Report", disabled: !online, onSelect: () => setReporting({ id: m.id, subject: "message" }) });
      if (!isChannel && !m.announcement)
        actions.push({ label: `Block ${m.author.name}`, destructive: true, disabled: !online, onSelect: () => setBlocking(m.author) });
    }
    return actions;
  }

  const noticeReason = conv.postBlock;
  const composerKey = editing ? `edit-${editing.id}` : "new";
  const seen =
    page.seen && conv.kind !== "channel"
      ? {
          messageId: page.seen.messageId,
          label: (
            <Tooltip>
              <TooltipTrigger render={<span className="cursor-default underline decoration-dotted underline-offset-2" tabIndex={0} />}>
                {conv.kind === "direct" ? "Seen" : `Seen by ${page.seen.count}`}
              </TooltipTrigger>
              <TooltipContent>{page.seen.names.join(", ")}</TooltipContent>
            </Tooltip>
          ),
        }
      : null;

  return (
    <section aria-labelledby="thread-title" className="flex h-[calc(100svh-10rem)] min-h-[520px] flex-col">
      <OfflineBanner message="You're offline. Recent messages are saved and new text messages will send when you reconnect." />
      <header className="flex items-center gap-2 border-b px-2 py-2 sm:px-4">
        <ButtonLink href={base} variant="ghost" size="icon" className="size-11 lg:hidden" aria-label="Back to messages">
          <ArrowLeftIcon aria-hidden />
        </ButtonLink>
        <span className="flex size-10 shrink-0 items-center justify-center">
          {isChannel ? (
            <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <MegaphoneIcon aria-hidden className="size-5" />
            </span>
          ) : (
            <Avatar className="size-10">
              <AvatarFallback className="bg-muted">
                <PersonPlaceholder />
              </AvatarFallback>
            </Avatar>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h1 id="thread-title" className="truncate text-base font-semibold">
            {conv.title}
          </h1>
          {conv.caption ? <p className="truncate text-[13px] text-muted-foreground">{conv.caption}</p> : null}
        </div>
        <NotificationLevelMenu
          level={conv.level}
          disabled={!online}
          onChange={async (level, mutedUntil) => {
            const r = await setPreferencesAction({ campId, conversationId: conv.id, level, mutedUntil: mutedUntil ?? null });
            if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't change notifications.", type: "error" });
            setConv((c) => ({ ...c, level, mutedUntil }));
            toast.add({ title: `Notifications set to ${levelLabels[level]}`, type: "success" });
          }}
          trigger={
            <Button variant="ghost" size="icon" className="size-11" aria-label={`Notifications: ${levelLabels[conv.level]}`}>
              {conv.level === "muted" ? (
                <BellOffIcon aria-hidden />
              ) : conv.level === "mentions" ? (
                <AtSignIcon aria-hidden />
              ) : (
                <BellIcon aria-hidden />
              )}
            </Button>
          }
        />
        <Button variant="ghost" size="icon" className="size-11" aria-label="Search this conversation" onClick={() => setSearchOpen(true)}>
          <SearchIcon aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Conversation info" onClick={() => setInfoOpen(true)}>
          <InfoIcon aria-hidden />
        </Button>
      </header>
      {conv.pinnedAnnouncement ? (
        <Alert
          variant={conv.pinnedAnnouncement.announcement === "urgent" ? "destructive" : "default"}
          className="rounded-none border-x-0 border-t-0"
        >
          <MegaphoneIcon aria-hidden />
          <AlertTitle>{conv.pinnedAnnouncement.announcement === "urgent" ? "Urgent announcement" : "Pinned announcement"}</AlertTitle>
          <AlertDescription className="line-clamp-3">{conv.pinnedAnnouncement.body}</AlertDescription>
        </Alert>
      ) : null}
      <ChatThread
        className="relative min-h-0 flex-1"
        messages={messages}
        currentUserId={me.id}
        timeZone={timeZone}
        lastReadId={conv.lastReadId}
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
                const r = await loadThreadAction({ campId, conversationId: conv.id, before: items[0]?.id });
                setLoadingEarlier(false);
                if (r.ok) {
                  setItems((cur) => [...r.data.page.items.filter((m) => !cur.some((c) => c.id === m.id)), ...cur]);
                  setPage((p) => ({ ...p, hasBefore: r.data.page.hasBefore }));
                }
              }}
            >
              Load earlier messages
            </Button>
          ) : null
        }
        empty={
          <p className="m-auto max-w-sm py-12 text-center text-muted-foreground">
            {isChannel
              ? `Announcements for ${conv.caption ?? "this channel"} show here. Nothing has been posted yet.`
              : `This is the start of your conversation with ${other?.name ?? conv.title}. Say hello.`}
          </p>
        }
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
        onDelete={(m) =>
          thread.isPending(m.id)
            ? void thread.discard(m.id)
            : online
              ? setDeleting(m)
              : toast.add({ title: "You're offline. Connect to delete.", type: "error" })
        }
        onRetry={(m) => void thread.retry(m.id)}
        menuFor={menuFor}
        onOpenMedia={(_, a) =>
          setViewer(
            Math.max(
              0,
              media.findIndex((x) => x.id === a.id),
            ),
          )
        }
      />
      {conv.canPost || announceMode ? (
        <Composer
          key={composerKey}
          onSend={onSend}
          initialText={editing?.body ?? ""}
          submitLabel={editing ? "Save" : announceMode ? "Post announcement" : "Send"}
          maxLength={MESSAGE_MAX}
          placeholder={announceMode ? "Write an announcement" : "Write a message"}
          allowAttachments={online && !editing && !announceMode}
          allowVoice={online && !editing && !announceMode}
          mentions={conv.kind === "group" ? conv.members.filter((m) => m.id !== me.id) : undefined}
          note={
            !online
              ? "Connect to add attachments."
              : thread.wait
                ? `You're sending messages quickly. Try again in ${thread.wait} seconds.`
                : undefined
          }
          disabledReason={thread.wait ? `You're sending messages quickly. Try again in ${thread.wait} seconds.` : undefined}
          context={
            reply || editing ? (
              <div className="flex items-center gap-2 rounded-control bg-muted px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {editing ? "Editing message" : `Replying to ${reply!.author.name}: ${reply!.body || "Attachment"}`}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label={editing ? "Cancel editing" : "Cancel reply"}
                  onClick={() => (editing ? setEditing(null) : setReply(null))}
                >
                  <XIcon aria-hidden />
                </Button>
              </div>
            ) : announceMode && conv.canUrgent ? (
              <div className="flex items-center gap-2">
                <Switch id="urgent" checked={urgent} onCheckedChange={setUrgent} />
                <Label htmlFor="urgent">Mark as urgent</Label>
              </div>
            ) : null
          }
        />
      ) : noticeReason ? (
        <div className="flex flex-wrap items-center gap-3 border-t bg-muted px-4 py-3 text-sm" role="status">
          <span className="flex-1">{blockNotice(noticeReason, { name: conv.blockedPerson?.name, posters: conv.postersLabel })}</span>
          {noticeReason === "blocked_by_me" && conv.blockedPerson ? (
            <Button
              variant="outline"
              className="h-11"
              disabled={!online}
              onClick={async () => {
                const r = await blockAction({ campId, personId: conv.blockedPerson!.id, block: false });
                if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't unblock.", type: "error" });
                toast.add({ title: `${conv.blockedPerson!.name} unblocked`, type: "success" });
                void reload();
              }}
            >
              Unblock
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConversationInfoSheet
        open={infoOpen}
        onOpenChange={setInfoOpen}
        campId={campId}
        base={base}
        me={me}
        conversation={conv}
        timeZone={timeZone}
        onChanged={() => void reload()}
        onReport={() => setReporting({ id: conv.id, subject: "conversation" })}
        onBlock={(p) => setBlocking(p)}
        onLeft={() => router.push(base)}
      />
      <ThreadSearchSheet
        open={searchOpen}
        onOpenChange={setSearchOpen}
        campId={campId}
        conversationId={conv.id}
        timeZone={timeZone}
        onPick={async (m: ThreadMessage) => {
          setSearchOpen(false);
          if (!items.some((x) => x.id === m.id)) await reload({ around: m.id });
          setHighlight(m.id);
        }}
      />
      <MediaViewer
        items={media}
        open={viewer !== null}
        onOpenChange={(o) => !o && setViewer(null)}
        index={viewer ?? 0}
        onIndexChange={setViewer}
        downloadable={online}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this message?"
        description="Everyone in the conversation will see that a message was deleted."
        confirmLabel="Delete"
        tone="destructive"
        onConfirm={async () => {
          if (!deleting) return;
          const r = await deleteMessageAction({ campId, conversationId: conv.id, messageId: deleting.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't delete the message.", type: "error" });
            return false;
          }
          setItems((cur) => cur.map((m) => (m.id === deleting.id ? { ...m, deleted: true, body: "", attachments: [], reactions: [] } : m)));
          toast.add({ title: "Message deleted", type: "success" });
          setDeleting(null);
        }}
      />
      <ConfirmDialog
        open={blocking !== null}
        onOpenChange={(o) => !o && setBlocking(null)}
        title={`Block ${blocking?.name ?? ""}?`}
        description="They won't be able to message you, and you won't see their messages in shared conversations."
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
        allowContext={reporting?.subject === "message"}
        onSubmit={async (values) => {
          const r = await reportAction({
            campId,
            targetId: reporting!.id,
            category: values.category,
            details: values.details || undefined,
          });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't send the report.", type: "error" });
            return false;
          }
          toast.add({ title: "Report sent. Our safeguarding team will review it.", type: "success" });
          return true;
        }}
      />
    </section>
  );
}
