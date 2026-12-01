"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const options = [
  { value: "all", label: "All" },
  { value: "group", label: "Groups" },
  { value: "committee", label: "Committees" },
] as const;

/** "All", "Groups", "Committees": sets `?kind=`. */
export function KindToggle({ value }: { value: "all" | "group" | "committee" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <ToggleGroup
      aria-label="Show"
      value={[value]}
      onValueChange={(next: string[]) => {
        const v = next[0];
        if (!v) return;
        const sp = new URLSearchParams(params);
        if (v === "all") sp.delete("kind");
        else sp.set("kind", v);
        sp.delete("page");
        const s = sp.toString();
        router.push(s ? `${pathname}?${s}` : pathname);
      }}
      variant="outline"
      className="w-full sm:w-auto"
    >
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} className="h-11 flex-1 px-4 sm:flex-none">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
