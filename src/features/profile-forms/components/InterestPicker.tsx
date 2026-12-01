"use client";

import { Badge } from "@/components/ui/badge";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Interest } from "@/lib/api/domains/interests/types";

export function groupByCategory(catalog: Interest[]): { category: string; interests: Interest[] }[] {
  const groups = new Map<string, Interest[]>();
  for (const i of catalog) groups.set(i.category, [...(groups.get(i.category) ?? []), i]);
  return [...groups].map(([category, interests]) => ({ category, interests }));
}

/** ACC-03 / ONB-03: interests by category as multi-select toggle groups (named by their legend), with a live selected count. */
export function InterestPicker({
  catalog,
  value,
  onChange,
  invalid,
  disabled,
}: {
  catalog: Interest[];
  value: string[];
  onChange: (next: string[]) => void;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const groups = groupByCategory(catalog);
  return (
    <div className="space-y-6">
      <Badge variant="secondary" className="h-7 px-2.5 text-[13px] tabular" aria-live="polite">
        {value.length} selected
      </Badge>
      {groups.map(({ category, interests }) => {
        const ids = new Set(interests.map((i) => i.id));
        const id = `cat-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        return (
          <FieldSet key={category}>
            <FieldLegend id={id} variant="label">
              {category}
            </FieldLegend>
            <ToggleGroup
              multiple
              variant="outline"
              aria-labelledby={id}
              disabled={disabled}
              value={value.filter((v) => ids.has(v))}
              onValueChange={(next: string[]) => onChange([...value.filter((v) => !ids.has(v)), ...next])}
              className="flex-wrap justify-start"
            >
              {interests.map((i) => (
                <ToggleGroupItem key={i.id} value={i.id} aria-invalid={invalid || undefined} className="min-h-11 min-w-11 px-3">
                  {i.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </FieldSet>
        );
      })}
    </div>
  );
}
