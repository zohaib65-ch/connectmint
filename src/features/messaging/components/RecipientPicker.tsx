"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useEffect, useState } from "react";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxList,
  ComboboxItem,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Skeleton } from "@/components/ui/skeleton";
import type { Recipient } from "@/lib/api/domains/messaging/types";
import { cn } from "@/lib/utils";
import { recipientsAction } from "../actions";

/**
 * Multi-select over GET /messaging/recipients (debounced 250ms). Unavailable people show disabled with the reason;
 * blocked people and minors outside the household never come back from the API. Used by MSG-02/03 and GRP-02/06.
 */
export function RecipientPicker({
  campId,
  id,
  value,
  onChange,
  invalidIds = [],
  exclude = [],
  placeholder = "Search by name",
  disabled,
  invalid,
  describedBy,
}: {
  campId: string;
  id: string;
  value: Recipient[];
  onChange: (next: Recipient[]) => void;
  invalidIds?: string[];
  exclude?: string[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const anchor = useComboboxAnchor();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(false);
  const [householdOnly, setHouseholdOnly] = useState(false);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      setLoading(true);
      const r = await recipientsAction({ campId, q }).catch(() => null);
      if (!live) return;
      setLoading(false);
      if (r?.ok) {
        setItems(r.data.items.filter((x) => !exclude.includes(x.id)));
        setHouseholdOnly(r.data.householdOnly);
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // exclude is a fresh array per render; its content only changes with membership.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campId, q]);

  const options = [...value, ...items.filter((i) => !value.some((v) => v.id === i.id))];

  return (
    <div className="space-y-2">
      <Combobox
        multiple
        items={options}
        value={value}
        onValueChange={(next: Recipient[]) => onChange(next.filter((r) => r.available))}
        itemToStringLabel={(r: Recipient) => r.name}
        isItemEqualToValue={(a: Recipient, b: Recipient) => a.id === b.id}
        onInputValueChange={(v: string) => setQ(v)}
        filter={null}
        disabled={disabled}
      >
        <ComboboxChips ref={anchor} className="min-h-11">
          <ComboboxValue>
            {(selected: Recipient[]) =>
              selected.map((r) => (
                <ComboboxChip
                  key={r.id}
                  className={cn(invalidIds.includes(r.id) && "outline-2 outline-destructive")}
                  aria-invalid={invalidIds.includes(r.id) || undefined}
                >
                  {r.name}
                </ComboboxChip>
              ))
            }
          </ComboboxValue>
          <ComboboxChipsInput
            id={id}
            placeholder={placeholder}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className="text-base md:text-sm"
          />
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          {loading ? (
            <div role="status" aria-label="Searching" className="space-y-2 p-2">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Skeleton className="size-8 rounded-full" />
                  <Skeleton className="h-4 w-40" />
                </div>
              ))}
            </div>
          ) : null}
          <ComboboxEmpty>
            {q ? `No one matches '${q}'. People only appear if they accept messages from you.` : "Start typing a name."}
          </ComboboxEmpty>
          <ComboboxList>
            {(r: Recipient) => (
              <ComboboxItem key={r.id} value={r} disabled={!r.available} className="min-h-11">
                <Avatar className="size-8">
                  <AvatarFallback className="bg-muted">
                    <PersonPlaceholder />
                  </AvatarFallback>
                </Avatar>
                <span className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-2">
                    <span className="truncate">{r.name}</span>
                    {r.houseNumber ? <HouseChip number={r.houseNumber} /> : null}
                    {r.label ? <Badge variant="secondary">{r.label}</Badge> : null}
                  </span>
                  {r.reason ? <span className="text-xs text-muted-foreground">{r.reason}</span> : null}
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {householdOnly ? <p className="text-[13px] text-muted-foreground">You can message your household members only.</p> : null}
    </div>
  );
}
