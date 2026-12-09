"use client";

import { Button } from "@/components/ui/button";
import { UserCogIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Badge } from "@/components/ui/badge";
import type { Delegation, DelegationPage, DelegationStatus } from "@/lib/api/domains/delegations/types";
import { delegationAreas } from "@/lib/permissions/delegation-keys";
import { FilterSelect, SearchBox, Toolbar, useParamNav } from "./kit";

export const delegationStatus: Record<DelegationStatus, { s: "verified" | "scheduled" | "expired" | "revoked"; l: string }> = {
  active: { s: "verified", l: "Active" },
  scheduled: { s: "scheduled", l: "Scheduled" },
  expired: { s: "expired", l: "Expired" },
  revoked: { s: "revoked", l: "Revoked" },
};

/** Days until a date (negative when past). */
export const daysUntil = (iso: string) => Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000);

/** ADM-13: every delegation in the camp, by status. */
export function DelegationsList({ base, timeZone, data, query }: { base: string; timeZone: string; data: DelegationPage; query: { status?: string; area?: string; q?: string } }) {
  const router = useRouter();
  const path = `${base}/admin/delegations`;
  const nav = useParamNav(path, query);
  const status = (query.status as DelegationStatus | undefined) ?? "all";
  const open = (d: Delegation) => router.push(`${path}/${d.id}`);
  const expiry = (d: Delegation) => {
    if (!d.expiresAt) return <span className="text-muted-foreground">No end date</span>;
    const days = daysUntil(d.expiresAt);
    return (
      <span className="flex flex-col">
        <DateText value={d.expiresAt} format="dateLong" timeZone={timeZone} />
        {d.status === "active" && days <= 14 ? <span className="text-[13px] text-attention-foreground">In {days} days</span> : null}
      </span>
    );
  };
  const cols: DataColumn<Delegation>[] = [
    {
      id: "person",
      header: "Coordinator",
      cell: (d) => (
        <span className="flex items-center gap-2">
          <span className="font-medium">{d.person.name}</span>
          {d.person.house ? <HouseChip number={d.person.house} /> : null}
        </span>
      ),
    },
    {
      id: "area",
      header: "Area",
      cell: (d) => (
        <span className="flex flex-col">
          <span>
            {d.areaLabel}
            {d.parentId ? <Badge variant="outline" className="ml-2">Assistant</Badge> : null}
          </span>
          <span className="text-[13px] text-muted-foreground">{d.mode === "full" ? "Full control" : `${d.keys.length} tools`}</span>
        </span>
      ),
    },
    { id: "limit", header: "Spending limit", align: "end", hideOnMobile: true, cell: (d) => (d.limit ? <MoneyText value={d.limit} /> : "—") },
    { id: "expires", header: "Ends", hideOnMobile: true, cell: expiry },
    { id: "status", header: "Status", cell: (d) => <StatusBadge status={delegationStatus[d.status].s} label={delegationStatus[d.status].l} size="sm" /> },
  ];
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-4">
      <NavTabs
        label="Delegation status"
        active={status}
        tabs={[
          { id: "all", label: "All", href: path, count: total },
          ...(["active", "scheduled", "expired", "revoked"] as const).map((s) => ({ id: s, label: delegationStatus[s].l, href: `${path}?status=${s}`, count: data.counts[s] })),
        ]}
      />
      <Toolbar>
        <SearchBox label="Search coordinator or area" value={query.q ?? ""} onSearch={(q) => nav({ q })} />
        <FilterSelect label="Area" value={query.area ?? "all"} onChange={(v) => nav({ area: v === "all" ? undefined : v })} options={[{ value: "all", label: "All areas" }, ...delegationAreas.map((a) => ({ value: a.key, label: a.label }))]} />
        <ButtonLink href={`${path}/new`} className="sm:ml-auto">
          Appoint a coordinator
        </ButtonLink>
      </Toolbar>
      <DataTable
        caption="Delegations"
        columns={cols}
        rows={data.items}
        getRowId={(d) => d.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath={path}
        onRowClick={open}
        mobileRow={(d) => (
          <Button type="button" variant="ghost" className="h-auto justify-start whitespace-normal p-0 font-normal hover:bg-transparent flex w-full items-start justify-between gap-3 text-left" onClick={() => open(d)}>
            <span>
              <span className="block font-medium">{d.person.name}</span>
              <span className="block text-[13px] text-muted-foreground">
                {d.areaLabel} · {d.mode === "full" ? "Full control" : `${d.keys.length} tools`}
              </span>
            </span>
            <StatusBadge status={delegationStatus[d.status].s} label={delegationStatus[d.status].l} size="sm" />
          </Button>
        )}
        empty={<EmptyState icon={UserCogIcon} title="No delegations here" description="Appoint a coordinator to hand an area, like Social or Bus Duty, to a resident." action={<ButtonLink href={`${path}/new`}>Appoint a coordinator</ButtonLink>} />}
      />
    </div>
  );
}
