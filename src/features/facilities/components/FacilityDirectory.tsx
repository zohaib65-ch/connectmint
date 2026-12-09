"use client";

import Link from "next/link";
import { BuildingIcon, ChevronRightIcon, SlidersHorizontalIcon, WrenchIcon } from "lucide-react";
import { DatePicker, TimeSelect } from "@/components/forms/fields-advanced";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import { PlainSelect } from "@/features/bus/components/BusClient";
import { useOnline } from "@/hooks/use-online";
import type { FacilitySummary } from "@/lib/api/domains/facilities/types";
import { FilterField } from "../../common/FilterField";
import { FocusRefresh, initials } from "../../common/client";
import { durationText, facilityStatusBadge, facilityTypeLabel, facilityTypeOptions, fmtDate } from "../labels";

const DURATIONS = [30, 60, 90, 120, 180, 240, 360, 480].map((m) => ({ value: String(m), label: durationText(m) }));
const FILTER_KEYS = ["date", "from", "duration", "type", "minCapacity", "equipment"];

type Props = {
  base: string;
  items: FacilitySummary[];
  canManage: boolean;
  today: string;
  query: { q?: string; date?: string; from?: string; duration?: number; filtered: boolean };
};

function validate(d: Record<string, string>) {
  const e: Record<string, string> = {};
  if (d.date && !d.from) e.from = "Pick a start time to check availability.";
  if (d.date && !d.duration) e.duration = "Pick how long you need the space.";
  if (d.minCapacity && !/^\d{1,4}$/.test(d.minCapacity)) e.minCapacity = "Enter a whole number of people.";
  else if (d.minCapacity && (Number(d.minCapacity) < 1 || Number(d.minCapacity) > 1000)) e.minCapacity = "Enter a whole number of people.";
  return e;
}

/** FAC-01: bookable facilities as rows with capacity, equipment and status; "Find a time" checks live availability. */
export function FacilityDirectory({ base, items, canManage, today, query }: Props) {
  const online = useOnline();
  const timeSearch = query.date && query.from && query.duration;
  return (
    <div className="flex flex-col gap-4">
      <FocusRefresh />
      <OfflineBanner />
      <DirectorySearch placeholder="Search facilities by name" label="Search facilities">
        {online ? (
          <FilterSheet keys={FILTER_KEYS} title="Find a time" description="Pick a date, time and length to see which spaces are free." validate={validate}>
            {(d, set, errors) => (
              <>
                <FilterField id="f-date" label="Date">
                  <DatePicker id="f-date" value={d.date} onChange={(v) => set("date", v)} disabled={(x) => x < new Date(`${today}T00:00:00`)} clearable />
                </FilterField>
                <FilterField id="f-from" label="Start time" error={errors.from}>
                  <TimeSelect id="f-from" value={d.from} onChange={(v) => set("from", v)} from="06:00" to="22:00" invalid={Boolean(errors.from)} />
                </FilterField>
                <FilterField id="f-duration" label="Duration" error={errors.duration}>
                  <PlainSelect id="f-duration" label="Duration" hideLabel value={d.duration ?? ""} onChange={(v) => set("duration", v)} options={DURATIONS} placeholder="How long?" />
                </FilterField>
                <PlainSelect id="f-type" label="Type" value={d.type ?? ""} onChange={(v) => set("type", v)} options={facilityTypeOptions} placeholder="Any type" />
                <FilterField id="f-cap" label="Minimum capacity" error={errors.minCapacity}>
                  <Input id="f-cap" inputMode="numeric" className="h-11" value={d.minCapacity ?? ""} onChange={(e) => set("minCapacity", e.target.value)} placeholder="For example 20" aria-invalid={Boolean(errors.minCapacity)} />
                </FilterField>
                <FilterField id="f-eq" label="Equipment">
                  <Input id="f-eq" className="h-11" value={d.equipment ?? ""} onChange={(e) => set("equipment", e.target.value)} placeholder="For example projector" />
                </FilterField>
              </>
            )}
          </FilterSheet>
        ) : (
          <span className="inline-flex flex-col gap-1">
            <Button variant="outline" disabled>
              <SlidersHorizontalIcon aria-hidden />
              Find a time
            </Button>
            <span className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to check live availability.</span>
          </span>
        )}
      </DirectorySearch>

      {timeSearch ? (
        <p className="text-sm text-muted-foreground">
          Showing availability for {fmtDate(query.date!)}, {query.from} for {durationText(query.duration!)}.
        </p>
      ) : null}

      {items.length === 0 ? (
        query.filtered ? (
          <EmptyState
            icon={BuildingIcon}
            title="No facilities match these filters"
            description="Try a different time or remove a filter."
            action={<ButtonLink href={`${base}/facilities`} variant="outline">Clear filters</ButtonLink>}
          />
        ) : (
          <EmptyState
            icon={BuildingIcon}
            title="Facilities show here"
            description="Your camp hasn't added any bookable spaces yet."
            action={canManage ? <ButtonLink href={`${base}/facilities/manage?tab=facilities`}>Add facility</ButtonLink> : undefined}
          />
        )
      ) : (
        <ItemGroup className="gap-3">
          {items.map((f) => (
            <FacilityRow key={f.id} f={f} href={`${base}/facilities/${f.id}`} showAvailability={Boolean(timeSearch)} />
          ))}
        </ItemGroup>
      )}
    </div>
  );
}

