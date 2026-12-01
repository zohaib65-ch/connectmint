"use client";

import { useEffect, useState } from "react";
import { AtSignIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { FeedPerson } from "./types";

export type MentionPickerProps = {
  people: FeedPerson[];
  onPick: (person: FeedPerson) => void;
  disabled?: boolean;
  /**
   * Server-side search (for example GET …/wall/mention-candidates?q). When set, results come from it as the user
   * types and `people` is only the initial list. The server decides who can be mentioned (never minors).
   */
  search?: (query: string) => Promise<FeedPerson[]>;
};

export function MentionPicker({ people, onPick, disabled, search }: MentionPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FeedPerson[] | null>(null);

  useEffect(() => {
    if (!search || !query.trim()) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      search(query.trim())
        .then((list) => !cancelled && setFound(list))
        .catch(() => !cancelled && setFound([]));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, search]);

  const items = search ? (query.trim() ? (found ?? []) : people) : people;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Mention someone" disabled={disabled} />
              }
            />
          }
        >
          <AtSignIcon aria-hidden />
        </TooltipTrigger>
        <TooltipContent>Mention someone</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-72 p-2">
        <Combobox
          items={items}
          filter={search ? null : undefined}
          inputValue={search ? query : undefined}
          onInputValueChange={search ? (value: string) => setQuery(value) : undefined}
          itemToStringLabel={(person: FeedPerson) => person.name}
          onValueChange={(person: FeedPerson | null) => {
            if (!person) return;
            onPick(person);
            setOpen(false);
          }}
        >
          <ComboboxInput placeholder="Search people" aria-label="Search people" showTrigger={false} />
          <ComboboxContent>
            <ComboboxEmpty>{search && !query.trim() ? "Type a name to search" : "No one matches that name"}</ComboboxEmpty>
            <ComboboxList>
              {(person: FeedPerson) => (
                <ComboboxItem key={person.id} value={person}>
                  {person.name}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </PopoverContent>
    </Popover>
  );
}
