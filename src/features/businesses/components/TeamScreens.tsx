"use client";

// Employees (M4 module 2): the team list with role assignment and invitations, leave approvals and shifts. Every
// control shows only when the viewer's role allows it; the server repeats each check.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarClockIcon, CheckIcon, ClockIcon, DownloadIcon, UserPlusIcon, UsersRoundIcon, XIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { FilterSelect, SelectInput, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { downloadCsv } from "@/features/households/csv";
import type { Business, BusinessClient, BusinessMember, BusinessShift, LeaveRequest } from "@/lib/api/domains/businesses/types";
import { decideLeaveAction, exportRowsAction, inviteMemberAction } from "../actions";
import { ASSIGNABLE_ROLES, can, employmentLabel, leaveBadge, leaveKindLabel, memberStatusBadge, moduleOn, roleDescription, roleLabel } from "../labels";
import { RoleBadge } from "./BusinessBits";

export type TeamTab = "people" | "leave" | "shifts";

export function LeaveDecisionButtons({ businessId, leave }: { businessId: string; leave: LeaveRequest }) {
  const { run, pending } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  const decide = async (d: "approved" | "declined") => {
    setBusy(d);
    await run(() => decideLeaveAction(businessId, leave.id, d, leave.version), { success: d === "approved" ? `${leave.memberName}’s leave approved` : `${leave.memberName}’s leave declined` });
    setBusy(null);
  };
  return (
    <div className="flex gap-2">
      <SubmitButton size="sm" pending={pending && busy === "approved"} disabled={pending} onClick={() => decide("approved")}>
        <CheckIcon aria-hidden />
        Approve
      </SubmitButton>
      <SubmitButton size="sm" variant="outline" pending={pending && busy === "declined"} disabled={pending} onClick={() => decide("declined")}>
        <XIcon aria-hidden />
        Decline
      </SubmitButton>
    </div>
  );
}

