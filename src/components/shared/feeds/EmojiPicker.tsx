"use client";

import { useState } from "react";
import { SmileIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmojiPicker as Frimousse } from "frimousse";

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
      <PopoverContent className="w-auto p-0">
        <Frimousse.Root
          columns={8}
          className="isolate flex h-80 w-fit flex-col"
          onEmojiSelect={({ emoji }) => {
            onPick(emoji);
            setOpen(false);
          }}
        >
          <Frimousse.Search
            aria-label="Search emoji"
            placeholder="Search emoji"
            className="z-10 mx-2 mt-2 h-9 appearance-none rounded-control border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <Frimousse.Viewport className="relative flex-1 outline-none">
            <Frimousse.Loading className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              Loading emoji…
            </Frimousse.Loading>
            <Frimousse.Empty className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              No emoji found
            </Frimousse.Empty>
            <Frimousse.List
              className="select-none pb-1.5"
              components={{
                CategoryHeader: ({ category, ...props }) => (
                  <div className="bg-popover px-3 pt-3 pb-1.5 text-xs font-medium text-muted-foreground" {...props}>
                    {category.label}
                  </div>
                ),
                Row: ({ children, ...props }) => (
                  <div className="scroll-my-1.5 px-1.5" {...props}>
                    {children}
                  </div>
                ),
                Emoji: ({ emoji, ...props }) => (
                  // eslint-disable-next-line no-restricted-syntax -- frimousse supplies the button's props (roving focus, aria)
                  <button className="flex size-9 items-center justify-center rounded-control text-lg data-[active]:bg-accent" {...props}>
                    {emoji.emoji}
                  </button>
                ),
              }}
            />
          </Frimousse.Viewport>
        </Frimousse.Root>
      </PopoverContent>
    </Popover>
  );
}
