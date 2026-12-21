"use client";

// M4 create-business wizard: business and first location → invite the team → pick modules → finish on the dashboard.
// Reuses WizardShell. Progress lives in the URL (?id=&step=) and every step saves as it goes, so a reload or a lost
// connection resumes where the person left off. Only the basics start switched on, so a microbusiness isn't overwhelmed.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BriefcaseBusinessIcon, MapPinIcon, PartyPopperIcon, ToggleRightIcon, UserPlusIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { WizardShell } from "@/components/layout/WizardShell";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import { SelectInput, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import type { Business, BusinessMember, BusinessModule } from "@/lib/api/domains/businesses/types";
import { createBusinessAction, inviteMemberAction, setModulesAction } from "../actions";
import { CURRENCIES, INDUSTRIES, MODULES, ONBOARDING_STEPS, TIME_ZONES, type BusinessOnboardingStep, featurePlan, moduleInfo, planLabel, roleDescription, roleLabel } from "../labels";
import { RoleBadge } from "./BusinessBits";

type Data = { business: Business; members: BusinessMember[] } | null;
const inviteRoles = (["admin", "manager", "employee", "contractor", "finance"] as const).map((r) => ({ value: r, label: roleLabel[r] }));

export function BusinessOnboarding({ step, data }: { step: BusinessOnboardingStep; data: Data }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [key, setKey] = useState(newKey);
  const id = data?.business.id;
  const go = (s: BusinessOnboardingStep, bid = id) => router.push(`/business/new?id=${bid}&step=${s}`);
  const current = ONBOARDING_STEPS.findIndex((s) => s.id === step);

  const [b, setB] = useState({ name: "", industry: "", timeZone: "Asia/Dubai", currency: "AED", locName: "Main location", address: "", city: "" });
  const [m, setM] = useState({ name: "", email: "", jobTitle: "", role: "employee" });
  const [mods, setMods] = useState<BusinessModule[]>(() => data?.business.modules ?? []);

  const back = (
    <Button variant="ghost" onClick={() => go((ONBOARDING_STEPS[current - 1]?.id ?? "business") as BusinessOnboardingStep)}>
      Back
    </Button>
  );

  if (step === "business" || !data) {
    return (
      <WizardShell steps={ONBOARDING_STEPS} current={0} title="Create your business" description="BusinessConnect works without a camp. You get 14 days of Business Team free, with no card.">
        <TextInput id="b-name" label="Business name" placeholder="For example: Harbor & Pine Cleaning" value={b.name} onChange={(name) => setB({ ...b, name })} error={errors.name} maxLength={60} />
        <SelectInput id="b-industry" label="What does your business do?" value={b.industry} onChange={(industry) => setB({ ...b, industry })} options={INDUSTRIES.map((i) => ({ value: i, label: i }))} error={errors.industry} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput id="b-tz" label="Time zone" value={b.timeZone} onChange={(timeZone) => setB({ ...b, timeZone })} options={TIME_ZONES.map((z) => ({ value: z, label: z.replace(/_/g, " ") }))} description="Shifts and bookings use it." />
          <SelectInput id="b-cur" label="Currency" value={b.currency} onChange={(currency) => setB({ ...b, currency })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} description="For invoices and prices." />
        </div>
        <fieldset className="space-y-4 rounded-card border p-4">
          <legend className="flex items-center gap-2 px-1 text-sm font-medium">
            <MapPinIcon aria-hidden className="size-4 text-primary" />
            Your first location
          </legend>
          <TextInput id="b-loc" label="Location name" value={b.locName} onChange={(locName) => setB({ ...b, locName })} error={errors["location.name"] ?? errors.location} maxLength={60} description="You can add more locations later." />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id="b-addr" label="Street address (optional)" value={b.address} onChange={(address) => setB({ ...b, address })} maxLength={120} />
            <TextInput id="b-city" label="Town or city" value={b.city} onChange={(city) => setB({ ...b, city })} error={errors["location.city"]} maxLength={80} />
          </div>
        </fieldset>
        <div className="flex justify-end border-t pt-4">
          <SubmitButton
            pending={pending}
            onClick={() =>
              run(() => createBusinessAction({ name: b.name, industry: b.industry, timeZone: b.timeZone, currency: b.currency, location: { name: b.locName, address: b.address, city: b.city }, key }), {
                refresh: false,
                onDone: (r) => go("team", r.id),
              })
            }
          >
            Create business
          </SubmitButton>
        </div>
      </WizardShell>
    );
  }

  const biz = data.business;

  if (step === "team") {
    return (
      <WizardShell steps={ONBOARDING_STEPS} current={current} title="Invite your team" description="Each person gets a role that decides what they see. You can add people any time from Team.">
        <ItemGroup className="gap-2">
          {data.members.map((x) => (
            <Item key={x.id} variant="outline" size="sm">
              <ItemMedia variant="icon">
                <UserPlusIcon aria-hidden />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{x.isSelf ? `${x.name} (you)` : x.name}</ItemTitle>
                <ItemDescription>{x.status === "invited" ? `Invited · ${x.email}` : x.jobTitle}</ItemDescription>
              </ItemContent>
              <RoleBadge role={x.role} />
            </Item>
          ))}
        </ItemGroup>
        <div className="space-y-4 rounded-card border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id="m-name" label="Name" value={m.name} onChange={(name) => setM({ ...m, name })} error={errors.name} maxLength={80} />
            <TextInput id="m-email" type="email" label="Email" value={m.email} onChange={(email) => setM({ ...m, email })} error={errors.email} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id="m-title" label="Job title" value={m.jobTitle} onChange={(jobTitle) => setM({ ...m, jobTitle })} error={errors.jobTitle} maxLength={80} />
            <SelectInput id="m-role" label="Role" value={m.role} onChange={(role) => setM({ ...m, role })} options={inviteRoles} error={errors.role} description={roleDescription[m.role as keyof typeof roleDescription]} />
          </div>
          <SubmitButton
            variant="outline"
            pending={pending}
            onClick={() =>
              run(
                () =>
                  inviteMemberAction(biz.id, { ...m, employment: m.role === "contractor" ? "contract" : "full_time", locationIds: biz.locations.map((l) => l.id), key }),
                { success: `${m.name || "Team member"} invited`, onDone: () => (setM({ name: "", email: "", jobTitle: "", role: "employee" }), setKey(newKey())) },
              )
            }
          >
            <UserPlusIcon aria-hidden />
            Send invitation
          </SubmitButton>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          {back}
          <Button onClick={() => go("modules")}>Continue</Button>
        </div>
      </WizardShell>
    );
  }

  if (step === "modules") {
    const dirty = [...mods].sort().join() !== [...biz.modules].sort().join();
    return (
      <WizardShell steps={ONBOARDING_STEPS} current={current} title="Choose what you need" description="Start small. Switch modules on or off any time in Settings; nothing saved is lost when you switch one off.">
        <ul className="space-y-3">
          {MODULES.map((mod) => {
            const inPlan = biz.features.includes(mod);
            const on = mods.includes(mod);
            return (
              <li key={mod}>
                <Field orientation="horizontal" className="rounded-card border p-3">
                  <Switch id={`mod-${mod}`} checked={on && inPlan} disabled={!inPlan} onCheckedChange={(c) => setMods((x) => (c ? [...x, mod] : x.filter((y) => y !== mod)))} />
                  <div className="min-w-0 flex-1">
                    <FieldLabel htmlFor={`mod-${mod}`}>
                      {moduleInfo[mod].title}
                      {!inPlan ? <Badge variant="outline">{planLabel[featurePlan[mod]]}</Badge> : null}
                    </FieldLabel>
                    <FieldDescription>{moduleInfo[mod].description}</FieldDescription>
                  </div>
                </Field>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          {back}
          <SubmitButton pending={pending} onClick={() => (dirty ? run(() => setModulesAction(biz.id, mods, biz.version), { success: "Modules saved", onDone: () => go("finish") }) : go("finish"))}>
            <ToggleRightIcon aria-hidden />
            Save and continue
          </SubmitButton>
        </div>
      </WizardShell>
    );
  }

  return (
    <WizardShell steps={ONBOARDING_STEPS} current={3} title={`${biz.name} is ready`} description="Your Business Team trial has started. Choose a plan in Settings before it ends to keep every module.">
      <ItemGroup className="gap-2">
        {[
          { id: "l", title: `${biz.counts.locations} ${biz.counts.locations === 1 ? "location" : "locations"}`, description: biz.locations.map((l) => l.name).join(", "), icon: MapPinIcon },
          { id: "t", title: `${data.members.length} ${data.members.length === 1 ? "person" : "people"}`, description: data.members.filter((x) => x.status === "invited").length ? `${data.members.filter((x) => x.status === "invited").length} invited` : "Just you so far", icon: UserPlusIcon },
          { id: "m", title: `${biz.modules.length} modules on`, description: biz.modules.map((x) => moduleInfo[x].title).join(", "), icon: ToggleRightIcon },
        ].map((i) => (
          <Item key={i.id} variant="outline" size="sm">
            <ItemMedia variant="icon">
              <i.icon aria-hidden />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{i.title}</ItemTitle>
              <ItemDescription>{i.description}</ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <Button variant="ghost" onClick={() => go("modules")}>
          Back
        </Button>
        <ButtonLink href={`/business/${biz.slug}`}>
          <PartyPopperIcon aria-hidden />
          Go to dashboard
        </ButtonLink>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <BriefcaseBusinessIcon aria-hidden className="size-4" />
        Switch between this business and your other workspaces from the top of every page.
      </p>
    </WizardShell>
  );
}
