"use client";

import { useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { CampSettings } from "@/lib/api/domains/admin/types";
import type { FeatureKey } from "@/lib/entitlements/plans";
import { planLabel } from "@/lib/entitlements/plans";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { adminAction } from "../actions";
import { SelectInput, TextArea, TextInput, useAdminWrite } from "./kit";

const zones = ["Asia/Dubai", "Asia/Riyadh", "Asia/Qatar", "Asia/Muscat", "Asia/Kuwait", "Asia/Bahrain", "Europe/London", "UTC"];
const currencies = ["AED", "SAR", "QAR", "OMR", "KWD", "BHD", "USD", "GBP", "EUR"];
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** ADM-21: camp profile, locale and currency, and which plan features are switched on. */
export function SettingsScreen({ campId, base, data }: { campId: string; base: string; data: CampSettings }) {
  const { run, pending, online, errors } = useAdminWrite();
  const [v, setV] = useState({ name: data.name, description: data.description, contactEmail: data.contactEmail, address: data.address, timeZone: data.timeZone, currency: data.currency, locale: data.locale, fiscalYearStartMonth: data.fiscalYearStartMonth });
  const [off, setOff] = useState<FeatureKey[]>(data.features.filter((f) => f.inPlan && !f.enabled).map((f) => f.key));
  const save = () => run(() => adminAction("saveCampSettings", campId, { ...v, disabledFeatures: off }, data.version), { success: "Settings saved" });

  return (
    <div className="space-y-6">
      <SectionCard title="Camp profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="set-name" label="Camp name" value={v.name} onChange={(x) => setV({ ...v, name: x })} error={errors.name} maxLength={80} />
          <TextInput id="set-email" type="email" label="Contact email" value={v.contactEmail} onChange={(x) => setV({ ...v, contactEmail: x })} error={errors.contactEmail} />
          <div className="sm:col-span-2">
            <TextArea id="set-desc" label="Description" value={v.description} onChange={(x) => setV({ ...v, description: x })} maxLength={300} />
          </div>
          <div className="sm:col-span-2">
            <TextInput id="set-addr" label="Address" value={v.address} onChange={(x) => setV({ ...v, address: x })} />
          </div>
        </div>
      </SectionCard>
      <SectionCard title="Region">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput id="set-tz" label="Time zone" value={v.timeZone} onChange={(x) => setV({ ...v, timeZone: x })} options={zones.map((z) => ({ value: z, label: z.replace("_", " ") }))} />
          <SelectInput id="set-locale" label="Date and number format" value={v.locale} onChange={(x) => setV({ ...v, locale: x })} options={[{ value: "en-GB", label: "English (UK)" }, { value: "en-US", label: "English (US)" }, { value: "ar-AE", label: "Arabic (UAE)" }]} />
          <SelectInput
            id="set-cur"
            label="Currency"
            value={v.currency}
            onChange={(x) => setV({ ...v, currency: x })}
            options={(data.currencyLocked ? [data.currency] : currencies).map((c) => ({ value: c, label: c }))}
            description={data.currencyLocked ? "Locked because the camp already has finance records." : undefined}
            error={errors.currency}
          />
          <SelectInput id="set-fy" label="Financial year starts" value={String(v.fiscalYearStartMonth)} onChange={(x) => setV({ ...v, fiscalYearStartMonth: Number(x) })} options={months.map((m, i) => ({ value: String(i + 1), label: m }))} />
        </div>
      </SectionCard>
      <SectionCard title="Features" action={<Badge variant="secondary">{planLabel[data.plan]} plan</Badge>}>
        <p className="mb-3 text-sm text-muted-foreground">Switch off features your camp doesn’t use. They disappear from everyone’s menu. Features outside your plan need an upgrade.</p>
        <ul className="divide-y">
          {data.features.map((f) => {
            const id = `feat-${f.key}`;
            return (
              <li key={f.key} className="flex min-h-11 items-center justify-between gap-3 py-2">
                <Label htmlFor={id} className="flex flex-wrap items-center gap-2 font-normal">
                  {f.label}
                  {!f.inPlan ? <Badge variant="outline">{planLabel[f.plan]}</Badge> : null}
                </Label>
                {f.inPlan ? (
                  <Switch id={id} checked={!off.includes(f.key)} onCheckedChange={(on) => setOff((o) => (on ? o.filter((k) => k !== f.key) : [...o, f.key]))} />
                ) : (
                  <ButtonLink href={`${base}/admin/billing/plans`} size="sm" variant="ghost">
                    Upgrade
                  </ButtonLink>
                )}
              </li>
            );
          })}
        </ul>
      </SectionCard>
      <div className="sticky bottom-0 flex gap-2 border-t bg-background py-3">
        <Button onClick={save} disabled={!online || pending} aria-busy={pending}>
          Save settings
        </Button>
      </div>
    </div>
  );
}
