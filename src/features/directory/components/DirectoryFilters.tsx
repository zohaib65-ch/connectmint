"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SlidersHorizontalIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { ComboboxField } from "@/components/forms/fields-choice";
import { HouseNumberField } from "@/components/forms/fields-more";
import { SelectField, type Option } from "@/components/forms/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { filterSchema, type FilterValues } from "../schemas";

const KEYS = ["house", "interest", "membership", "status", "category"] as const;

export type DirectoryFiltersProps = {
  show: { house?: boolean; interests?: Option[]; memberships?: Option[]; statuses?: Option[]; categories?: Option[] };
};

function fromParams(params: URLSearchParams): FilterValues {
  return {
    house: params.get("house") ?? "",
    interest: (params.get("interest") ?? "").split(",").filter(Boolean),
    membership: params.get("membership") ?? "",
    status: params.get("status") ?? "",
    category: params.get("category") ?? "",
  };
}

/** Filters in a bottom sheet (phone) or side sheet; applying writes URL search params and the server re-renders. */
export function DirectoryFilters({ show }: DirectoryFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const mobile = useIsMobile();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const form = useForm<FilterValues>({ resolver: zodResolver(filterSchema), mode: "onChange", defaultValues: fromParams(params) });
  const active = KEYS.filter((k) => params.get(k)).length;

  const write = (values: FilterValues | null) => {
    const next = new URLSearchParams(params);
    for (const k of KEYS) next.delete(k);
    if (values) {
      if (values.house.trim()) next.set("house", values.house.trim());
      if (values.interest.length) next.set("interest", values.interest.join(","));
      for (const k of ["membership", "status", "category"] as const) if (values[k]) next.set(k, values[k]);
    }
    next.delete("page");
    const s = next.toString();
    router.push(s ? `${pathname}?${s}` : pathname);
    setOpen(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(fromParams(params));
        setOpen(next);
      }}
    >
      <SheetTrigger render={<Button variant="outline" className="h-11" />}>
        <SlidersHorizontalIcon aria-hidden />
        Filters
        {active ? (
          <Badge className="ml-1 h-5 rounded-control px-1.5 tabular" aria-label={`${active} active`}>
            {active}
          </Badge>
        ) : null}
      </SheetTrigger>
      <SheetContent side={mobile ? "bottom" : "right"} className={mobile ? "rounded-t-overlay" : ""}>
        <SheetHeader>
          <SheetTitle className="font-heading">Filters</SheetTitle>
          <SheetDescription>Narrow the list. Results update when you apply.</SheetDescription>
        </SheetHeader>
        <form id={formId} noValidate onSubmit={form.handleSubmit(write)} className="flex-1 space-y-5 overflow-y-auto px-4">
          {show.house ? <HouseNumberField name="house" control={form.control} label="House number" placeholder="214 or 12-B" /> : null}
          {show.interests ? (
            <ComboboxField
              name="interest"
              control={form.control}
              label="Interests"
              options={show.interests}
              multiple
              placeholder="Search interests"
            />
          ) : null}
          {show.memberships ? (
            <ComboboxField
              name="membership"
              control={form.control}
              label="Committee or group"
              options={show.memberships}
              placeholder="Search committees and groups"
            />
          ) : null}
          {show.statuses ? (
            <SelectField name="status" control={form.control} label="Membership status" options={show.statuses} placeholder="Any status" />
          ) : null}
          {show.categories ? (
            <SelectField name="category" control={form.control} label="Category" options={show.categories} placeholder="Any category" />
          ) : null}
        </form>
        <SheetFooter className="flex-row gap-2">
          <Button variant="ghost" className="h-11" onClick={() => write(null)}>
            Clear filters
          </Button>
          <Button type="submit" form={formId} className="h-11 flex-1" disabled={!form.formState.isValid}>
            Apply
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
