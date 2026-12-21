"use client";

import { BadgeCheckIcon, SearchXIcon, SendIcon, UsersIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { Pager } from "@/components/shared/data/Pager";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Field, FieldLabel } from "@/components/ui/field";
import { ItemGroup } from "@/components/ui/item";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import type { ContactRequest, ListingSummary, MarketplaceFacets } from "@/lib/api/domains/marketplace/types";
import { FocusRefresh, OnlineOnlyPage, plural } from "../../common/client";
import { availabilityText, listParam, timeOfDayOptions, weekdayOptions } from "../labels";
import { ChipFilter, ContactRequestRow, ProviderCard, providerGrid } from "./MarketplaceParts";

type Ctx = { campId: string; base: string; timeZone: string; viewerId: string };

/** Multi-select toggle chips for a FilterSheet key stored as "a,b,c". */
export function MultiToggle({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; ariaLabel?: string }[];
}) {
  return (
    <Field>
      <FieldLabel id={`${id}-label`}>{label}</FieldLabel>
      <ToggleGroup
        multiple
        variant="outline"
        aria-labelledby={`${id}-label`}
        value={listParam(value)}
        onValueChange={(next: string[]) => onChange(next.join(","))}
        className="flex-wrap justify-start"
      >
        {options.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} aria-label={o.ariaLabel} className="min-h-11 px-3">
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}

/** MKT-01: verified listings and the household's contact requests. */
export function Marketplace({
  ctx,
  tab,
  listings,
  requests,
  facets,
  query,
}: {
  ctx: Ctx;
  tab: "listings" | "requests";
  listings: { items: ListingSummary[]; total: number } | null;
  requests: { items: ContactRequest[]; total: number; openCount: number };
  facets: MarketplaceFacets | null;
  query: { page: number; pageSize: number; filtered: boolean };
}) {
  return (
    <OnlineOnlyPage title="The marketplace needs a connection" description="You're offline. Connect to browse the marketplace.">
      <FocusRefresh />
      <OfflineBanner message="You're offline. Connect to browse the marketplace." />
      <div className="flex flex-col gap-4">
        <NavTabs
          label="Marketplace"
          active={tab}
          tabs={[
            { id: "listings", label: "Listings", href: `${ctx.base}/marketplace/staff` },
            { id: "requests", label: "My requests", href: `${ctx.base}/marketplace/staff?tab=requests`, count: requests.openCount || undefined },
          ]}
        />
        {tab === "listings" && listings && facets ? (
          <>
            <DirectorySearch placeholder="Search by name, service or keyword" label="Search listings">
              <FilterSheet keys={["service", "language", "weekday", "timeOfDay"]} title="Filter listings">
                {(d, set) => (
                  <>
                    <MultiToggle
                      id="mf-service"
                      label="Service"
                      value={d.service ?? ""}
                      onChange={(v) => set("service", v)}
                      options={facets.services.map((s) => ({ value: s, label: s }))}
                    />
                    <MultiToggle
                      id="mf-language"
                      label="Language"
                      value={d.language ?? ""}
                      onChange={(v) => set("language", v)}
                      options={facets.languages.map((s) => ({ value: s, label: s }))}
                    />
                    <MultiToggle
                      id="mf-days"
                      label="Days"
                      value={d.weekday ?? ""}
                      onChange={(v) => set("weekday", v)}
                      options={weekdayOptions}
                    />
                    <MultiToggle
                      id="mf-time"
                      label="Time of day"
                      value={d.timeOfDay ?? ""}
                      onChange={(v) => set("timeOfDay", v)}
                      options={timeOfDayOptions}
                    />
                  </>
                )}
              </FilterSheet>
            </DirectorySearch>
            <ScrollArea className="-mt-2 w-full">
              <div className="flex w-max items-center gap-2 pb-2">
                <span className="flex h-11 items-center gap-1.5 rounded-full bg-success-soft px-4 text-sm font-medium text-success">
                  <BadgeCheckIcon aria-hidden className="size-4" />
                  All verified
                </span>
                <ChipFilter label="Availability" param="timeOfDay" options={timeOfDayOptions} />
                <span aria-hidden className="h-6 w-px bg-border" />
                <ChipFilter label="Service type" param="service" options={facets.services.map((s) => ({ value: s, label: s }))} />
              </div>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
            {listings.items.length ? (
              <>
                <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
                  {plural(listings.total, "verified listing")}
                </p>
                <ul className={providerGrid}>
                  {listings.items.map((l) => (
                    <ProviderCard
                      key={l.id}
                      name={l.staff.displayName}
                      photoUrl={l.staff.photoUrl}
                      headline={l.headline}
                      services={l.services}
                      availability={l.availability.weekdays.length ? availabilityText(l.availability) : undefined}
                      href={`${ctx.base}/marketplace/${l.id}`}
                      footnote={<p className="mt-1">{l.languages.join(", ")}</p>}
                    />
                  ))}
                </ul>
                <Pager page={query.page} pageSize={query.pageSize} total={listings.total} />
              </>
            ) : query.filtered ? (
              <EmptyState
                icon={SearchXIcon}
                title="No verified listings match these filters"
                description="Try fewer filters or a different search."
                action={
                  <ButtonLink href={`${ctx.base}/marketplace/staff`} variant="outline">
                    Clear filters
                  </ButtonLink>
                }
              />
            ) : (
              <EmptyState
                icon={UsersIcon}
                title="Verified staff listings show here"
                description="No one is offering services in your camp right now. Check the staff directory."
                action={<ButtonLink href={`${ctx.base}/marketplace/staff-directory`}>Staff directory</ButtonLink>}
              />
            )}
          </>
        ) : null}
        {tab === "requests" ? (
          requests.items.length ? (
            <>
              <ItemGroup className="gap-3">
                {requests.items.map((r) => (
                  <ContactRequestRow key={r.id} r={r} campId={ctx.campId} base={ctx.base} viewerId={ctx.viewerId} timeZone={ctx.timeZone} />
                ))}
              </ItemGroup>
              <Pager page={query.page} pageSize={20} total={requests.total} />
            </>
          ) : (
            <EmptyState icon={SendIcon} title="Requests you send to staff show here" description="You haven't contacted anyone yet." />
          )
        ) : null}
      </div>
    </OnlineOnlyPage>
  );
}
