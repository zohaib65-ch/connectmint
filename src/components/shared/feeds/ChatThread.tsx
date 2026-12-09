"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Marker, MarkerContent } from "@/components/ui/marker";
import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerScrollable,
} from "@/components/ui/message-scroller";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { ChatMessageItem, type ChatMessageActions } from "./ChatMessageItem";
import { FeedNewItemsPill } from "./FeedNewItemsPill";
import type { ChatMessage } from "./types";

export type ChatThreadProps = ChatMessageActions & {
  messages: ChatMessage[];
  currentUserId: string;
  timeZone: string;
  /** The last message the user has read; an unread marker follows it. */
  lastReadId?: string;
  pinnedIds?: string[];
  className?: string;
  /** "Seen" / "Seen by {n}" under the latest own message. */
  seen?: { messageId: string; label: ReactNode } | null;
  /** A message to highlight (search results, `?around=`). */
  highlightId?: string;
  /** Shown instead of the list when there are no messages. */
  empty?: ReactNode;
  /** Above the first message: "Load earlier messages". */
  before?: ReactNode;
};

export function ChatThread(props: ChatThreadProps) {
  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <ThreadBody {...props} />
    </MessageScrollerProvider>
  );
}

function ThreadBody({ messages, currentUserId, timeZone, lastReadId, pinnedIds = [], className, seen, highlightId, empty, before, ...actions }: ChatThreadProps) {
  const { scrollToEnd } = useMessageScroller();
  const scrollable = useMessageScrollerScrollable();
  const [unseen, setUnseen] = useState(0);
  const lastId = messages.at(-1)?.id;
  const previous = useRef({ lastId, length: messages.length });

  // Count incoming messages from others that arrive while the reader is scrolled up.
  // The scroller only follows new content when already at the end, so the position never jumps.
  useEffect(() => {
    const before = previous.current;
    previous.current = { lastId, length: messages.length };
    if (!lastId || lastId === before.lastId) return;
    const index = messages.findIndex((m) => m.id === before.lastId);
    const added = messages.slice(index + 1).filter((m) => m.author.id !== currentUserId);
    if (added.length === 0) return;
    if (scrollable.end) setUnseen((n) => n + added.length);
  }, [lastId, messages, currentUserId, scrollable.end]);

  useEffect(() => {
    if (highlightId) document.getElementById(`msg-${highlightId}`)?.scrollIntoView({ block: "center" });
  }, [highlightId]);

  const atEnd = !scrollable.end;
  const visibleUnseen = atEnd ? 0 : unseen;
  if (atEnd && unseen !== 0) setUnseen(0);

  const unreadIndex = lastReadId ? messages.findIndex((m) => m.id === lastReadId) : -1;
  const showUnread = unreadIndex >= 0 && unreadIndex < messages.length - 1;

  return (
    <MessageScroller className={className}>
      <MessageScrollerViewport aria-label="Messages">
        <MessageScrollerContent className="gap-4 p-4">
          {before}
          {messages.length === 0 && empty ? empty : null}
          {messages.map((message, i) => {
            const day = localDateInZone(message.sentAt, timeZone);
            const newDay = i === 0 || localDateInZone(messages[i - 1]!.sentAt, timeZone) !== day;
            return (
              <Fragment key={message.id}>
                {newDay ? (
                  <Marker variant="separator" role="separator" aria-label={formatInZone(message.sentAt, "dateLong", timeZone)}>
                    <MarkerContent>{formatInZone(message.sentAt, "date", timeZone)}</MarkerContent>
                  </Marker>
                ) : null}
                {showUnread && i === unreadIndex + 1 ? (
                  <Marker variant="separator" className="text-info" data-testid="unread-marker">
                    <MarkerContent className="font-medium">New messages</MarkerContent>
                  </Marker>
                ) : null}
                <MessageScrollerItem messageId={message.id} scrollAnchor={message.author.id === currentUserId}>
                  <ChatMessageItem
                    message={message}
                    own={message.author.id === currentUserId}
                    pinned={pinnedIds.includes(message.id)}
                    timeZone={timeZone}
                    highlight={message.id === highlightId}
                    footer={seen && seen.messageId === message.id ? seen.label : undefined}
                    {...actions}
                  />
                </MessageScrollerItem>
              </Fragment>
            );
          })}
        </MessageScrollerContent>
      </MessageScrollerViewport>
      <FeedNewItemsPill
        className="absolute inset-x-0 bottom-4"
        count={visibleUnseen}
        label="messages"
        onReveal={() => {
          scrollToEnd({ behavior: "smooth" });
          setUnseen(0);
        }}
      />
    </MessageScroller>
  );
}