function InviteDialog({ business: b, clients, open, onOpenChange }: { business: Business; clients: BusinessClient[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key, setKey] = useState(newKey);
  const [f, setF] = useState({ name: "", email: "", jobTitle: "", role: "employee", employment: "full_time", locationIds: b.locations.length === 1 ? [b.locations[0]!.id] : ([] as string[]), clientId: "" });
  const customer = f.role === "customer";
  const roles = ASSIGNABLE_ROLES.filter((r) => r !== "customer" || (moduleOn(b, "clients") && clients.length));
  const submit = async () => {
    const r = await run(() => inviteMemberAction(b.id, { ...f, employment: customer ? "client" : f.role === "contractor" ? "contract" : f.employment, clientId: customer ? f.clientId || undefined : undefined, key }), { success: `Invitation sent to ${f.email || "them"}` });
    if (r) {
      setKey(newKey());
      onOpenChange(false);
    }
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Invite someone"
      description={`They get an email invitation to ${b.name}. Their role decides what they can see and do; locations decide where.`}
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Send invitation
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="i-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
        <TextInput id="i-email" type="email" label="Email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} />
        <SelectInput id="i-role" label="Role" value={f.role} onChange={(role) => setF({ ...f, role })} options={roles.map((r) => ({ value: r, label: roleLabel[r] }))} error={errors.role} description={roleDescription[f.role as keyof typeof roleDescription]} />
        {customer ? (
          <SelectInput id="i-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={clients.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} description="They only ever see this client’s bookings and invoices." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id="i-title" label="Job title" value={f.jobTitle} onChange={(jobTitle) => setF({ ...f, jobTitle })} error={errors.jobTitle} maxLength={80} />
            {f.role === "contractor" ? null : (
              <SelectInput id="i-emp" label="Employment" value={f.employment} onChange={(employment) => setF({ ...f, employment })} options={(["full_time", "part_time"] as const).map((e) => ({ value: e, label: employmentLabel[e] }))} />
            )}
          </div>
        )}
        <FieldSet>
          <FieldLegend variant="label">Locations</FieldLegend>
          {b.locations.map((l) => (
            <Field key={l.id} orientation="horizontal">
              <Checkbox
                id={`i-loc-${l.id}`}
                checked={f.locationIds.includes(l.id)}
                disabled={l.paused}
                onCheckedChange={(c) => setF({ ...f, locationIds: c ? [...f.locationIds, l.id] : f.locationIds.filter((x) => x !== l.id) })}
              />
              <FieldLabel htmlFor={`i-loc-${l.id}`} className="font-normal">
                {l.name}
                {l.paused ? <Badge variant="outline">Paused</Badge> : null}
              </FieldLabel>
            </Field>
          ))}
          {errors.locationIds ? <FieldError>{errors.locationIds}</FieldError> : null}
        </FieldSet>
      </div>
    </ResponsiveDialog>
  );
}

function People({ business: b, members, clients, inviting }: { business: Business; members: BusinessMember[]; clients: BusinessClient[]; inviting: boolean }) {
  const router = useRouter();
  const base = `/business/${b.slug}`;
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("current");
  const [open, setOpen] = useState(inviting);
  const [exporting, setExporting] = useState(false);
  const rows = useMemo(
    () => members.filter((m) => (role === "all" || m.role === role) && (status === "all" || (status === "current" ? m.status !== "ended" : m.status === status))),
    [members, role, status],
  );
  const locName = (ids: string[]) => ids.map((id) => b.locations.find((l) => l.id === id)?.name).filter(Boolean).join(", ") || "Another location";
  const columns: DataColumn<BusinessMember>[] = [
    {
      id: "name",
      header: "Name",
      sortable: true,
      sortValue: (m) => m.name,
      cell: (m) => (
        <Link href={`${base}/team/${m.id}`} className="font-medium underline-offset-4 hover:underline">
          {m.name}
          {m.isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
        </Link>
      ),
    },
    { id: "title", header: "Job title", cell: (m) => m.jobTitle, hideOnMobile: true },
    { id: "role", header: "Role", sortable: true, sortValue: (m) => ASSIGNABLE_ROLES.indexOf(m.role as never), cell: (m) => <RoleBadge role={m.role} /> },
    { id: "locations", header: "Locations", cell: (m) => locName(m.locationIds) },
    { id: "employment", header: "Employment", cell: (m) => employmentLabel[m.employment], hideOnMobile: true },
    { id: "status", header: "Status", cell: (m) => <StatusBadge size="sm" {...memberStatusBadge[m.status]} /> },
  ];
  const exportCsv = async () => {
    setExporting(true);
    const r = await exportRowsAction(b.id, "team");
    setExporting(false);
    if (r.ok) downloadCsv(`${b.slug}-team.csv`, r.data.header, r.data.rows);
  };
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Role" value={role} onChange={setRole} options={[{ value: "all", label: "Every role" }, ...ASSIGNABLE_ROLES.concat().map((r) => ({ value: r, label: roleLabel[r] })), { value: "owner", label: roleLabel.owner }]} />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "current", label: "Current team" },
            { value: "active", label: "Active" },
            { value: "on_leave", label: "On leave" },
            { value: "invited", label: "Invited" },
            { value: "ended", label: "Left" },
            { value: "all", label: "Everyone" },
          ]}
        />
        <div className="flex gap-2 sm:ml-auto">
          {can(b, "team.manage") ? (
            <SubmitButton variant="outline" pending={exporting} onClick={exportCsv}>
              <DownloadIcon aria-hidden />
              Export CSV
            </SubmitButton>
          ) : null}
          {can(b, "members.manage") ? (
            <Button onClick={() => setOpen(true)}>
              <UserPlusIcon aria-hidden />
              Invite someone
            </Button>
          ) : null}
        </div>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(m) => m.id}
        sortMode="client"
        caption="Team"
        onRowClick={(m) => router.push(`${base}/team/${m.id}`)}
        empty={
          <EmptyState
            icon={UsersRoundIcon}
            title={members.length ? "Nobody matches these filters" : "Just you so far"}
            description={members.length ? "Try another role or status." : "Invite your team and give each person a role and their locations."}
            action={!members.length && can(b, "members.manage") ? <Button onClick={() => setOpen(true)}>Invite someone</Button> : undefined}
          />
        }
      />
      {can(b, "members.manage") && open ? <InviteDialog business={b} clients={clients} open={open} onOpenChange={setOpen} /> : null}
    </div>
  );
}

