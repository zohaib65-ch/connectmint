"use client";

import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { GuideCategoryCount } from "@/lib/api/domains/guide/types";
import { guideIndexHref } from "../labels";

/** GuideCategoryTabs: Tabs on wider screens, a Select under 640px. Zero-count categories are hidden. */
export function GuideCategoryFilter({
  categories,
  current,
  q,
  base,
}: {
  categories: GuideCategoryCount[];
  current: string;
  q?: string;
  base: string;
}) {
  const router = useRouter();
  const total = categories.reduce((n, c) => n + c.count, 0);
  const options = [{ key: "all", label: "All", count: total }, ...categories.filter((c) => c.count > 0)];
  const go = (value: unknown) => {
    const key = typeof value === "string" ? value : "all";
    router.push(guideIndexHref(base, { q, category: key === "all" ? undefined : key }));
  };
  const labelOf = (key: string) => {
    const o = options.find((x) => x.key === key);
    return o ? `${o.label} (${o.count})` : "All";
  };
  return (
    <>
      <div className="sm:hidden">
        <Select value={current} onValueChange={go} items={options.map((o) => ({ value: o.key, label: labelOf(o.key) }))}>
          <SelectTrigger className="h-11 w-full" aria-label="Category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.key} value={o.key}>
                {labelOf(o.key)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Tabs value={current} onValueChange={go} className="hidden sm:flex">
        <TabsList aria-label="Category" className="h-auto flex-wrap">
          {options.map((o) => (
            <TabsTrigger key={o.key} value={o.key} className="min-h-11">
              {o.label} <span className="text-muted-foreground tabular-nums">{o.count}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </>
  );
}
