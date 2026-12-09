"use client";

import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { CalendarKind } from "@/lib/api/domains/calendar/types";
import { kindLabels } from "../calendar-params";

/** Kinds (one checkbox per kind present), committee and "Only my items", kept in the query string. */
export function CalendarFilters({ kinds, committees }: { kinds: CalendarKind[]; committees: { id: string; name: string }[] }) {
  return (
    <FilterSheet keys={["kinds", "committeeId", "mine"]} description="Choose what your calendar shows.">
      {(draft, set) => {
        const selected = draft.kinds === "-" ? [] : draft.kinds ? draft.kinds.split(",") : kinds;
        const toggle = (k: string, on: boolean) => {
          const next = on ? [...new Set([...selected, k])] : selected.filter((x) => x !== k);
          set("kinds", next.length === 0 ? "-" : next.length === kinds.length ? "" : next.join(","));
        };
        return (
          <>
            <fieldset className="space-y-3" aria-describedby={selected.length ? undefined : "kinds-error"}>
              <legend className="mb-2 text-sm font-medium">Kinds</legend>
              {kinds.map((k) => (
                <Label key={k} className="flex min-h-11 items-center gap-3 font-normal">
                  <Checkbox checked={selected.includes(k)} onCheckedChange={(on) => toggle(k, on === true)} />
                  {kindLabels[k]}
                </Label>
              ))}
              {selected.length === 0 ? (
                <p id="kinds-error" className="text-sm text-destructive">
                  Choose at least one kind to show.
                </p>
              ) : null}
            </fieldset>
            {committees.length ? (
              <div className="space-y-2">
                <Label htmlFor="committee-filter">Committee</Label>
                <Select
                  value={draft.committeeId || "all"}
                  onValueChange={(v) => set("committeeId", !v || v === "all" ? "" : String(v))}
                  items={[{ value: "all", label: "All committees" }, ...committees.map((c) => ({ value: c.id, label: c.name }))]}
                >
                  <SelectTrigger id="committee-filter" className="h-11 w-full">
                    <SelectValue placeholder="Choose one" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All committees</SelectItem>
                    {committees.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <Label className="flex min-h-11 items-center justify-between gap-3 font-normal">
              Only my items
              <Switch checked={draft.mine === "1"} onCheckedChange={(on) => set("mine", on ? "1" : "")} />
            </Label>
          </>
        );
      }}
    </FilterSheet>
  );
}
