"use client";

// M3 household onboarding: create the household → family → properties → staff → finish on the dashboard.
// Reuses WizardShell and StepperHeader. Progress lives in the URL (?id=&step=) and every step saves as it goes,
// so a reload or a lost connection resumes where the person left off.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { HomeIcon, PartyPopperIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { WizardShell } from "@/components/layout/WizardShell";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { SelectInput, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { jobRoleLabel } from "@/features/home-connect/labels";
import type { JobRole } from "@/lib/api/domains/home-connect/types";
import type { FamilyMember, Household, HouseholdStaff, Property } from "@/lib/api/domains/households/types";
import { addMemberAction, addPropertyAction, createHouseholdAction, inviteStaffAction } from "../actions";
import { ASSIGNABLE_ROLES, ONBOARDING_STEPS, type OnboardingStep, propertyKindLabel, roleDescription, roleLabel } from "../labels";
import { RoleBadge } from "./HouseholdBits";


const TIME_ZONES = ["America/Los_Angeles", "America/New_York", "Europe/London", "Europe/Budapest", "Africa/Accra", "Asia/Dubai", "Asia/Singapore", "Australia/Sydney", "UTC"];
const CURRENCIES = ["USD", "EUR", "GBP", "AED", "GHS", "SGD", "AUD"];

type Data = { household: Household; members: FamilyMember[]; properties: Property[]; staff: HouseholdStaff[] } | null;

function Added({ icon: Icon, items }: { icon: typeof UsersIcon; items: { id: string; title: string; description?: string; badge?: React.ReactNode }[] }) {
  if (!items.length) return null;
  return (
    <ItemGroup className="gap-2">
      {items.map((i) => (
        <Item key={i.id} variant="outline" size="sm">
          <ItemMedia variant="icon">
            <Icon aria-hidden />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{i.title}</ItemTitle>
            {i.description ? <ItemDescription>{i.description}</ItemDescription> : null}
          </ItemContent>
          {i.badge}
        </Item>
      ))}
    </ItemGroup>
  );
}

