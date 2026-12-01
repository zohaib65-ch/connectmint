"use client";

import { FileIcon, MoreHorizontalIcon, PinIcon } from "lucide-react";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { PendingSyncBadge } from "../states/PendingSyncBadge";
import { QUICK_REACTIONS } from "./emoji";
import { ReactionList } from "./ReactionList";
import type { ChatMessage } from "./types";

export type ChatMessageActions = {
  onReact: (messageId: string, emoji: string) => void;
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onRetry: (message: ChatMessage) => void;
};

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

type Props = ChatMessageActions & { message: ChatMessage; own: boolean; pinned: boolean; timeZone: string };

export function ChatMessageItem({ message, own, pinned, timeZone, onReact, onReply, onEdit, onDelete, onRetry }: Props) {
  const time = formatInZone(message.sentAt, "time", timeZone);
  return (
    <Message align={own ? "end" : "start"} data-pending={message.pending}>
      {own ? null : (
        <MessageAvatar>
          <Avatar className="size-8">
            {message.author.avatarUrl ? <AvatarImage src={message.author.avatarUrl} alt="" /> : null}
            <AvatarFallback>{initials(message.author.name)}</AvatarFallback>
          </Avatar>
        </MessageAvatar>
      )}
      <MessageContent>
        {own ? null : <MessageHeader>{message.author.name}</MessageHeader>}
        {message.replyTo && !message.deleted ? (
          <div className="max-w-[80%] rounded-control border-l-2 border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{message.replyTo.authorName}</span>
            <p className="line-clamp-2">{message.replyTo.excerpt}</p>
          </div>
        ) : null}
        <div className="flex items-center gap-1 group-data-[align=end]/message:flex-row-reverse">
          <Bubble variant={message.deleted ? "outline" : own ? "default" : "muted"} align={own ? "end" : "start"}>
            <BubbleContent className={message.deleted ? "text-muted-foreground italic" : "whitespace-pre-wrap"}>
              {message.deleted ? "This message was deleted" : message.body}
            </BubbleContent>
          </Bubble>
          {message.deleted ? null : (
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
                {own ? (
                  <>
                    <DropdownMenuItem onClick={() => onEdit(message)}>Edit</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => onDelete(message)}>
                      Delete
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {message.attachments.length > 0 && !message.deleted ? (
          <AttachmentGroup>
            {message.attachments.map((file) => (
              <Attachment key={file.id} size="sm">
                <AttachmentMedia>
                  <FileIcon aria-hidden />
                </AttachmentMedia>
                <AttachmentContent>
                  <AttachmentTitle>
                    <a href={file.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                      {file.name}
                    </a>
                  </AttachmentTitle>
                  {file.sizeLabel ? <AttachmentDescription>{file.sizeLabel}</AttachmentDescription> : null}
                </AttachmentContent>
              </Attachment>
            ))}
          </AttachmentGroup>
        ) : null}
        {message.reactions.length > 0 && !message.deleted ? (
          <ReactionList reactions={message.reactions} onReact={(emoji) => onReact(message.id, emoji)} />
        ) : null}
        <MessageFooter className="gap-2">
          <time dateTime={message.sentAt} className="tabular">
            {time}
          </time>
          {message.editedAt && !message.deleted ? <span>Edited</span> : null}
          {pinned ? (
            <span className="inline-flex items-center gap-1">
              <PinIcon aria-hidden className="size-3" />
              Pinned
            </span>
          ) : null}
          {message.pending ? <PendingSyncBadge state={message.pending} onRetry={() => onRetry(message)} /> : null}
        </MessageFooter>
      </MessageContent>
    </Message>
  );
}
