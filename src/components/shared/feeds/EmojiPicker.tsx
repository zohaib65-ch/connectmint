"use client";

import { useState } from "react";
import { SmileIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EMOJI } from "./emoji";

export type EmojiPickerProps = { onPick: (emoji: string) => void; disabled?: boolean };

export function EmojiPicker({ onPick, disabled }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={<Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Add emoji" disabled={disabled} />}
            />
          }
        >
          <SmileIcon aria-hidden />
        </TooltipTrigger>
        <TooltipContent>Add emoji</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-auto p-2">
        <div role="group" aria-label="Emoji" className="grid grid-cols-8 gap-1">
          {EMOJI.map((emoji) => (
            <Button
              key={emoji}
              type="button"
              variant="ghost"
              size="icon"
              className="size-9 text-lg"
              onClick={() => {
                onPick(emoji);
                setOpen(false);
              }}
            >
              {emoji}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
