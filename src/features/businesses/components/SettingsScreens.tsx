"use client";

// Settings: general details and modules, locations, the role permission grid and billing. What a role can't change is
// shown read-only with the reason, never hidden behind a broken button.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon, LockIcon, MapPinPlusIcon, PencilIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SelectInput, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import type { BillingInterval } from "@/lib/api/domains/billing/types";
import type { Business, BusinessBilling, BusinessLocation, BusinessModule, BusinessPermission, BusinessPlanKey, PlanChangePreview, RoleGrant } from "@/lib/api/domains/businesses/types";
import {
  addLocationAction,
  businessCheckoutAction,
  downgradeAction,
  previewPlanAction,
  setModulesAction,
  setRolePermissionsAction,
  updateBusinessAction,
  updateLocationAction,
} from "../actions";
import { can, CUSTOMER_ONLY, featureLabel, featurePlan, hasFeature, INDUSTRIES, MODULES, MODULES_WITH_SCREENS, moduleInfo, OWNER_ONLY, permissionGroups, permissionLabel, PLAN_ORDER, planLabel, roleDescription, roleLabel, TIME_ZONES } from "../labels";
import { PlanStatusBadge } from "./BusinessBits";

// ---- General + modules -------------------------------------------------------------------------------------------

export function GeneralSettings({ business: b }: { business: Business }) {
  const manage = can(b, "workspace.manage");
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState({ name: b.name, industry: b.industry });
  const [mods, setMods] = useState<BusinessModule[]>(b.modules);
  const [saving, setSaving] = useState<"details" | "modules" | null>(null);
  const dirtyMods = mods.length !== b.modules.length || mods.some((m) => !b.modules.includes(m));
  return (
    <div className="space-y-6">
      <SectionCard title="Business details">
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <TextInput id="g-name" label="Business name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={60} disabled={!manage} />
          <SelectInput id="g-ind" label="Industry" value={f.industry} onChange={(industry) => setF({ ...f, industry })} options={INDUSTRIES.map((i) => ({ value: i, label: i }))} error={errors.industry} />
        </div>
        <dl className="mt-4 grid max-w-2xl gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Currency</dt><dd>{b.currency}</dd></div>
          <div><dt className="text-muted-foreground">Time zone</dt><dd>{b.timeZone}</dd></div>
        </dl>
        {manage ? (
          <SubmitButton
            className="mt-4"
            pending={pending && saving === "details"}
            disabled={pending || (f.name === b.name && f.industry === b.industry)}
            onClick={async () => {
              setSaving("details");
              await run(() => updateBusinessAction(b.id, f, b.version), { success: "Details saved" });
              setSaving(null);
            }}
          >
            Save details
          </SubmitButton>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">Only the owner or an admin can change these.</p>
        )}
      </SectionCard>

      <SectionCard title="Modules">
        <p className="mb-4 max-w-2xl text-sm text-muted-foreground">Switch off what you don’t use and it leaves the menu for everyone. Switching a module off hides it; nothing is deleted.</p>
        <ul className="divide-y rounded-card border">
          {MODULES.map((m) => {
            const included = hasFeature(b, m);
            const id = `mod-${m}`;
            return (
              <li key={m} className="flex items-start gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <label htmlFor={id} className="flex flex-wrap items-center gap-2 font-medium">
                    {moduleInfo[m].title}
                    {!included ? (
                      <Badge variant="outline">
                        <LockIcon aria-hidden />
                        {planLabel[featurePlan[m]]}
                      </Badge>
                    ) : null}
                    {included && !MODULES_WITH_SCREENS.includes(m) ? <Badge variant="secondary">Coming soon</Badge> : null}
                  </label>
                  <p className="text-sm text-muted-foreground">{moduleInfo[m].description}</p>
                </div>
                <Switch
                  id={id}
                  checked={included && mods.includes(m)}
                  disabled={!manage || !included}
                  onCheckedChange={(on) => setMods(on ? [...mods, m] : mods.filter((x) => x !== m))}
                />
              </li>
            );
          })}
        </ul>
        {manage ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <SubmitButton
              pending={pending && saving === "modules"}
              disabled={pending || !dirtyMods}
              onClick={async () => {
                setSaving("modules");
                await run(() => setModulesAction(b.id, mods, b.version), { success: "Modules saved" });
                setSaving(null);
              }}
            >
              Save modules
            </SubmitButton>
            {dirtyMods ? <Button variant="ghost" onClick={() => setMods(b.modules)}>Undo changes</Button> : null}
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
}

// ---- Locations ---------------------------------------------------------------------------------------------------

export function LocationsSettings({ business: b }: { business: Business }) {
  const manage = can(b, "locations.manage");
  const { run, pending, errors } = useAdminWrite();
  const [editing, setEditing] = useState<BusinessLocation | "new" | null>(null);
  const [key, setKey] = useState(newKey);
  const blank = { name: "", address: "", city: "", timeZone: b.timeZone, qrRequired: false };
  const [f, setF] = useState(blank);
  const limit = b.subscription.limits.locations;
  const atLimit = limit !== null && b.locations.length >= limit;
  const open = (l: BusinessLocation | "new") => {
    setEditing(l);
    setF(l === "new" ? blank : { name: l.name, address: l.address, city: l.city, timeZone: l.timeZone, qrRequired: l.qrRequired });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">
          {b.locations.length} of {limit ?? "unlimited"} location{limit === 1 ? "" : "s"} on {planLabel[b.subscription.plan]}.
        </p>
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => open("new")} disabled={atLimit}>
            <MapPinPlusIcon aria-hidden />
            Add location
          </Button>
        ) : null}
      </div>
      {manage && atLimit ? (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>Your plan’s location limit is reached</AlertTitle>
          <AlertDescription>Move to a bigger plan in Billing to add another location.</AlertDescription>
        </Alert>
      ) : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {b.locations.map((l) => (
          <li key={l.id}>
            <Card>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {l.name}
                  {l.paused ? <Badge variant="outline">Paused</Badge> : null}
                  {l.qrRequired ? <Badge variant="outline">QR clock-in</Badge> : null}
                </CardTitle>
                <CardDescription>
                  {l.address}, {l.city} · {l.timeZone}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div><dt className="text-muted-foreground">People</dt><dd className="tabular font-medium">{l.memberCount}</dd></div>
                  <div><dt className="text-muted-foreground">Open tasks</dt><dd className="tabular font-medium">{l.openTasks}</dd></div>
                  <div><dt className="text-muted-foreground">Bookings</dt><dd className="tabular font-medium">{l.upcomingBookings}</dd></div>
                </dl>
                {l.paused ? <p className="mt-3 text-sm text-muted-foreground">Over your plan’s limit. Its records stay readable and exportable; new work can’t be added until you upgrade.</p> : null}
              </CardContent>
              {manage ? (
                <CardFooter>
                  <Button variant="outline" size="sm" onClick={() => open(l)}>
                    <PencilIcon aria-hidden />
                    Edit
                  </Button>
                </CardFooter>
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
      {editing ? (
        <ResponsiveDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={editing === "new" ? "Add a location" : `Edit ${editing.name}`}
          description="Staff, tasks, clients and bookings are assigned to a location."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r =
                  editing === "new"
                    ? await run(() => addLocationAction(b.id, { ...f, key }), { success: `${f.name || "Location"} added` })
                    : await run(() => updateLocationAction(b.id, editing.id, f, editing.version), { success: "Location saved" });
                if (r) {
                  setEditing(null);
                  setKey(newKey());
                }
              }}
            >
              {editing === "new" ? "Add location" : "Save"}
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <TextInput id="l-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={60} />
            <TextInput id="l-addr" label="Street address" value={f.address} onChange={(address) => setF({ ...f, address })} error={errors.address} maxLength={120} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput id="l-city" label="City" value={f.city} onChange={(city) => setF({ ...f, city })} error={errors.city} maxLength={60} />
              <SelectInput id="l-tz" label="Time zone" value={f.timeZone} onChange={(timeZone) => setF({ ...f, timeZone })} options={TIME_ZONES.map((z) => ({ value: z, label: z }))} error={errors.timeZone} />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-control border p-3">
              <span>
                <label htmlFor="l-qr" className="block font-medium">
                  Require QR to clock in
                </label>
                <span id="l-qr-hint" className="block text-sm text-muted-foreground">
                  Staff must scan the poster at this site (or type its code). Clocking in from anywhere is turned off.
                </span>
              </span>
              <Switch id="l-qr" aria-describedby="l-qr-hint" checked={f.qrRequired} onCheckedChange={(qrRequired) => setF({ ...f, qrRequired })} />
            </div>
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

// ---- Roles -------------------------------------------------------------------------------------------------------

export function RolesSettings({ business: b, roles, upgradeHref }: { business: Business; roles: RoleGrant[]; upgradeHref: string }) {
  const custom = hasFeature(b, "advanced_permissions");
  const manage = custom && can(b, "roles.manage");
  const { run, pending } = useAdminWrite();
  const [grid, setGrid] = useState<Record<string, BusinessPermission[]>>(() => Object.fromEntries(roles.map((r) => [r.role, r.permissions])));
  const [saving, setSaving] = useState<string | null>(null);
  const toggle = (role: string, p: BusinessPermission, on: boolean) => setGrid({ ...grid, [role]: on ? [...(grid[role] ?? []), p] : (grid[role] ?? []).filter((x) => x !== p) });
  const changed = (r: RoleGrant) => (grid[r.role] ?? []).length !== r.permissions.length || (grid[r.role] ?? []).some((p) => !r.permissions.includes(p));
  return (
    <div className="space-y-4">
      {!custom ? (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>Custom permissions come with {planLabel[featurePlan.advanced_permissions]}</AlertTitle>
          <AlertDescription>
            These are the standard permissions for each role. {can(b, "billing.manage") ? <a href={upgradeHref} className="font-medium text-primary underline-offset-4 hover:underline">See plans</a> : "Ask the owner about upgrading."}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {roles.map((r) => {
          const editable = manage && r.editable;
          return (
            <Card key={r.role}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {roleLabel[r.role]}
                  <Badge variant="secondary">{r.memberCount} {r.memberCount === 1 ? "person" : "people"}</Badge>
                  {!r.editable ? <Badge variant="outline">Fixed</Badge> : null}
                </CardTitle>
                <CardDescription>{roleDescription[r.role]}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {permissionGroups.map((g) => {
                  const items = g.items.filter((p) => !(r.role !== "owner" && OWNER_ONLY.includes(p)) && !(r.role !== "customer" && CUSTOMER_ONLY.includes(p)) && !(r.role === "customer" && !CUSTOMER_ONLY.includes(p)));
                  if (!items.length) return null;
                  return (
                    <fieldset key={g.label}>
                      <legend className="mb-2 text-sm font-medium text-muted-foreground">{g.label}</legend>
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {items.map((p) => {
                          const on = (grid[r.role] ?? []).includes(p);
                          const id = `perm-${r.role}-${p}`;
                          return (
                            <li key={p} className="flex items-center gap-2">
                              {editable ? (
                                <Checkbox id={id} checked={on} onCheckedChange={(c) => toggle(r.role, p, Boolean(c))} />
                              ) : on ? (
                                <CheckIcon aria-hidden className="size-4 text-primary" />
                              ) : (
                                <span aria-hidden className="size-4 text-center text-muted-foreground">–</span>
                              )}
                              <label htmlFor={editable ? id : undefined} className={on ? "text-sm" : "text-sm text-muted-foreground"}>
                                {permissionLabel[p]}
                                {!editable ? <span className="sr-only">{on ? ": allowed" : ": not allowed"}</span> : null}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </fieldset>
                  );
                })}
              </CardContent>
              {editable ? (
                <CardFooter className="gap-2">
                  <SubmitButton
                    size="sm"
                    pending={pending && saving === r.role}
                    disabled={pending || !changed(r)}
                    onClick={async () => {
                      setSaving(r.role);
                      await run(() => setRolePermissionsAction(b.id, r.role, grid[r.role] ?? []), { success: `${roleLabel[r.role]} permissions saved` });
                      setSaving(null);
                    }}
                  >
                    Save {roleLabel[r.role].toLowerCase()}
                  </SubmitButton>
                  {changed(r) ? (
                    <Button size="sm" variant="ghost" onClick={() => setGrid({ ...grid, [r.role]: r.permissions })}>
                      Undo
                    </Button>
                  ) : null}
                </CardFooter>
              ) : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// ---- Billing -----------------------------------------------------------------------------------------------------

export function BillingSettings({ business: b, billing, notice }: { business: Business; billing: BusinessBilling; notice?: "success" | "cancel" }) {
  const owner = can(b, "billing.manage");
  const router = useRouter();
  const { run, pending } = useAdminWrite();
  const s = billing.subscription;
  const [interval, setInterval] = useState<BillingInterval>(s.interval);
  const [busy, setBusy] = useState<BusinessPlanKey | null>(null);
  const [preview, setPreview] = useState<PlanChangePreview | null>(null);
  const hasCard = Boolean(s.paymentMethod);
  const choose = async (plan: BusinessPlanKey) => {
    setBusy(plan);
    const smaller = PLAN_ORDER.indexOf(plan) < PLAN_ORDER.indexOf(s.plan);
    if (smaller && hasCard) {
      const p = await run(() => previewPlanAction(b.id, plan));
      if (p) setPreview(p);
    } else {
      const r = await run(() => businessCheckoutAction(b.id, { plan, interval, slug: b.slug }));
      if (r) router.push(r.url);
    }
    setBusy(null);
  };
  return (
    <div className="space-y-6">
      {notice === "success" ? (
        <Alert>
          <CheckIcon aria-hidden />
          <AlertTitle>Plan updated</AlertTitle>
          <AlertDescription>Your new plan is active now.</AlertDescription>
        </Alert>
      ) : notice === "cancel" ? (
        <Alert>
          <AlertTitle>Checkout cancelled</AlertTitle>
          <AlertDescription>Nothing changed. Your plan is the same as before.</AlertDescription>
        </Alert>
      ) : null}

      <SectionCard title="Current plan">
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-heading text-xl font-semibold">{planLabel[s.plan]}</p>
          <PlanStatusBadge subscription={s} />
          {s.price ? (
            <span className="text-muted-foreground">
              <MoneyText value={s.price} /> a {s.interval === "annual" ? "year" : "month"}
            </span>
          ) : null}
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          {s.trialEndsOn ? <div><dt className="text-muted-foreground">Trial ends</dt><dd>{fmtDate(s.trialEndsOn, "long")}</dd></div> : null}
          {s.renewsOn ? <div><dt className="text-muted-foreground">Renews</dt><dd>{fmtDate(s.renewsOn, "long")}</dd></div> : null}
          <div><dt className="text-muted-foreground">Payment method</dt><dd>{s.paymentMethod ? `${s.paymentMethod.brand} ending ${s.paymentMethod.last4}` : "None yet"}</dd></div>
          <div><dt className="text-muted-foreground">Locations</dt><dd>{b.locations.length} of {s.limits.locations ?? "unlimited"}</dd></div>
          <div><dt className="text-muted-foreground">People</dt><dd>{b.counts.activeMembers} of {s.limits.members ?? "unlimited"}</dd></div>
          <div><dt className="text-muted-foreground">Managers per location</dt><dd>{s.limits.managersPerLocation ?? "Unlimited"}</dd></div>
        </dl>
        {!owner ? <p className="mt-4 text-sm text-muted-foreground">Only the business owner can change the plan.</p> : null}
      </SectionCard>

      {s.downgrade ? (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>Moved from {planLabel[s.downgrade.from]} on {fmtDate(s.downgrade.on, "long")}</AlertTitle>
          <AlertDescription>
            {s.downgrade.lockedFeatures.length ? <>Locked: {s.downgrade.lockedFeatures.map((f) => featureLabel[f]).join(", ")}. </> : null}
            Nothing was deleted. Those records stay read-only and can be exported until {fmtDate(s.downgrade.retainedUntil, "long")}. Upgrade again at any time to unlock them.
          </AlertDescription>
        </Alert>
      ) : null}

      <section aria-labelledby="plans-h" className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="plans-h" className="font-heading text-lg font-semibold">Plans</h2>
          <ToggleGroup className="sm:ml-auto" value={[interval]} onValueChange={(v: string[]) => v[0] && setInterval(v[0] as BillingInterval)} aria-label="Billing period">
            <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
            <ToggleGroupItem value="annual">Yearly</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {billing.plans.map((p) => {
            const current = p.current;
            const up = PLAN_ORDER.indexOf(p.key) > PLAN_ORDER.indexOf(s.plan);
            const extra = p.features.filter((f) => !billing.plans.find((x) => PLAN_ORDER.indexOf(x.key) === PLAN_ORDER.indexOf(p.key) - 1)?.features.includes(f));
            return (
              <li key={p.key}>
                <Card className={current ? "h-full ring-2 ring-primary" : "h-full"}>
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      {p.name}
                      {current ? <Badge>Current</Badge> : null}
                    </CardTitle>
                    <CardDescription>{p.summary}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p>
                      <MoneyText value={interval === "annual" ? p.annual : p.monthly} emphasis className="text-2xl" />
                      <span className="text-sm text-muted-foreground"> / {interval === "annual" ? "year" : "month"}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {p.limits.locations ?? "Unlimited"} location{p.limits.locations === 1 ? "" : "s"} · {p.limits.members ?? "Unlimited"} people
                    </p>
                    <ul className="space-y-1 text-sm">
                      {(extra.length ? extra : p.features).map((f) => (
                        <li key={f} className="flex gap-2">
                          <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                          {featureLabel[f]}
                        </li>
                      ))}
                    </ul>
                    {PLAN_ORDER.indexOf(p.key) > 0 ? <p className="text-xs text-muted-foreground">Plus everything in {planLabel[PLAN_ORDER[PLAN_ORDER.indexOf(p.key) - 1] ?? "starter"]}.</p> : null}
                  </CardContent>
                  {owner && !current ? (
                    <CardFooter>
                      <SubmitButton className="w-full" variant={up ? "default" : "outline"} pending={pending && busy === p.key} disabled={pending} onClick={() => choose(p.key)}>
                        {up ? `Upgrade to ${p.name}` : `Move to ${p.name}`}
                      </SubmitButton>
                    </CardFooter>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-muted-foreground">Payment happens on our payment provider’s secure page. CollabMint never sees your card number.</p>
      </section>

      {preview ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPreview(null)}
          title={`Move to ${planLabel[preview.plan]}?`}
          description="The change applies straight away. Nothing is deleted."
          confirmLabel={`Move to ${planLabel[preview.plan]}`}
          tone="destructive"
          onConfirm={async () => {
            const r = await run(() => downgradeAction(b.id, preview.plan, s.version), { success: `You're on ${planLabel[preview.plan]} now` });
            if (r) setPreview(null);
            return Boolean(r);
          }}
        >
          <div className="space-y-3 text-sm">
            {preview.lost.length ? (
              <div>
                <p className="font-medium">You’ll lose</p>
                <ul className="list-disc pl-5">
                  {preview.lost.map((f) => <li key={f}>{featureLabel[f]}</li>)}
                </ul>
              </div>
            ) : null}
            {preview.retained.length ? (
              <div>
                <p className="font-medium">Kept read-only and exportable until <DateText value={`${preview.retainedUntil}T12:00:00Z`} format="dateLong" timeZone="UTC" /></p>
                <ul className="list-disc pl-5">
                  {preview.retained.map((r) => <li key={r.feature}>{r.count} {r.label}</li>)}
                </ul>
              </div>
            ) : null}
            {preview.pausedLocations.length ? <p>Paused (over the new location limit): {preview.pausedLocations.join(", ")}. Their records stay; new work can’t be added there.</p> : null}
            <p className="text-muted-foreground">Export anything you need from Reports before or after the change.</p>
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
