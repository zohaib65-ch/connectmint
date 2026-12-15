"use client";

// M3 multiple properties: add and switch properties, assign staff and tasks per property. A second property needs
// hc.multi_property (PlanGate otherwise); the plan's property limit is shown before the server's 409 would be.

import Link from "next/link";
import { useState } from "react";
import { BuildingIcon, ClipboardListIcon, HomeIcon, PlusIcon, UserPlusIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { SelectInput, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { jobRoleLabel } from "@/features/home-connect/labels";
import type { Household, HouseholdStaff, HouseholdTask, Property } from "@/lib/api/domains/households/types";
import { addPropertyAction, updateStaffAction } from "../actions";
import { can, hasFeature, propertyKindLabel, staffStatusBadge } from "../labels";

type Ctx = Pick<Household, "id" | "slug" | "name" | "viewer" | "features" | "subscription">;
const KINDS = Object.keys(propertyKindLabel) as Property["kind"][];

export function AddPropertyDialog({ household, open, onOpenChange, onAdded }: { household: Pick<Household, "id">; open: boolean; onOpenChange: (o: boolean) => void; onAdded?: (p: Property) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ name: "", kind: "primary" as string, city: "" });
  const submit = async () => {
    const r = await run(() => addPropertyAction(household.id, { ...f, key }), { success: "Property added" });
    if (r) {
      onAdded?.(r);
      onOpenChange(false);
    }
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a property"
      description="Each property gets its own staff and tasks. You can switch between them at any time."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Add property
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="p-name" label="Name" placeholder="For example: Lake house" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={60} />
        <SelectInput id="p-kind" label="Type" value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={KINDS.map((k) => ({ value: k, label: propertyKindLabel[k] }))} error={errors.kind} />
        <TextInput id="p-city" label="Town or city" value={f.city} onChange={(city) => setF({ ...f, city })} error={errors.city} maxLength={60} />
      </div>
    </ResponsiveDialog>
  );
}

function AssignStaffDialog({ household, property, staff, onClose }: { household: Ctx; property: Property; staff: HouseholdStaff[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const candidates = staff.filter((s) => s.status !== "ended" && !s.propertyIds.includes(property.id));
  const [staffId, setStaffId] = useState(candidates[0]?.id ?? "");
  const submit = async () => {
    const s = candidates.find((x) => x.id === staffId);
    if (!s) return;
    const r = await run(() => updateStaffAction(household.id, s.id, { propertyIds: [...s.propertyIds, property.id] }, s.version), { success: `${s.name} now works at ${property.name}` });
    if (r !== null) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Assign staff to ${property.name}`}
      description="They keep their other properties. Their tasks can then be placed here."
      footer={
        <SubmitButton pending={pending} disabled={!staffId} onClick={submit}>
          Assign
        </SubmitButton>
      }
    >
      {candidates.length ? (
        <SelectInput id="assign-staff" label="Staff member" value={staffId} onChange={setStaffId} options={candidates.map((s) => ({ value: s.id, label: `${s.name} (${s.jobTitle ?? jobRoleLabel[s.jobRole]})` }))} error={errors.propertyIds} />
      ) : (
        <p className="text-sm text-muted-foreground">Everyone already works at {property.name}.</p>
      )}
    </ResponsiveDialog>
  );
}

export function PropertiesScreen({ household, properties, staff, tasks, selected }: { household: Ctx; properties: Property[]; staff: HouseholdStaff[]; tasks: HouseholdTask[]; selected?: string }) {
  const base = `/homeconnect/${household.slug}`;
  const lite = household.subscription.plan === "lite";
  const manage = can(household, "properties.manage") && !lite;
  const multi = hasFeature(household, "hc.multi_property");
  const limit = household.subscription.limits.properties;
  const atLimit = limit !== null && properties.length >= limit;
  const [adding, setAdding] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const current = properties.find((p) => p.id === selected) ?? properties.find((p) => p.primary) ?? properties[0];
  const here = current ? staff.filter((s) => s.status !== "ended" && s.propertyIds.includes(current.id)) : [];
  const hereTasks = current ? tasks.filter((t) => t.propertyId === current.id) : [];
  const canAdd = manage && (properties.length === 0 || multi);

  return (
    <div className="space-y-4">
      <Toolbar>
        {canAdd ? (
          <SubmitButton className="ml-auto" pending={false} disabledReason={atLimit ? `Your plan includes ${limit} ${limit === 1 ? "property" : "properties"}.` : undefined} onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden />
            Add property
          </SubmitButton>
        ) : null}
      </Toolbar>
      {manage && properties.length > 0 && !multi ? (
        <Item variant="outline">
          <ItemContent>
            <ItemTitle>More than one home?</ItemTitle>
            <ItemDescription>The Family plan adds more properties, with their own staff and tasks.</ItemDescription>
          </ItemContent>
          <ItemActions>
            <ButtonLink size="sm" variant="outline" href={can(household, "billing.manage") ? (lite ? `${base}/upgrade` : `${base}/billing`) : base}>
              {can(household, "billing.manage") ? "See plans" : "Ask the owner"}
            </ButtonLink>
          </ItemActions>
        </Item>
      ) : null}
      {atLimit && manage && multi ? <p className="text-sm text-muted-foreground">You’ve reached your plan’s {limit} properties. <Link className="text-primary underline underline-offset-4" href={`${base}/billing`}>Change plan</Link> to add more.</p> : null}

      {properties.length === 0 || !current ? (
        <EmptyState icon={HomeIcon} title="No properties yet" description="Add your home so staff and tasks have a place." action={manage ? <Button onClick={() => setAdding(true)}>Add property</Button> : undefined} />
      ) : (
        <>
          {properties.length > 1 ? (
            <NavTabs label="Properties" scroll tabs={properties.map((p) => ({ id: p.id, label: p.name, href: `${base}/properties?property=${p.id}` }))} active={current.id} />
          ) : null}
          <SectionCard title={current.name} action={current.primary ? <Badge variant="secondary">Main home</Badge> : <Badge variant="outline">{propertyKindLabel[current.kind]}</Badge>}>
            <p className="text-sm text-muted-foreground">
              {propertyKindLabel[current.kind]} in {current.city} · {here.length} staff · {hereTasks.length} tasks
            </p>
          </SectionCard>
          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title="Staff here"
              headingLevel={3}
              action={
                can(household, "staff.manage") && !lite && multi && properties.length > 1 ? (
                  <Button size="sm" variant="outline" onClick={() => setAssigning(true)}>
                    <UserPlusIcon aria-hidden />
                    Assign staff
                  </Button>
                ) : null
              }
            >
              {here.length ? (
                <ItemGroup>
                  {here.map((s) => (
                    <Item key={s.id} size="sm" className="px-0">
                      <ItemContent>
                        <ItemTitle>
                          <Link href={`${base}/staff/${s.id}`} className="text-primary underline-offset-4 hover:underline">
                            {s.name}
                          </Link>
                        </ItemTitle>
                        <ItemDescription>{s.jobTitle ?? jobRoleLabel[s.jobRole]}</ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <StatusBadge size="sm" {...staffStatusBadge[s.status]} />
                      </ItemActions>
                    </Item>
                  ))}
                </ItemGroup>
              ) : (
                <EmptyState icon={BuildingIcon} title="No staff at this property" description="Assign staff so their tasks and schedule land here." />
              )}
            </SectionCard>
            <SectionCard title="Tasks here" headingLevel={3} action={<ButtonLink size="sm" variant="outline" href={`${base}/tasks?property=${current.id}`}>All tasks</ButtonLink>}>
              {hereTasks.length ? (
                <ItemGroup>
                  {hereTasks.slice(0, 6).map((t) => (
                    <Item key={t.id} size="sm" className="px-0">
                      <ItemContent>
                        <ItemTitle>{t.title}</ItemTitle>
                        <ItemDescription>
                          {t.assignee.name} · {t.repeat}
                        </ItemDescription>
                      </ItemContent>
                    </Item>
                  ))}
                </ItemGroup>
              ) : (
                <EmptyState icon={ClipboardListIcon} title="No tasks at this property" description="Place tasks here from the Tasks page." />
              )}
            </SectionCard>
          </div>
        </>
      )}
      {adding ? <AddPropertyDialog household={household} open={adding} onOpenChange={setAdding} /> : null}
      {assigning && current ? <AssignStaffDialog household={household} property={current} staff={staff} onClose={() => setAssigning(false)} /> : null}
    </div>
  );
}
