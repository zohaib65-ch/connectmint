"use client";

import { DataTableView, type DataColumn } from "@/components/shared/data/DataTableView";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ItemContent, ItemActions } from "@/components/ui/item";
import type { HouseholdRow, MembershipStatus } from "@/lib/api/domains/directory/types";
import type { ReactNode } from "react";

export const statusProps: Record<
  MembershipStatus,
  { status: "active" | "pending_verification" | "pending" | "deactivated"; label: string }
> = {
  active: { status: "active", label: "Active" },
  pending_verification: { status: "pending_verification", label: "Pending verification" },
  moving_out: { status: "pending", label: "Moving out" },
  inactive: { status: "deactivated", label: "Inactive" },
};

export function MembershipBadge({ status }: { status: MembershipStatus }) {
  return <StatusBadge status={statusProps[status].status} label={statusProps[status].label} size="sm" />;
}

const adultNames = (h: HouseholdRow) => h.adults.map((a) => (a.optedIn ? a.name : "Resident")).join(", ") || "No adults listed";

/** DIR-02: DataTableView on desktop, Item rows on phones; sort and page in the URL. */
export function HouseholdList({
  rows,
  base,
  page,
  pageSize,
  total,
  sort,
  empty,
}: {
  rows: HouseholdRow[];
  base: string;
  page: number;
  pageSize: number;
  total: number;
  sort: string;
  empty: ReactNode;
}) {
  const showStatus = rows.some((r) => r.membershipStatus);
  const columns: DataColumn<HouseholdRow>[] = [
    {
      id: "house",
      header: "House",
      sortable: true,
      cell: (h) => <HouseChip number={h.houseNumber} href={`${base}/directory/households/${h.id}`} />,
    },
    { id: "adults", header: "Adults", cell: (h) => adultNames(h) },
    { id: "count", header: "Number of adults", align: "end", cell: (h) => <span className="tabular">{h.adultCount}</span> },
    ...(showStatus
      ? [
          {
            id: "status",
            header: "Status",
            cell: (h: HouseholdRow) => (h.membershipStatus ? <MembershipBadge status={h.membershipStatus} /> : null),
          },
        ]
      : []),
  ];
  return (
    <DataTableView
      columns={columns}
      rows={rows}
      getRowId={(h) => h.id}
      page={page}
      pageSize={pageSize}
      total={total}
      sort={sort}
      caption="Households"
      empty={empty}
      mobileRow={(h) => (
        <>
          <ItemContent className="min-w-0">
            <HouseChip number={h.houseNumber} href={`${base}/directory/households/${h.id}`} className="h-8 w-fit" />
            <p className="text-sm">{adultNames(h)}</p>
            <p className="text-[13px] text-muted-foreground tabular">
              {h.adultCount} {h.adultCount === 1 ? "adult" : "adults"}
            </p>
          </ItemContent>
          {h.membershipStatus ? (
            <ItemActions>
              <MembershipBadge status={h.membershipStatus} />
            </ItemActions>
          ) : null}
        </>
      )}
    />
  );
}