export function HouseholdOnboarding({ step, data }: { step: OnboardingStep; data: Data }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [key, setKey] = useState(newKey);
  const id = data?.household.id;
  const go = (s: OnboardingStep, hid = id) => router.push(`/homeconnect/new?id=${hid}&step=${s}`);
  const current = ONBOARDING_STEPS.findIndex((s) => s.id === step);

  // Step 1
  const [h, setH] = useState(() => ({ name: "", timeZone: "UTC", currency: "USD" }));
  // Step 2
  const [m, setM] = useState({ name: "", email: "", role: "adult" });
  // Step 3
  const [p, setP] = useState({ name: data?.properties.length ? "" : "Main house", kind: data?.properties.length ? "holiday" : "primary", city: "" });
  // Step 4
  const [s, setS] = useState({ name: "", jobRole: "housekeeper", email: "" });

  const after = () => setKey(newKey());
  const actions = (next: OnboardingStep, primary?: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
      <Button variant="ghost" onClick={() => go((ONBOARDING_STEPS[current - 1]?.id ?? "household") as OnboardingStep)}>
        Back
      </Button>
      <div className="flex flex-wrap gap-2">
        {primary}
        <Button onClick={() => go(next)}>Continue</Button>
      </div>
    </div>
  );

  if (step === "household" || !data) {
    const tz = TIME_ZONES.includes(h.timeZone) ? TIME_ZONES : [h.timeZone, ...TIME_ZONES];
    return (
      <WizardShell steps={ONBOARDING_STEPS} current={0} title="Create your household" description="HomeConnect works without a camp. You get 14 days of the Family plan free, with no card.">
        <TextInput id="h-name" label="Household name" placeholder="For example: The Asante household" value={h.name} onChange={(name) => setH({ ...h, name })} error={errors.name} maxLength={60} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput id="h-tz" label="Time zone" value={h.timeZone} onChange={(timeZone) => setH({ ...h, timeZone })} options={tz.map((z) => ({ value: z, label: z.replace(/_/g, " ") }))} error={errors.timeZone} description="Schedules and due dates use it." />
          <SelectInput id="h-cur" label="Currency" value={h.currency} onChange={(currency) => setH({ ...h, currency })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} error={errors.currency} description="For staff pay." />
        </div>
        <div className="flex justify-end border-t pt-4">
          <SubmitButton pending={pending} onClick={() => run(() => createHouseholdAction({ ...h, key }), { refresh: false, onDone: (r) => go("family", r.id) })}>
            Create household
          </SubmitButton>
        </div>
      </WizardShell>
    );
  }

  const hh = data.household;

  if (step === "family") {
    return (
      <WizardShell steps={ONBOARDING_STEPS} current={current} title="Add your family" description="Each person gets a role. You can change roles and what each role can do later, in Family.">
        <Added icon={UsersIcon} items={data.members.map((x) => ({ id: x.personId, title: x.isSelf ? `${x.name} (you)` : x.name, description: x.status === "invited" ? `Invited · ${x.email ?? ""}` : undefined, badge: <RoleBadge role={x.role} /> }))} />
        <div className="space-y-4 rounded-card border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id="m-name" label="Name" value={m.name} onChange={(name) => setM({ ...m, name })} error={errors.name} maxLength={80} />
            <TextInput id="m-email" type="email" label="Email" value={m.email} onChange={(email) => setM({ ...m, email })} error={errors.email} />
          </div>
          <SelectInput id="m-role" label="Role" value={m.role} onChange={(role) => setM({ ...m, role })} options={ASSIGNABLE_ROLES.map((r) => ({ value: r, label: roleLabel[r] }))} description={roleDescription[m.role as keyof typeof roleDescription]} error={errors.role} />
          <SubmitButton variant="outline" pending={pending} onClick={() => run(() => addMemberAction(hh.id, { ...m, key }), { success: `${m.name || "Family member"} invited`, onDone: () => (setM({ name: "", email: "", role: "adult" }), after()) })}>
            <UserPlusIcon aria-hidden />
            Invite
          </SubmitButton>
        </div>
        {actions("properties")}
      </WizardShell>
    );
  }

  if (step === "properties") {
    return (
      <WizardShell steps={ONBOARDING_STEPS} current={current} title="Add your properties" description="Start with your main home. Staff and tasks belong to a property.">
        <Added icon={HomeIcon} items={data.properties.map((x) => ({ id: x.id, title: x.name, description: `${propertyKindLabel[x.kind]} · ${x.city}` }))} />
        <div className="space-y-4 rounded-card border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id="p-name" label="Name" value={p.name} onChange={(name) => setP({ ...p, name })} error={errors.name} maxLength={60} />
            <SelectInput id="p-kind" label="Type" value={p.kind} onChange={(kind) => setP({ ...p, kind })} options={Object.entries(propertyKindLabel).map(([value, label]) => ({ value, label }))} />
          </div>
          <TextInput id="p-city" label="Town or city" value={p.city} onChange={(city) => setP({ ...p, city })} error={errors.city} maxLength={80} />
          <SubmitButton variant="outline" pending={pending} onClick={() => run(() => addPropertyAction(hh.id, { ...p, key }), { success: "Property added", onDone: () => (setP({ name: "", kind: "holiday", city: "" }), after()) })}>
            <HomeIcon aria-hidden />
            Add property
          </SubmitButton>
        </div>
        {actions("staff")}
      </WizardShell>
    );
  }

  if (step === "staff") {
    const primary = data.properties.find((x) => x.primary) ?? data.properties[0];
    return (
      <WizardShell steps={ONBOARDING_STEPS} current={current} title="Invite your staff" description="Housekeepers, cooks, drivers and anyone else who works for you. They get their own app for tasks and check-in.">
        <Added icon={UserPlusIcon} items={data.staff.map((x) => ({ id: x.id, title: x.name, description: `${jobRoleLabel[x.jobRole]} · invited` }))} />
        <div className="space-y-4 rounded-card border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id="s-name" label="Name" value={s.name} onChange={(name) => setS({ ...s, name })} error={errors.name} maxLength={80} />
            <SelectInput id="s-role" label="Job role" value={s.jobRole} onChange={(jobRole) => setS({ ...s, jobRole })} options={Object.entries(jobRoleLabel).map(([value, label]) => ({ value, label }))} />
          </div>
          <TextInput id="s-email" type="email" label="Email or leave blank" value={s.email} onChange={(email) => setS({ ...s, email })} error={errors.email ?? errors.phone} description={primary ? `They start at ${primary.name}.` : "Add a property first to place them."} />
          <SubmitButton
            variant="outline"
            pending={pending}
            onClick={() =>
              run(() => inviteStaffAction(hh.id, { name: s.name, jobRole: s.jobRole as JobRole, employmentType: "full_time", email: s.email || undefined, propertyIds: primary ? [primary.id] : [], key }), {
                success: `${s.name || "Staff member"} invited`,
                onDone: () => (setS({ name: "", jobRole: "housekeeper", email: "" }), after()),
              })
            }
          >
            <UserPlusIcon aria-hidden />
            Invite
          </SubmitButton>
        </div>
        {actions("finish")}
      </WizardShell>
    );
  }

  return (
    <WizardShell steps={ONBOARDING_STEPS} current={4} title={`${hh.name} is ready`} description="Your Family trial has started. Choose a plan in Billing before it ends to keep every feature.">
      <ItemGroup className="gap-2">
        {[
          { id: "f", title: `${data.members.length} family ${data.members.length === 1 ? "member" : "members"}`, icon: UsersIcon },
          { id: "p", title: `${data.properties.length} ${data.properties.length === 1 ? "property" : "properties"}`, icon: HomeIcon },
          { id: "s", title: `${data.staff.length} staff invited`, icon: UserPlusIcon },
        ].map((i) => (
          <Item key={i.id} variant="outline" size="sm">
            <ItemMedia variant="icon">
              <i.icon aria-hidden />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{i.title}</ItemTitle>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <Button variant="ghost" onClick={() => go("staff")}>
          Back
        </Button>
        <ButtonLink href={`/homeconnect/${hh.slug}`}>
          <PartyPopperIcon aria-hidden />
          Go to dashboard
        </ButtonLink>
      </div>
    </WizardShell>
  );
}
