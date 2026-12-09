"use client";

import type { ReactElement } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { NotificationLevel } from "@/lib/api/domains/messaging/types";
import { levelLabels, muteDurations } from "../labels";

/** All messages / Mentions only / Muted with durations. Used by conversations (MSG) and groups (GRP). */
export function NotificationLevelMenu({
  level,
  onChange,
  trigger,
  disabled,
}: {
  level: NotificationLevel;
  onChange: (level: NotificationLevel, mutedUntil?: string) => void;
  trigger: ReactElement;
  disabled?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} disabled={disabled} />
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Notifications</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={level === "muted" ? "" : level} onValueChange={(v) => onChange(v as NotificationLevel)}>
            <DropdownMenuRadioItem value="all">{levelLabels.all}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="mentions">{levelLabels.mentions}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Mute</DropdownMenuLabel>
          {muteDurations.map((d) => (
            <DropdownMenuItem
              key={d.value}
              onClick={() => onChange("muted", d.minutes ? new Date(Date.now() + d.minutes * 60_000).toISOString() : undefined)}
            >
              {d.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
