"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import type { AppointInput, DelegationOptions } from "@/lib/api/domains/delegations/types";
import { planLabel, featurePlan } from "@/lib/entitlements/plans";
import { functionLabels, type DelegationAreaKey, type FunctionKey } from "@/lib/permissions/delegation-keys";
import { formatMoney, parseMoneyInput } from "@/lib/format/money";
import { adminAction } from "../actions";
import { SelectInput, TextArea, TextInput, useAdminWrite, DateInput } from "./kit";

const today = () => new Date().toISOString().slice(0, 10);

/** ADM-14: appoint a coordinator. Full control gives every tool of the area; custom picks some. */
export function AppointForm({ campId, base, options, people, preselect }: { campId: string; base: string; options: DelegationOptions; people: { id: string; name: string; house?: string }[]; preselect?: string }) {
  const router = useRouter();
  const { run, pending, online, errors } = useAdminWrite();
  const [v, setV] = useState({
    personId: preselect ?? "",
    area: "" as DelegationAreaKey | "",
    customName: "",
    committeeId: "",
    mode: "full" as "full" | "custom",
    keys: [] as FunctionKey[],
    limit: "",
    startsOn: today(),
    expiresOn: "",
    allowAssistants: false,
    note: "",
  });
  const area = options.areas.find((a) => a.key === v.area);
  const keys = v.mode === "full" ? (area?.keys ?? []) : v.keys;
  const spends = keys.includes("finance.request");
  const canAssist = keys.includes("assistants.assign");
  const person = people.find((p) => p.id === v.personId);
  const limitMinor = v.limit ? (parseMoneyInput(v.limit, options.currency) ?? undefined) : undefined;

  const submit = async () => {
    if (!area) return;
    const input: AppointInput = {
      personId: v.personId,
      area: area.key,
      customName: area.key === "custom" ? v.customName : undefined,
      committeeId: area.requiresCommittee ? v.committeeId : undefined,
      mode: v.mode,
      keys,
      limitMinor: spends ? limitMinor : undefined,
      startsOn: v.startsOn,
      expiresOn: v.expiresOn || undefined,
      allowAssistants: canAssist && v.allowAssistants,
      note: v.note.trim() || undefined,
    };
    const d = await run(() => adminAction("appointDelegation", campId, input), { success: "Coordinator appointed", refresh: false });
    if (d) router.push(`${base}/admin/delegations/${d.id}`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,360px)]">
      <div className="space-y-6">
        <SectionCard title="Who and which area">
          <div className="space-y-4">
            <SelectInput id="ap-person" label="Coordinator" value={v.personId} onChange={(x) => setV({ ...v, personId: x })} options={people.map((p) => ({ value: p.id, label: p.house ? `${p.name} (House ${p.house})` : p.name }))} placeholder="Choose a verified adult resident" error={errors.personId} />
            <SelectInput
              id="ap-area"
              label="Area"
              value={v.area}
              onChange={(x) => setV({ ...v, area: x as DelegationAreaKey, keys: [], committeeId: "" })}
              options={options.areas.map((a) => ({ value: a.key, label: a.locked ? `${a.label} (${planLabel[featurePlan[a.locked]]} plan)` : a.label }))}
              description={area?.description}
              error={errors.area}
            />
            {area?.locked ? (
              <Alert>
                <AlertTitle>{area.label} isn’t in your plan</AlertTitle>
                <AlertDescription>You can appoint now. Their {area.label} tools stay locked until you upgrade to {planLabel[featurePlan[area.locked]]}.</AlertDescription>
              </Alert>
            ) : null}
            {area?.key === "custom" ? <TextInput id="ap-name" label="Area name" value={v.customName} onChange={(x) => setV({ ...v, customName: x })} error={errors.customName} maxLength={60} /> : null}
            {area?.requiresCommittee ? <SelectInput id="ap-cmt" label="Committee" value={v.committeeId} onChange={(x) => setV({ ...v, committeeId: x })} options={options.committees.map((c) => ({ value: c.id, label: c.name }))} error={errors.committeeId} /> : null}
          </div>
        </SectionCard>

        {area ? (
          <SectionCard title="What they can do">
            <div className="space-y-4">
              <RadioGroup aria-label="Permission mode" value={v.mode} onValueChange={(x) => setV({ ...v, mode: x as "full" | "custom", keys: x === "custom" ? area.keys.filter((k) => k !== "finance.request" && k !== "assistants.assign") : [] })}>
                <div className="flex items-start gap-2">
                  <RadioGroupItem id="ap-full" value="full" />
                  <Label htmlFor="ap-full" className="flex flex-col items-start gap-0.5 font-normal">
                    <span className="font-medium">Full control</span>
                    <span className="text-[13px] text-muted-foreground">Every tool in {area.label}.</span>
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem id="ap-custom" value="custom" />
                  <Label htmlFor="ap-custom" className="flex flex-col items-start gap-0.5 font-normal">
                    <span className="font-medium">Choose tools</span>
                    <span className="text-[13px] text-muted-foreground">Only the tools you tick.</span>
                  </Label>
                </div>
              </RadioGroup>
              {v.mode === "custom" ? (
                <fieldset className="space-y-2 rounded-card border p-3">
                  <legend className="px-1 text-sm font-medium">Tools</legend>
                  {area.keys.map((k) => (
                    <div key={k} className="flex items-start gap-2">
                      <Checkbox id={`k-${k}`} checked={v.keys.includes(k)} onCheckedChange={(c) => setV({ ...v, keys: c ? [...v.keys, k] : v.keys.filter((x) => x !== k) })} />
                      <Label htmlFor={`k-${k}`} className="flex flex-col items-start gap-0.5 font-normal">
                        <span>{functionLabels[k].label}</span>
                        <span className="text-[13px] text-muted-foreground">{functionLabels[k].description}</span>
                      </Label>
                    </div>
                  ))}
                  {errors.keys ? <p className="text-[13px] text-destructive">{errors.keys}</p> : null}
                </fieldset>
              ) : null}
              {spends ? <TextInput id="ap-limit" type="number" label={`Spending limit (${options.currency})`} description="Total they can request under this delegation. Leave empty for no spending." value={v.limit} onChange={(x) => setV({ ...v, limit: x })} error={errors.limitMinor} /> : null}
              {canAssist ? (
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="ap-assist" className="flex flex-col items-start gap-0.5 font-normal">
                    <span>Allow assistants</span>
                    <span className="text-[13px] text-muted-foreground">They can appoint helpers with some of their own tools.</span>
                  </Label>
                  <Switch id="ap-assist" checked={v.allowAssistants} onCheckedChange={(x) => setV({ ...v, allowAssistants: x })} />
                </div>
              ) : null}
            </div>
          </SectionCard>
        ) : null}

        <SectionCard title="When">
          <div className="grid gap-4 sm:grid-cols-2">
            <DateInput id="ap-start" label="Starts" value={v.startsOn} onChange={(x) => setV({ ...v, startsOn: x })} error={errors.startsOn} description="A future date schedules it." />
            <DateInput id="ap-end" label="Ends (optional)" value={v.expiresOn} onChange={(x) => setV({ ...v, expiresOn: x })} error={errors.expiresOn} description="Access stops automatically." />
            <div className="sm:col-span-2">
              <TextArea id="ap-note" label="Note (kept in the audit log)" value={v.note} onChange={(x) => setV({ ...v, note: x })} maxLength={300} />
            </div>
          </div>
        </SectionCard>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <SectionCard title="Summary">
          <MetaList
            items={[
              { label: "Coordinator", value: person?.name ?? "Not chosen" },
              { label: "Area", value: area ? (area.key === "custom" ? v.customName || "Custom" : area.label) : "Not chosen" },
              { label: "Tools", value: keys.length ? keys.map((k) => functionLabels[k].label).join(", ") : "None yet" },
              { label: "Spending limit", value: spends && limitMinor ? formatMoney({ amountMinor: limitMinor, currency: options.currency }) : "None" },
              { label: "Period", value: `${v.startsOn}${v.expiresOn ? ` to ${v.expiresOn}` : ", no end date"}` },
            ]}
          />
          <Button className="mt-4 w-full" onClick={submit} disabled={!online || pending || !v.personId || !area || !keys.length} aria-busy={pending}>
            Appoint coordinator
          </Button>
          <p className="mt-2 text-[13px] text-muted-foreground">They’re told at once and see their tools on their Coordinator dashboard.</p>
        </SectionCard>
      </aside>
    </div>
  );
}
