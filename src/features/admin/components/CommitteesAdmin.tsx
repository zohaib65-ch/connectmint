"use client";

import { UsersRoundIcon } from "lucide-react";
import { useState } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import type { AdminCommittee, Page } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { FilterSelect, SearchBox, TextArea, Toolbar, useAdminWrite, useParamNav } from "./kit";

const status = { active: { s: "open", l: "Active" }, inactive: { s: "closed", l: "Paused" }, archived: { s: "archived", l: "Archived" } } as const;

/** ADM-10: every committee, including private and archived ones. */
export function CommitteesAdmin({ campId, base, data, query }: { campId: string; base: string; data: Page<AdminCommittee>; query: { q?: string; status?: string; visibility?: string } }) {
  const path = `${base}/admin/committees`;
  const nav = useParamNav(path, query);
  const { run, pending, online } = useAdminWrite();
  const [archiving, setArchiving] = useState<AdminCommittee | null>(null);
  const [reason, setReason] = useState("");
  const actions = (c: AdminCommittee) => (
    <span className="flex justify-end gap-2">
      <ButtonLink href={`${base}/committees/${c.id}`} size="sm" variant="outline">
        Open
      </ButtonLink>
      {c.status === "archived" ? (
        <Button size="sm" variant="ghost" disabled={!online || pending} onClick={() => run(() => adminAction("restoreCommittee", campId, c.id), { success: `${c.name} restored` })}>
          Restore
        </Button>
      ) : (
        <Button size="sm" variant="ghost" disabled={!online || pending} onClick={() => { setReason(""); setArchiving(c); }}>
          Archive
        </Button>
      )}
    </span>
  );
  const cols: DataColumn<AdminCommittee>[] = [
    { id: "name", header: "Committee", cell: (c) => <span className="flex flex-col"><span className="font-medium">{c.name}</span>{c.parent ? <span className="text-[13px] text-muted-foreground">Under {c.parent}</span> : null}</span> },
    { id: "chair", header: "Chair", hideOnMobile: true, cell: (c) => c.chair ?? "—" },
    { id: "members", header: "Members", align: "end", hideOnMobile: true, cell: (c) => <span className="tabular">{c.members}</span> },
    { id: "visibility", header: "Visibility", hideOnMobile: true, cell: (c) => (c.visibility === "private" ? "Private" : "Public") },
    { id: "budget", header: "Budget", align: "end", hideOnMobile: true, cell: (c) => (c.budget ? <MoneyText value={c.budget} /> : "—") },
    { id: "status", header: "Status", cell: (c) => <StatusBadge status={status[c.status].s} label={status[c.status].l} size="sm" /> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: actions },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <SearchBox label="Search committees" value={query.q ?? ""} onSearch={(q) => nav({ q })} />
        <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any status" }, { value: "active", label: "Active" }, { value: "inactive", label: "Paused" }, { value: "archived", label: "Archived" }]} />
        <FilterSelect label="Visibility" value={query.visibility ?? "all"} onChange={(v) => nav({ visibility: v === "all" ? undefined : v })} options={[{ value: "all", label: "Public and private" }, { value: "public", label: "Public" }, { value: "private", label: "Private" }]} />
        <ButtonLink href={`${base}/committees/new`} className="sm:ml-auto">
          New committee
        </ButtonLink>
      </Toolbar>
      <DataTable
        caption="Committees"
        columns={cols}
        rows={data.items}
        getRowId={(c) => c.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath={path}
        mobileRow={(c) => (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{c.name}</span>
              <StatusBadge status={status[c.status].s} label={status[c.status].l} size="sm" />
            </div>
            <p className="text-[13px] text-muted-foreground">
              {c.chair ? `Chair ${c.chair} · ` : ""}
              {c.members} members · {c.visibility === "private" ? "Private" : "Public"}
            </p>
            {actions(c)}
          </div>
        )}
        empty={<EmptyState icon={UsersRoundIcon} title="No committees match" description="Try another status or create a committee." />}
      />
      <ConfirmDialog
        open={!!archiving}
        onOpenChange={(o) => !o && setArchiving(null)}
        title={archiving ? `Archive ${archiving.name}?` : "Archive"}
        description="Members keep read access to its history. Its events and spending stop. You can restore it later."
        confirmLabel="Archive committee"
        tone="destructive"
        onConfirm={async () => (archiving && reason.trim() ? !!(await run(() => adminAction("archiveCommittee", campId, archiving.id, reason.trim()), { success: `${archiving.name} archived` })) : false)}
      >
        <TextArea id="arch-reason" label="Reason" value={reason} onChange={setReason} />
      </ConfirmDialog>
    </div>
  );
}
