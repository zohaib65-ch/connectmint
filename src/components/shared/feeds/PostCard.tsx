"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useState, type ReactNode } from "react";
import Image from "next/image";
import { MegaphoneIcon, MessageCircleIcon, MoreHorizontalIcon, PinIcon, PlayIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { HouseChip } from "../display/HouseChip";
import { MediaViewer } from "./MediaViewer";
import { PollCard } from "./PollCard";
import { ReactionList } from "./ReactionList";
import type { FeedPost } from "./types";

export type PostCardProps = {
  post: FeedPost;
  timeZone: string;
  onReact: (postId: string, emoji: string) => void;
  onOpenComments?: (post: FeedPost) => void;
  onEdit?: (post: FeedPost) => void;
  onDelete?: (post: FeedPost) => void;
  onReport?: (post: FeedPost) => void;
  onBlock?: (post: FeedPost) => void;
  onVote?: (pollId: string, optionIds: string[]) => Promise<void>;
  onClosePoll?: (pollId: string) => void;
  /** Replaces the default Edit/Delete or Report/Block menu (for feeds with more actions). */
  menuItems?: PostMenuItem[];
  /** Accessible name of the item menu. */
  menuLabel?: string;
  /** Kind label next to the time, e.g. "Question". */
  kindLabel?: string;
  pinned?: boolean;
  /** Replaces the plain-text body (for linked mentions). */
  body?: ReactNode;
  /** Extra content under the body: shared event card, files, badges. */
  children?: ReactNode;
  /** Replaces the default reaction chips. */
  reactionSlot?: ReactNode;
  /** Renders "{n} comments" as a link instead of a button. */
  commentsHref?: string;
  /** Shown above the card content, e.g. PendingSyncBadge. */
  status?: ReactNode;
};

export type PostMenuItem = { label: string; onSelect: () => void; destructive?: boolean; disabled?: boolean };

const variantClass = {
  default: "bg-card",
  official: "bg-card border-l-4 border-l-info",
  urgent: "bg-attention-soft/70 border-l-[3px] border-l-attention",
} as const;

export function PostCard({
  post,
  timeZone,
  onReact,
  onOpenComments,
  onEdit,
  onDelete,
  onReport,
  onBlock,
  onVote,
  onClosePoll,
  menuItems,
  menuLabel = "Post actions",
  kindLabel,
  pinned,
  body,
  children,
  reactionSlot,
  commentsHref,
  status,
}: PostCardProps) {
  const [viewer, setViewer] = useState<number | null>(null);
  const media = post.media ?? [];
  const menu = post.mine
    ? [onEdit && { label: "Edit", run: onEdit }, onDelete && { label: "Delete", run: onDelete, destructive: true }]
    : [onReport && { label: "Report", run: onReport }, onBlock && { label: "Block", run: onBlock, destructive: true }];
  const items = menuItems
    ? menuItems.map((m) => ({ label: m.label, run: () => m.onSelect(), destructive: m.destructive, disabled: m.disabled }))
    : (menu.filter(Boolean) as { label: string; run: (p: FeedPost) => void; destructive?: boolean; disabled?: boolean }[]);
  const commentsText = (
    <>
      <MessageCircleIcon aria-hidden />
      <span className="tabular">{post.commentCount}</span> {post.commentCount === 1 ? "comment" : "comments"}
    </>
  );

  return (
    <article
      data-variant={post.variant}
      className={cn("flex flex-col gap-3 rounded-card border border-border p-4", variantClass[post.variant])}
    >
      {status}
      {pinned ? (
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
          <PinIcon aria-hidden className="size-4" />
          Pinned
        </p>
      ) : null}
      {post.variant !== "default" ? (
        <p
          className={cn(
            "flex items-center gap-1.5 text-[13px] font-semibold",
            post.variant === "official" ? "text-info" : "text-foreground",
          )}
        >
          {post.variant === "official" ? (
            <MegaphoneIcon aria-hidden className="size-4" />
          ) : (
            <TriangleAlertIcon aria-hidden className="size-4" />
          )}
          {post.variant === "official" ? "Official" : "Urgent"}
        </p>
      ) : null}
      <header className="flex items-center gap-3">
        <Avatar className="size-10">
          {post.author.avatarUrl ? <AvatarImage src={post.author.avatarUrl} alt="" /> : null}
          <AvatarFallback className="bg-muted">
            <PersonPlaceholder />
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{post.author.name}</span>
            {post.houseNumber != null ? <HouseChip number={post.houseNumber} /> : null}
          </div>
          <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
            <time dateTime={post.createdAt} className="tabular">
              {formatInZone(post.createdAt, "datetime", timeZone)}
            </time>
            {kindLabel ? <span className="font-medium text-foreground">{kindLabel}</span> : null}
          </p>
        </div>
        {items.length > 0 ? (
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger
                render={<DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={menuLabel} />} />}
              >
                <MoreHorizontalIcon aria-hidden />
              </TooltipTrigger>
              <TooltipContent>{menuLabel}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end">
              {items.map((item, i) => (
                <span key={item.label} className="contents">
                  {item.destructive && i > 0 && !items[i - 1]?.destructive ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem
                    variant={item.destructive ? "destructive" : "default"}
                    disabled={item.disabled}
                    onClick={() => item.run(post)}
                  >
                    {item.label}
                  </DropdownMenuItem>
                </span>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </header>
      {body ?? (post.body ? <p className="measure whitespace-pre-wrap text-sm">{post.body}</p> : null)}
      {media.length > 0 ? (
        <ul className={cn("grid gap-2", media.length > 1 && "grid-cols-2")} aria-label="Photos and videos">
          {media.map((item, i) => (
            <li key={item.id}>
              <Button
                variant="ghost"
                className="h-auto w-full overflow-hidden rounded-control p-0"
                aria-label={`Open ${item.alt}`}
                onClick={() => setViewer(i)}
              >
                <AspectRatio ratio={4 / 3} className="w-full bg-muted">
                  {item.kind === "image" ? (
                    <Image src={item.src} alt={item.alt} fill unoptimized sizes="(max-width: 768px) 50vw, 300px" className="object-cover" />
                  ) : (
                    <span className="flex size-full items-center justify-center">
                      <PlayIcon aria-hidden className="size-8" />
                    </span>
                  )}
                </AspectRatio>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {post.poll && onVote ? (
        <PollCard
          poll={post.poll}
          timeZone={timeZone}
          onVote={(ids) => onVote(post.poll!.id, ids)}
          onClose={onClosePoll ? () => onClosePoll(post.poll!.id) : undefined}
        />
      ) : null}
      {children}
      <footer className="flex flex-wrap items-center gap-2">
        {reactionSlot ??
          (post.reactions.length > 0 ? <ReactionList reactions={post.reactions} onReact={(emoji) => onReact(post.id, emoji)} /> : null)}
        {commentsHref ? (
          <Link
            href={commentsHref}
            className="ms-auto inline-flex h-11 items-center gap-1.5 rounded-control px-3 text-sm font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-4"
          >
            {commentsText}
          </Link>
        ) : (
          <Button variant="ghost" className="ms-auto h-11" onClick={() => onOpenComments?.(post)} disabled={!onOpenComments}>
            {commentsText}
          </Button>
        )}
      </footer>
      {media.length > 0 ? (
        <MediaViewer
          items={media}
          open={viewer !== null}
          onOpenChange={(o) => !o && setViewer(null)}
          index={viewer ?? 0}
          onIndexChange={setViewer}
        />
      ) : null}
    </article>
  );
}
