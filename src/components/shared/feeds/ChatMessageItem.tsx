"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useState, type ReactNode } from "react";
import Image from "next/image";
import { FileIcon, MegaphoneIcon, MoreHorizontalIcon, PinIcon } from "lucide-react";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Message, MessageAvatar, MessageContent, MessageFooter, MessageHeader } from "@/components/ui/message";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { PendingSyncBadge } from "../states/PendingSyncBadge";
import { QUICK_REACTIONS } from "./emoji";
import { ReactionList } from "./ReactionList";
import type { ChatMenuAction, ChatMessage, FeedAttachment } from "./types";

export type ChatMessageActions = {
  onReact: (messageId: string, emoji: string) => void;
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onRetry: (message: ChatMessage) => void;
  /** Extra menu entries per message (pin, report, block, copy…). */
  menuFor?: (message: ChatMessage, own: boolean) => ChatMenuAction[];
  /** Content under the bubble: a poll or a shared event card. */
  renderEmbed?: (message: ChatMessage) => ReactNode;
  /** Opens an image or video attachment in the media viewer. */
  onOpenMedia?: (message: ChatMessage, attachment: FeedAttachment) => void;
  /** Hides reply, react, edit and delete (read-only previews and channels). */
  readOnly?: boolean;
};

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

const durationLabel = (s?: number) => (s === undefined ? "" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

type Props = ChatMessageActions & {
  message: ChatMessage;
  own: boolean;
  pinned: boolean;
  timeZone: string;
  highlight?: boolean;
  footer?: ReactNode;
};

export function ChatMessageItem({
  message,
  own,
  pinned,
  timeZone,
  highlight,
  footer,
  onReact,
  onReply,
  onEdit,
  onDelete,
  onRetry,
  menuFor,
  renderEmbed,
  onOpenMedia,
  readOnly,
}: Props) {
  const [revealed, setRevealed] = useState(false);
  const time = formatInZone(message.sentAt, "time", timeZone);
  const gone = message.deleted || message.removedByModerator;
  const hidden = message.fromBlocked && !revealed && !own;
  const extra = !gone && !hidden && menuFor ? menuFor(message, own) : [];
  const embed = !gone && !hidden ? renderEmbed?.(message) : null;
  const media = message.attachments.filter((a) => a.kind === "image" || a.kind === "video");
  const audio = message.attachments.filter((a) => a.kind === "audio");
  const files = message.attachments.filter((a) => a.kind === "file");
  const canMenu = !gone && !hidden && (!readOnly || extra.length > 0) && !message.pending;
  const official = message.announcement && !gone;

  return (
    <Message
      id={`msg-${message.id}`}
      align={own && !official ? "end" : "start"}
      data-pending={message.pending}
      className={cn(highlight && "rounded-card bg-highlight-soft/60 ring-2 ring-highlight")}
    >
      {own && !official ? null : (
        <MessageAvatar>
          <Avatar className="size-8">
            {message.author.avatarUrl ? <AvatarImage src={message.author.avatarUrl} alt="" /> : null}
            <AvatarFallback className="bg-muted">
              <PersonPlaceholder />
            </AvatarFallback>
          </Avatar>
        </MessageAvatar>
      )}
      <MessageContent className={cn(official && "w-full max-w-xl")}>
        {own && !official ? null : (
          <MessageHeader className="flex items-center gap-2">
            {message.author.name}
            {official ? (
              <Badge variant={message.announcement === "urgent" ? "destructive" : "secondary"} className="gap-1">
                <MegaphoneIcon aria-hidden className="size-3" />
                {message.announcement === "urgent" ? "Urgent announcement" : "Announcement"}
              </Badge>
            ) : null}
          </MessageHeader>
        )}
        {message.replyTo && !gone && !hidden ? (
          <div className="max-w-[80%] rounded-control border-l-2 border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{message.replyTo.authorName}</span>
            <p className="line-clamp-2">{message.replyTo.excerpt}</p>
          </div>
        ) : null}
        <div className="flex items-center gap-1 group-data-[align=end]/message:flex-row-reverse">
          {hidden ? (
            <Bubble variant="outline" align="start">
              <BubbleContent className="flex items-center gap-2 text-muted-foreground italic">
                Message from someone you blocked
                <Button variant="link" size="sm" className="h-auto p-0 not-italic" onClick={() => setRevealed(true)}>
                  Show
                </Button>
              </BubbleContent>
            </Bubble>
          ) : gone || message.body ? (
            <Bubble
              variant={
                gone ? "outline" : official ? (message.announcement === "urgent" ? "destructive" : "tinted") : own ? "default" : "muted"
              }
              align={own && !official ? "end" : "start"}
              className={cn(official && "max-w-full")}
            >
              <BubbleContent
                className={cn(
                  gone ? "text-muted-foreground italic" : "whitespace-pre-wrap",
                  official && message.announcement !== "urgent" && "border-l-4 border-info",
                )}
                aria-live={official ? (message.announcement === "urgent" ? "assertive" : "polite") : undefined}
              >
                {message.removedByModerator ? "Removed by a moderator" : message.deleted ? "This message was deleted" : message.body}
              </BubbleContent>
            </Bubble>
          ) : null}
          {canMenu ? (
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label="Message actions" />} />
                  }
                >
                  <MoreHorizontalIcon aria-hidden />
                </TooltipTrigger>
                <TooltipContent>Message actions</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align={own ? "end" : "start"}>
                {readOnly ? null : (
                  <>
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>React</DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        {QUICK_REACTIONS.map((emoji) => (
                          <DropdownMenuItem key={emoji} onClick={() => onReact(message.id, emoji)}>
                            <span className="text-base">{emoji}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    <DropdownMenuItem onClick={() => onReply(message)}>Reply</DropdownMenuItem>
                  </>
                )}
                {extra
                  .filter((a) => !a.destructive)
                  .map((a) => (
                    <DropdownMenuItem key={a.label} disabled={a.disabled} onClick={a.onSelect}>
                      {a.label}
                    </DropdownMenuItem>
                  ))}
                {own && !readOnly && message.body ? <DropdownMenuItem onClick={() => onEdit(message)}>Edit</DropdownMenuItem> : null}
                {(own && !readOnly) || extra.some((a) => a.destructive) ? <DropdownMenuSeparator /> : null}
                {extra
                  .filter((a) => a.destructive)
                  .map((a) => (
                    <DropdownMenuItem key={a.label} variant="destructive" disabled={a.disabled} onClick={a.onSelect}>
                      {a.label}
                    </DropdownMenuItem>
                  ))}
                {own && !readOnly ? (
                  <DropdownMenuItem variant="destructive" onClick={() => onDelete(message)}>
                    Delete
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
        {!gone && !hidden && message.sticker ? (
          <Image
            src={message.sticker.url}
            alt={`Sticker: ${message.sticker.label}`}
            width={112}
            height={112}
            unoptimized
            className="size-28 rounded-card object-cover"
          />
        ) : null}
        {!gone && !hidden && media.length > 0 ? (
          <div className={cn("grid max-w-sm gap-1", media.length > 1 && "grid-cols-2")}>
            {media.map((a) => (
              <Button
                key={a.id}
                variant="ghost"
                className="relative h-auto overflow-hidden rounded-card p-0"
                onClick={() => onOpenMedia?.(message, a)}
                aria-label={a.kind === "video" ? `Play video ${a.name}` : `Open photo: ${a.alt ?? a.name}`}
              >
                <Image src={a.url} alt={a.alt ?? a.name} width={320} height={240} unoptimized className="aspect-4/3 w-full object-cover" />
                {a.kind === "video" ? (
                  <span className="absolute right-2 bottom-2 rounded-control bg-foreground/70 px-1.5 text-xs text-background tabular">
                    {durationLabel(a.durationSeconds) || "Video"}
                  </span>
                ) : null}
              </Button>
            ))}
          </div>
        ) : null}
        {!gone && !hidden
          ? audio.map((a) => (
              <div key={a.id} className="flex items-center gap-2 rounded-card bg-muted px-3 py-2">
                <audio
                  controls
                  preload="none"
                  src={a.url}
                  className="h-10 max-w-60"
                  aria-label={`Voice note, ${durationLabel(a.durationSeconds)}`}
                />
                <span className="text-xs text-muted-foreground tabular">{durationLabel(a.durationSeconds)}</span>
              </div>
            ))
          : null}
        {files.length > 0 && !gone && !hidden ? (
          <AttachmentGroup>
            {files.map((file) => (
              <Attachment key={file.id} size="sm">
                <AttachmentMedia>
                  <FileIcon aria-hidden />
                </AttachmentMedia>
                <AttachmentContent>
                  <AttachmentTitle>
                    {file.url ? (
                      <a href={file.url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                        {file.name}
                      </a>
                    ) : (
                      file.name
                    )}
                  </AttachmentTitle>
                  {file.sizeLabel ? <AttachmentDescription>{file.sizeLabel}</AttachmentDescription> : null}
                </AttachmentContent>
              </Attachment>
            ))}
          </AttachmentGroup>
        ) : null}
        {embed}
        {message.reactions.length > 0 && !gone && !hidden ? (
          <ReactionList reactions={message.reactions} onReact={(emoji) => (readOnly ? undefined : onReact(message.id, emoji))} />
        ) : null}
        <MessageFooter className="flex-wrap gap-2">
          <time dateTime={message.sentAt} className="tabular">
            {time}
          </time>
          {message.editedAt && !gone ? <span>Edited</span> : null}
          {pinned ? (
            <span className="inline-flex items-center gap-1">
              <PinIcon aria-hidden className="size-3" />
              Pinned
            </span>
          ) : null}
          {message.pending ? <PendingSyncBadge state={message.pending} onRetry={() => onRetry(message)} /> : null}
          {message.error ? <span className="text-destructive">{message.error}</span> : null}
          {footer}
        </MessageFooter>
      </MessageContent>
    </Message>
  );
}
