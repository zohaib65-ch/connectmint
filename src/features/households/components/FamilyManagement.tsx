"use client";

// M3 family roles: members with role badges, edit role, add a family member, and the per-role permission matrix.
// The screen shows only what the viewer's role allows; the server enforces the same rules (owner-only permissions).

import { useState } from "react";
import { PencilIcon, ShieldCheckIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { SelectInput, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import type { FamilyMember, FamilyRole, Household, HouseholdPermission, RolePermissions } from "@/lib/api/domains/households/types";
import { addMemberAction, setMemberRoleAction, setRolePermissionsAction } from "../actions";
import { ASSIGNABLE_ROLES, OWNER_ONLY, PERMISSIONS, can, permissionLabel, roleDescription, roleLabel } from "../labels";
import { RoleBadge } from "./HouseholdBits";

type Ctx = Pick<Household, "id" | "slug" | "name" | "viewer" | "features" | "subscription">;
const roleOptions = ASSIGNABLE_ROLES.map((r) => ({ value: r, label: roleLabel[r] }));

function AddMemberDialog({ household, open, onOpenChange }: { household: Ctx; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ name: "", email: "", relation: "", role: "adult" });
  const submit = async () => {
    const r = await run(() => addMemberAction(household.id, { ...f, relation: f.relation || undefined, key }), { success: "Invitation sent" });
    if (r) onOpenChange(false);
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a family member"
      description={`They get an email invitation to join ${household.name}. Their role decides what they can see and do.`}
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Send invitation
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="m-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
        <TextInput id="m-email" type="email" label="Email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} />
        <TextInput id="m-rel" label="Relation (optional)" placeholder="For example: daughter, grandparent" value={f.relation} onChange={(relation) => setF({ ...f, relation })} error={errors.relation} maxLength={40} />
        <SelectInput id="m-role" label="Role" value={f.role} onChange={(role) => setF({ ...f, role })} options={roleOptions} error={errors.role} description={roleDescription[f.role as FamilyRole]} />
      </div>
    </ResponsiveDialog>
  );
}

function EditRoleDialog({ household, member, onClose }: { household: Ctx; member: FamilyMember; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [role, setRole] = useState<string>(member.role);
  const submit = async () => {
    const r = await run(() => setMemberRoleAction(household.id, member.personId, role, member.version), { success: `${member.name} is now ${roleLabel[role as FamilyRole].toLowerCase()}` });
    if (r !== null) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit ${member.name}’s role`}
      description="The change applies straight away, on every device they use."
      footer={
        <SubmitButton pending={pending} disabled={role === member.role} onClick={submit}>
          Save role
        </SubmitButton>
      }
    >
      <SelectInput id="edit-role" label="Role" value={role} onChange={setRole} options={roleOptions} error={errors.role} description={roleDescription[role as FamilyRole]} />
    </ResponsiveDialog>
  );
}

export function FamilyMembers({ household, members }: { household: Ctx; members: FamilyMember[] }) {
  const manage = can(household, "members.manage") && household.subscription.plan !== "lite";
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<FamilyMember | null>(null);
  const columns: DataColumn<FamilyMember>[] = [
    {
      id: "name",
      header: "Name",
      sortable: true,
      sortValue: (m) => m.name,
      cell: (m) => (
        <span className="font-medium">
          {m.name}
          {m.isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
        </span>
      ),
    },
    { id: "role", header: "Role", sortable: true, sortValue: (m) => ASSIGNABLE_ROLES.indexOf(m.role as never), cell: (m) => <RoleBadge role={m.role} /> },
    { id: "relation", header: "Relation", cell: (m) => m.relation ?? "—", hideOnMobile: true },
    { id: "status", header: "Status", cell: (m) => (m.status === "invited" ? <StatusBadge size="sm" status="pending" label="Invited" /> : <StatusBadge size="sm" status="approved" label="Active" />) },
    ...(manage
      ? [
          {
            id: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "end" as const,
            cell: (m: FamilyMember) =>
              m.role === "owner" || m.isSelf ? null : (
                <Button size="sm" variant="outline" onClick={() => setEditing(m)}>
                  <PencilIcon aria-hidden />
                  Edit role
                </Button>
              ),
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      {manage ? (
        <Toolbar>
          <Button className="ml-auto" onClick={() => setAdding(true)}>
            <UserPlusIcon aria-hidden />
            Add family member
          </Button>
        </Toolbar>
      ) : null}
      <DataTable
        columns={columns}
        rows={members}
        getRowId={(m) => m.personId}
        sortMode="client"
        sort="role"
        caption="Family members"
        empty={<EmptyState icon={UsersIcon} title="Only you so far" description="Add family members and give each one a role." action={manage ? <Button onClick={() => setAdding(true)}>Add family member</Button> : undefined} />}
      />
      {manage && adding ? <AddMemberDialog household={household} open={adding} onOpenChange={setAdding} /> : null}
      {manage && editing ? <EditRoleDialog household={household} member={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

/** Owners edit each role's permissions; everyone else sees what their own role includes. */
export function RoleMatrix({ household, roles }: { household: Ctx; roles: RolePermissions[] }) {
  const { run, pending } = useAdminWrite();
  const owner = can(household, "members.manage");
  const [draft, setDraft] = useState<Record<string, HouseholdPermission[]>>(() => Object.fromEntries(roles.map((r) => [r.role, r.permissions])));
  const [saving, setSaving] = useState<string | null>(null);
  const visible = owner ? roles : roles.filter((r) => r.role === household.viewer.role);
  const toggle = (role: string, p: HouseholdPermission, on: boolean) => setDraft((d) => ({ ...d, [role]: on ? [...(d[role] ?? []), p] : (d[role] ?? []).filter((x) => x !== p) }));
  const save = async (role: FamilyRole) => {
    setSaving(role);
    await run(() => setRolePermissionsAction(household.id, role, draft[role] ?? []), { success: `${roleLabel[role]} permissions saved` });
    setSaving(null);
  };
  return (
    <SectionCard title={owner ? "What each role can do" : "What your role can do"}>
      <div className="grid gap-4 lg:grid-cols-2">
        {visible.map((r) => {
          const editable = owner && r.editable;
          const dirty = [...(draft[r.role] ?? [])].sort().join() !== [...r.permissions].sort().join();
          return (
            <fieldset key={r.role} className="space-y-3 rounded-card border p-4">
              <legend className="flex items-center gap-2 px-1">
                <RoleBadge role={r.role} />
                <span className="text-sm text-muted-foreground">
                  {r.memberCount} {r.memberCount === 1 ? "person" : "people"}
                </span>
              </legend>
              <p className="text-sm text-muted-foreground">{roleDescription[r.role]}</p>
              {PERMISSIONS.map((p) => {
                const id = `perm-${r.role}-${p}`;
                const on = (draft[r.role] ?? []).includes(p);
                const locked = !editable || OWNER_ONLY.includes(p);
                if (!editable && !on) return null;
                return (
                  <Field key={p} orientation="horizontal">
                    <Checkbox id={id} checked={on} disabled={locked} onCheckedChange={(c) => toggle(r.role, p, !!c)} />
                    <div>
                      <FieldLabel htmlFor={id} className="font-normal">
                        {permissionLabel[p].title}
                        {editable && OWNER_ONLY.includes(p) ? (
                          <Badge variant="outline" className="ml-2">
                            Owner only
                          </Badge>
                        ) : null}
                      </FieldLabel>
                      <FieldDescription>{permissionLabel[p].description}</FieldDescription>
                    </div>
                  </Field>
                );
              })}
              {!editable && (draft[r.role] ?? []).length === 0 ? <p className="text-sm text-muted-foreground">View only. This role can see the household but not change it.</p> : null}
              {editable ? (
                <SubmitButton size="sm" pending={pending && saving === r.role} disabled={!dirty || pending} onClick={() => save(r.role)}>
                  <ShieldCheckIcon aria-hidden />
                  Save {roleLabel[r.role].toLowerCase()} permissions
                </SubmitButton>
              ) : null}
            </fieldset>
          );
        })}
      </div>
    </SectionCard>
  );
}
