"use client";

import { UserRoundSearchIcon } from "lucide-react";
import { useState } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import type { AdminUser, AssignableRole, Page } from "@/lib/api/domains/admin/types";
import type { RoleKey } from "@/lib/api/types";
import { roleLabels } from "@/lib/permissions/keys";
import { adminAction } from "../actions";
import { FilterSelect, SearchBox, TextArea, Toolbar, useAdminWrite, useParamNav } from "./kit";

const statusBadge = { active: { s: "verified", l: "Active" }, suspended: { s: "revoked", l: "Suspended" }, pending_verification: { s: "awaiting_verification", l: "Pending" } } as const;

export function UsersScreen({
  campId,
  base,
  timeZone,
  data,
  roles,
  query,
}: {
  campId: string;
  base: string;
  timeZone: string;
  data: Page<AdminUser>;
  roles: AssignableRole[];
  query: { q?: string; role?: string; status?: string; sort?: string };
}) {
  const nav = useParamNav(`${base}/admin/users`, query);
  const { run, pending, online } = useAdminWrite();
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [picked, setPicked] = useState<RoleKey[]>([]);
  const [suspending, setSuspending] = useState<AdminUser | null>(null);
  const [reason, setReason] = useState("");

  const openRoles = (u: AdminUser) => {
    setEditing(u);
    setPicked(u.roles);
  };
  const saveRoles = async () => {
    if (!editing) return;
    const done = await run(() => adminAction("saveUserRoles", campId, editing.id, picked, editing.version), { success: "Roles saved" });
    if (done) setEditing(null);
  };

  const columns: DataColumn<AdminUser>[] = [
    {
      id: "name",
      header: "Name",
      sortable: true,
      cell: (u) => (
        <span className="flex flex-col">
          <span className="font-medium">
            {u.name}
            {u.isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
          </span>
          <span className="text-[13px] text-muted-foreground">{u.email}</span>
        </span>
      ),
    },
    { id: "house", header: "House", hideOnMobile: true, cell: (u) => (u.house ? <HouseChip number={u.house} /> : "—") },
    {
      id: "roles",
      header: "Roles",
      cell: (u) => (
        <span className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <Badge key={r} variant="secondary">
              {roleLabels[r]}
            </Badge>
          ))}
          {u.scoped.map((sc) => (
            <Badge key={sc.label} variant="outline">
              {sc.label}
            </Badge>
          ))}
        </span>
      ),
    },
    { id: "status", header: "Status", cell: (u) => <StatusBadge status={statusBadge[u.status].s} label={statusBadge[u.status].l} size="sm" /> },
    { id: "lastActiveAt", header: "Last active", sortable: true, hideOnMobile: true, cell: (u) => (u.lastActiveAt ? <DateText value={u.lastActiveAt} format="relative" timeZone={timeZone} /> : "—") },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (u) => <RowMenu u={u} disabled={!online || pending} onRoles={() => openRoles(u)} onSuspend={() => { setReason(""); setSuspending(u); }} onRestore={() => run(() => adminAction("restoreUser", campId, u.id), { success: `${u.name} can sign in again` })} />,
    },
  ];

  return (
    <div className="space-y-4">
      <Toolbar>
        <SearchBox label="Search name, email or house" value={query.q ?? ""} onSearch={(q) => nav({ q })} />
        <FilterSelect label="Role" value={query.role ?? "all"} onChange={(v) => nav({ role: v === "all" ? undefined : v })} options={[{ value: "all", label: "All roles" }, ...roles.map((r) => ({ value: r.role, label: r.label })), { value: "coordinator", label: "Coordinator" }]} />
        <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any status" }, { value: "active", label: "Active" }, { value: "pending_verification", label: "Pending" }, { value: "suspended", label: "Suspended" }]} />
      </Toolbar>
      <DataTable
        caption="Users"
        columns={columns}
        rows={data.items}
        getRowId={(u) => u.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        sort={query.sort ?? "name"}
        basePath={`${base}/admin/users`}
        mobileRow={(u) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{u.name}</p>
              <p className="truncate text-[13px] text-muted-foreground">{[u.house, u.roles.map((r) => roleLabels[r]).join(", ")].filter(Boolean).join(" · ")}</p>
              <StatusBadge status={statusBadge[u.status].s} label={statusBadge[u.status].l} size="sm" className="mt-1" />
            </div>
            <RowMenu u={u} disabled={!online || pending} onRoles={() => openRoles(u)} onSuspend={() => { setReason(""); setSuspending(u); }} onRestore={() => run(() => adminAction("restoreUser", campId, u.id), { success: `${u.name} can sign in again` })} />
          </div>
        )}
        empty={<EmptyState icon={UserRoundSearchIcon} title="No users match" description="Try another name, role or status." />}
      />

      <ResponsiveDialog
        open={!!editing}
        onOpenChange={(o) => !o && !pending && setEditing(null)}
        title={editing ? `Roles for ${editing.name}` : "Roles"}
        description="People can hold several roles. Coordinator access comes from delegations, not from here."
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={saveRoles} disabled={pending || !online || !picked.length} aria-busy={pending}>
              Save roles
            </Button>
          </>
        }
      >
        <fieldset className="space-y-3">
          <legend className="sr-only">Roles</legend>
          {roles.map((r) => {
            const id = `role-${r.role}`;
            const lockSelf = editing?.isSelf && r.role === "camp_admin";
            return (
              <div key={r.role} className="flex items-start gap-3">
                <Checkbox
                  id={id}
                  checked={picked.includes(r.role)}
                  disabled={lockSelf}
                  onCheckedChange={(c) => setPicked((p) => (c ? [...p, r.role] : p.filter((x) => x !== r.role)))}
                />
                <Label htmlFor={id} className="flex flex-col items-start gap-0.5 font-normal">
                  <span className="font-medium">{r.label}</span>
                  <span className="text-[13px] text-muted-foreground">{lockSelf ? "You can't remove your own admin role." : r.description}</span>
                </Label>
              </div>
            );
          })}
        </fieldset>
      </ResponsiveDialog>

      <ConfirmDialog
        open={!!suspending}
        onOpenChange={(o) => !o && setSuspending(null)}
        title={suspending ? `Suspend ${suspending.name}?` : "Suspend"}
        description="They're signed out of this camp at once and can't sign in until you restore them. Their content stays."
        confirmLabel="Suspend"
        tone="destructive"
        onConfirm={async () => {
          if (!suspending || !reason.trim()) return false;
          return !!(await run(() => adminAction("suspendUser", campId, suspending.id, reason.trim()), { success: `${suspending.name} is suspended` }));
        }}
      >
        <TextArea id="suspend-reason" label="Reason (kept in the audit log)" value={reason} onChange={setReason} />
      </ConfirmDialog>
    </div>
  );
}

function RowMenu({ u, disabled, onRoles, onSuspend, onRestore }: { u: AdminUser; disabled: boolean; onRoles: () => void; onSuspend: () => void; onRestore: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={disabled} aria-label={`Actions for ${u.name}`} />}>Manage</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onRoles}>Change roles</DropdownMenuItem>
        {u.isSelf ? null : u.status === "suspended" ? <DropdownMenuItem onClick={onRestore}>Restore access</DropdownMenuItem> : <DropdownMenuItem variant="destructive" onClick={onSuspend}>Suspend</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