function LeaveTable({ business: b, leave }: { business: Business; leave: LeaveRequest[] }) {
  const approver = can(b, "leave.approve");
  const columns: DataColumn<LeaveRequest>[] = [
    { id: "who", header: "Person", cell: (l) => <Link href={`/business/${b.slug}/team/${l.memberId}?tab=leave`} className="font-medium underline-offset-4 hover:underline">{l.memberName}</Link> },
    { id: "kind", header: "Kind", cell: (l) => leaveKindLabel[l.kind] },
    { id: "dates", header: "Dates", cell: (l) => `${fmtDate(l.from, "dayMonth")}${l.to !== l.from ? ` to ${fmtDate(l.to, "dayMonth")}` : ""} · ${l.days} ${l.days === 1 ? "day" : "days"}` },
    { id: "note", header: "Note", cell: (l) => l.note ?? "—", hideOnMobile: true },
    { id: "status", header: "Status", cell: (l) => <StatusBadge size="sm" {...leaveBadge[l.status]} /> },
    ...(approver
      ? [{ id: "actions", header: <span className="sr-only">Decide</span>, align: "end" as const, cell: (l: LeaveRequest) => (l.status === "pending" && l.memberId !== b.viewer.memberId ? <LeaveDecisionButtons businessId={b.id} leave={l} /> : null) }]
      : []),
  ];
  return (
    <DataTable
      columns={columns}
      rows={leave}
      getRowId={(l) => l.id}
      caption="Leave requests"
      empty={<EmptyState icon={ClockIcon} title="No leave requests" description="Leave your team asks for shows here for approval." />}
    />
  );
}

function Shifts({ business: b, shifts }: { business: Business; shifts: BusinessShift[] }) {
  if (!shifts.length) return <EmptyState icon={CalendarClockIcon} title="No shifts coming up" description="Shifts for the next week show here, by day." />;
  const days = [...new Set(shifts.map((s) => s.start.slice(0, 10)))];
  const byDay = days.map((d) => ({ d, list: shifts.filter((s) => s.start.slice(0, 10) === d) }));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {byDay.map(({ d, list }) => (
        <SectionCard key={d} title={fmtDate(d, "weekday") + ", " + fmtDate(d, "dayMonth")} headingLevel={3}>
          <ul className="divide-y">
            {list.map((s) => (
              <li key={s.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <Link href={`/business/${b.slug}/team/${s.memberId}`} className="font-medium underline-offset-4 hover:underline">
                    {s.memberName}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    {s.role} · {b.locations.find((l) => l.id === s.locationId)?.name}
                  </span>
                </span>
                <DateText value={s.start} end={s.end} format="timeRange" timeZone={b.timeZone} className="text-sm" />
              </li>
            ))}
          </ul>
        </SectionCard>
      ))}
    </div>
  );
}

export function TeamScreen({
  business: b,
  tab,
  members,
  leave,
  shifts,
  clients,
  inviting,
}: {
  business: Business;
  tab: TeamTab;
  members: BusinessMember[];
  leave: LeaveRequest[] | null;
  /** null: the plan or role doesn't include shifts. */
  shifts: BusinessShift[] | null;
  clients: BusinessClient[];
  inviting: boolean;
}) {
  const base = `/business/${b.slug}/team`;
  const pending = leave?.filter((l) => l.status === "pending").length ?? 0;
  const tabs = [
    { id: "people", label: "People", href: base, count: members.filter((m) => m.status !== "ended").length },
    ...(leave ? [{ id: "leave", label: "Leave", href: `${base}?tab=leave`, count: pending || undefined }] : []),
    ...(shifts ? [{ id: "shifts", label: "Shifts", href: `${base}?tab=shifts` }] : []),
    { id: "recognition", label: "Recognition", href: `${base}/recognition` },
  ];
  const active = tabs.some((t) => t.id === tab) ? tab : "people";
  return (
    <div className="space-y-4">
      <NavTabs label="Team sections" active={active} tabs={tabs} />
      {active === "leave" && leave ? <LeaveTable business={b} leave={leave} /> : active === "shifts" && shifts ? <Shifts business={b} shifts={shifts} /> : <People business={b} members={members} clients={clients} inviting={inviting} />}
    </div>
  );
}
