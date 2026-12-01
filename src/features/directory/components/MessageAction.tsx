"use client";

import { MessageCircleIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnline } from "@/hooks/use-online";
import type { BlockedReason } from "@/lib/permissions/access";
import { cn } from "@/lib/utils";

export const OFFLINE_MESSAGE = "You're offline. Connect to send messages.";

/**
 * Message goes to MSG-03 with `?to={personId}` (a person id, never child data). Hidden by the caller when
 * `canMessage` is false; disabled with the reason when blocked or offline.
 */
export function MessageAction({
  href,
  name,
  blocked = [],
  variant = "icon",
  className,
}: {
  href: string;
  name: string;
  blocked?: BlockedReason[];
  /** "icon" on phones and household rows, "text" on desktop rows, "full" on the profile. */
  variant?: "icon" | "text" | "full" | "responsive";
  className?: string;
}) {
  const online = useOnline();
  const reason = blocked.find((b) => b.key === "messages.send")?.reason ?? (online ? undefined : OFFLINE_MESSAGE);
  const label = `Message ${name}`;

  if (reason) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant={variant === "full" ? "default" : "outline"}
              size={variant === "icon" ? "icon" : "default"}
              aria-label={variant === "icon" ? `${label}. ${reason}` : undefined}
              aria-disabled
              className={cn(variant === "icon" ? "size-11" : "h-11", "cursor-not-allowed opacity-60", className)}
              onClick={(e) => e.preventDefault()}
            />
          }
        >
          <MessageCircleIcon aria-hidden />
          {variant === "icon" ? null : <span>Message</span>}
        </TooltipTrigger>
        <TooltipContent>{reason}</TooltipContent>
      </Tooltip>
    );
  }
  if (variant === "icon") {
    return (
      <ButtonLink href={href} variant="outline" size="icon" aria-label={label} className={cn("size-11", className)}>
        <MessageCircleIcon aria-hidden />
      </ButtonLink>
    );
  }
  if (variant === "responsive") {
    return (
      <>
        <ButtonLink href={href} variant="outline" size="icon" aria-label={label} className={cn("size-11 lg:hidden", className)}>
          <MessageCircleIcon aria-hidden />
        </ButtonLink>
        <ButtonLink href={href} variant="outline" aria-label={label} className={cn("hidden h-11 lg:inline-flex", className)}>
          <MessageCircleIcon aria-hidden />
          Message
        </ButtonLink>
      </>
    );
  }
  return (
    <ButtonLink href={href} variant={variant === "full" ? "default" : "outline"} aria-label={label} className={cn("h-11", className)}>
      <MessageCircleIcon aria-hidden />
      Message
    </ButtonLink>
  );
}

/** The blocked or offline reason as visible text under the profile's actions. */
export function MessageReason({ blocked = [] }: { blocked?: BlockedReason[] }) {
  const online = useOnline();
  const reason = blocked.find((b) => b.key === "messages.send")?.reason ?? (online ? undefined : null);
  if (!reason) return null;
  return <p className="text-[13px] text-muted-foreground">{reason}</p>;
}
