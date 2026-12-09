"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BadgeCheckIcon, SearchXIcon, UsersIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Pager } from "@/components/shared/data/Pager";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { hrefWith } from "@/components/shared/data/url-params";
import { MetaList } from "@/components/shared/display/MetaList";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PlainSelect } from "@/features/bus/components/BusClient";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import type { MarketplaceFacets, StaffEntry } from "@/lib/api/domains/marketplace/types";
import { OnlineOnlyPage, PersonAvatar } from "../../common/client";
import { ChipFilter, ProviderCard, VerificationPanel, VerifiedBadge, providerGrid } from "./MarketplaceParts";

type Ctx = { base: string; timeZone: string; admin: boolean };

/** MKT-03: verified household staff, with a details dialog (`?staff=`). */
export function StaffDirectory({
  ctx,
  staff,
  facets,
  query,
}: {
  ctx: Ctx;
  staff: { items: StaffEntry[]; total: number };
  facets: MarketplaceFacets;
  query: { page: number; pageSize: number; filtered: boolean };
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const selected = staff.items.find((s) => s.id === params.get("staff"));
  const open = (id: string | null) => hrefWith(pathname, params, { staff: id });
  return (
    <OnlineOnlyPage title="The staff directory needs a connection" description="You're offline. Connect to search the staff directory.">
      <OfflineBanner message="You're offline. Connect to search the staff directory." />
      <div className="flex flex-col gap-4">
        <DirectorySearch placeholder="Search by name" label="Search staff">
          <FilterSheet keys={["role", "language"]} title="Filter staff">
            {(d, set) => (
              <>
                <PlainSelect
                  id="sd-role"
                  label="Role"
                  value={d.role ?? ""}
                  onChange={(v) => set("role", v)}
                  options={facets.roles.map((r) => ({ value: r, label: r }))}
                  placeholder="Any role"
                />
                <PlainSelect
                  id="sd-lang"
                  label="Language"
                  value={d.language ?? ""}
                  onChange={(v) => set("language", v)}
                  options={facets.languages.map((r) => ({ value: r, label: r }))}
                  placeholder="Any language"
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
            <ChipFilter label="Role" param="role" multiple={false} options={facets.roles.map((r) => ({ value: r, label: r }))} />
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
        {staff.items.length ? (
          <>
            <ul className={providerGrid}>
              {staff.items.map((s) => (
                <ProviderCard
                  key={s.id}
                  name={s.displayName}
                  photoUrl={s.photoUrl}
                  services={s.roles}
                  availability={s.listingId ? "Offering services in the marketplace" : undefined}
                  href={open(s.id)}
                  footnote={
                    <>
                      <p className="mt-1">{s.languages.join(", ")}</p>
                      {ctx.admin && s.verification.expiresAt ? (
                        <p className="mt-1 tabular-nums">Verification expires {s.verification.expiresAt}</p>
                      ) : null}
                    </>
                  }
                />
              ))}
            </ul>
            <Pager page={query.page} pageSize={query.pageSize} total={staff.total} />
          </>
        ) : query.filtered ? (
          <EmptyState
            icon={SearchXIcon}
            title="No staff match these filters"
            description="Try a different name or fewer filters."
            action={
              <ButtonLink href={`${ctx.base}/marketplace/staff-directory`} variant="outline">
                Clear filters
              </ButtonLink>
            }
          />
        ) : (
          <EmptyState
            icon={UsersIcon}
            title="Verified staff show here"
            description="No household staff have been verified in your camp yet."
            action={ctx.admin ? <ButtonLink href={`${ctx.base}/admin`}>Manage verification</ButtonLink> : undefined}
          />
        )}
      </div>
      <ResponsiveDialog
        open={Boolean(selected)}
        onOpenChange={(o) => !o && router.push(open(null), { scroll: false })}
        title={selected?.displayName ?? "Staff member"}
        footer={
          selected?.listingId ? (
            <ButtonLink href={`${ctx.base}/marketplace/${selected.listingId}`} className="min-h-11">
              View listing
            </ButtonLink>
          ) : undefined
        }
      >
        {selected ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <PersonAvatar name={selected.displayName} photoUrl={selected.photoUrl} className="size-14" />
              <VerifiedBadge />
            </div>
            <MetaList
              items={[
                { label: "Roles", value: selected.roles.join(", ") },
                { label: "Languages", value: selected.languages.join(", ") },
              ]}
            />
            <VerificationPanel
              verifiedAt={selected.verification.verifiedAt}
              checks={selected.verification.checks}
              expiresAt={selected.verification.expiresAt}
              timeZone={ctx.timeZone}
            />
            {!selected.listingId ? (
              <p className="text-sm text-muted-foreground">
                {selected.displayName} isn&apos;t offering services in the marketplace right now.
              </p>
            ) : null}
          </div>
        ) : null}
      </ResponsiveDialog>
    </OnlineOnlyPage>
  );
}