/** One facility: photo, name, type, capacity, status, equipment and its alert, approval label, availability. */
export function FacilityRow({ f, href, showAvailability }: { f: FacilitySummary; href: string; showAvailability?: boolean }) {
  const badge = facilityStatusBadge[f.status];
  const equipment = f.equipment.map((e) => e.name);
  return (
    <Item variant="outline" className="bg-card" render={<Link href={href} />}>
      <ItemMedia>
        <Avatar className="size-14 rounded-control">
          {f.photoUrl ? <AvatarImage src={f.photoUrl} alt="" /> : null}
          <AvatarFallback className="rounded-control">{initials(f.name)}</AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent className="min-w-0 gap-1">
        <ItemTitle className="flex flex-wrap items-center gap-2">
          {f.name}
          <StatusBadge status={badge.status} label={badge.label} size="sm" />
          {f.requiresApproval ? <Badge variant="outline">Requires approval</Badge> : null}
        </ItemTitle>
        <ItemDescription className="line-clamp-none">
          {facilityTypeLabel[f.type]}. Up to {f.capacity} {f.capacity === 1 ? "person" : "people"}.
        </ItemDescription>
        {equipment.length ? <p className="text-sm text-muted-foreground">Equipment: {equipment.slice(0, 4).join(", ")}{equipment.length > 4 ? ` and ${equipment.length - 4} more` : ""}</p> : null}
        {f.equipmentOutOfService ? (
          <p className="flex items-center gap-1.5 text-sm text-foreground">
            <WrenchIcon aria-hidden className="size-4 text-attention" />
            {f.equipmentOutOfService} {f.equipmentOutOfService === 1 ? "item" : "items"} out of service
          </p>
        ) : null}
        {f.status === "closed_maintenance" ? (
          <Alert className="mt-1 bg-destructive-soft">
            <AlertDescription className="text-foreground">
              Closed for maintenance{f.reopensOn ? ` until ${fmtDate(f.reopensOn)}` : ""}. {f.maintenanceNote}
            </AlertDescription>
          </Alert>
        ) : null}
      </ItemContent>
      <ItemActions className="flex-col items-end gap-2 self-center">
        {showAvailability && f.availableForQuery !== undefined ? (
          <StatusBadge status={f.availableForQuery ? "available" : "full"} label={f.availableForQuery ? "Available" : "Not available"} size="sm" />
        ) : null}
        <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
}
