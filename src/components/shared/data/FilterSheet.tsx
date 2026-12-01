"use client";

import { SlidersHorizontalIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";

export type FilterSheetProps = {
  /** Search param keys this sheet controls; used for the active count and "Clear filters". */
  keys: string[];
  title?: string;
  description?: string;
  /** Render the controls. `draft` holds pending values; call `set` to change one. */
  children: (draft: Record<string, string>, set: (key: string, value: string) => void) => ReactNode;
};

/** Filters live in URL search params so the server renders the filtered page and links are shareable. */
export function FilterSheet({ keys, title = "Filters", description, children }: FilterSheetProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const current = Object.fromEntries(keys.map((k) => [k, params.get(k) ?? ""]));
  const [draft, setDraft] = useState(current);
  const activeCount = keys.filter((k) => params.get(k)).length;

  const apply = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const k of keys) {
      if (values[k]) next.set(k, values[k]);
      else next.delete(k);
    }
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
    setOpen(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(current);
        setOpen(next);
      }}
    >
      <SheetTrigger render={<Button variant="outline" />}>
        <SlidersHorizontalIcon aria-hidden />
        {title}
        {activeCount ? <Badge className="ml-1 h-5 rounded-control px-1.5 tabular">{activeCount}</Badge> : null}
      </SheetTrigger>
      <SheetContent side={mobile ? "bottom" : "right"} className={mobile ? "rounded-t-overlay" : ""}>
        <SheetHeader>
          <SheetTitle className="font-heading">{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4">{children(draft, (k, v) => setDraft((d) => ({ ...d, [k]: v })))}</div>
        <SheetFooter className="flex-row gap-2">
          <Button variant="ghost" onClick={() => apply({})}>
            Clear filters
          </Button>
          <Button className="flex-1" onClick={() => apply(draft)}>
            Show results
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
