"use client";

// BUS-11 Rules: required shifts, tiers, reduced and additional shifts, exemptions with reason codes and expiry,
// credits, hardship exceptions, eligible volunteer counts, household participation, claim limits, minimum staffing and
// replacement deadlines. Preview shows which households change before saving. Everything is audited.

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, ShieldCheckIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextField, TextareaField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { BusAudit, Exemption, ReasonCode, Rules, RulesPreview } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { grantExemptionAction, previewRulesAction, revokeExemptionAction, saveReasonCodeAction, saveRulesAction, updateExemptionAction } from "../../actions";
import { exemptionStatusBadge, exemptionTypeLabel } from "../../labels";
import { PlainSelect, showProblem, useBusAction } from "../BusClient";

const n = z.string().regex(/^\d+(\.\d+)?$/, "Enter a number.");
const schema = z.object({
  requiredShifts: n,
  tier1: n,
  tier2: n,
  tier3: n,
  reducedAmount: n,
  additionalAmount: n,
  creditAm: n,
  creditPm: n,
  creditOther: n,
  minStaffing: n,
  replacementDeadlineHours: z.enum(["12", "24", "48", "72"]),
  reminders: z.array(z.enum(["1h", "24h", "48h"])),
  notRidingReasons: z.string().min(1, "Keep at least one reason."),
  hardshipAllowance: n,
  claimLimitPerWindow: n,
  eligibleVolunteersPerHousehold: n,
  householdParticipation: z.enum(["every_household", "opted_in_only"]),
});
type Values = z.infer<typeof schema>;

type Ctx = { campId: string; timeZone: string; termId: string; termManager: boolean };
type Data = { rules: Rules; exemptions: { items: Exemption[]; total: number; households: { id: string; houseNumber: string }[] }; codes: ReasonCode[]; audit: BusAudit[] };

const toRules = (v: Values): Omit<Rules, "version"> => ({
  requiredShifts: Number(v.requiredShifts),
  tiers: [
    { condition: "children_1", shifts: Number(v.tier1) },
    { condition: "children_2", shifts: Number(v.tier2) },
    { condition: "children_3plus", shifts: Number(v.tier3) },
  ],
  reducedAmount: Number(v.reducedAmount),
  additionalAmount: Number(v.additionalAmount),
  credits: { am: Number(v.creditAm), pm: Number(v.creditPm), other: Number(v.creditOther) },
  minStaffing: Number(v.minStaffing),
  replacementDeadlineHours: Number(v.replacementDeadlineHours) as Rules["replacementDeadlineHours"],
  reminders: v.reminders,
  notRidingReasons: v.notRidingReasons.split(",").map((x) => x.trim()).filter(Boolean),
  hardshipAllowance: Number(v.hardshipAllowance),
  claimLimitPerWindow: Number(v.claimLimitPerWindow),
  eligibleVolunteersPerHousehold: Number(v.eligibleVolunteersPerHousehold),
  householdParticipation: v.householdParticipation,
});

export function RulesScreen({ ctx, data, filters }: { ctx: Ctx; data: Data; filters: { status?: string; type?: string; page: number } }) {
  const online = useOnline();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { exec, busy } = useBusAction();
  const [preview, setPreview] = useState<RulesPreview | null>(null);
  const [grant, setGrant] = useState(false);
  const [editing, setEditing] = useState<Exemption | null>(null);
  const [revoking, setRevoking] = useState<Exemption | null>(null);
  const [codeEdit, setCodeEdit] = useState<ReasonCode | "new" | null>(null);
  const r = data.rules;
  const tier = (c: string) => String(r.tiers.find((t) => t.condition === c)?.shifts ?? r.requiredShifts);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      requiredShifts: String(r.requiredShifts),
      tier1: tier("children_1"),
      tier2: tier("children_2"),
      tier3: tier("children_3plus"),
      reducedAmount: String(r.reducedAmount),
      additionalAmount: String(r.additionalAmount),
      creditAm: String(r.credits.am),
      creditPm: String(r.credits.pm),
      creditOther: String(r.credits.other),
      minStaffing: String(r.minStaffing),
      replacementDeadlineHours: String(r.replacementDeadlineHours) as Values["replacementDeadlineHours"],
      reminders: r.reminders,
      notRidingReasons: r.notRidingReasons.join(", "),
      hardshipAllowance: String(r.hardshipAllowance),
      claimLimitPerWindow: String(r.claimLimitPerWindow),
      eligibleVolunteersPerHousehold: String(r.eligibleVolunteersPerHousehold),
      householdParticipation: r.householdParticipation,
    },
  });
  const ro = !ctx.termManager;
  const set = (k: string, v?: string) => {
    const q = new URLSearchParams(sp.toString());
    if (v) q.set(k, v);
    else q.delete(k);
    q.delete("page");
    router.push(`${pathname}?${q.toString()}`);
  };

  const doPreview = form.handleSubmit(async (v) => {
    await exec("preview", () => previewRulesAction({ campId: ctx.campId, termId: ctx.termId, rules: toRules(v) }), { refresh: false, onOk: setPreview });
  });
  const doSave = form.handleSubmit(async (v) => {
    const res = await exec("save", () => saveRulesAction({ campId: ctx.campId, termId: ctx.termId, rules: toRules(v), version: r.version }), { success: "Rules saved", onProblem: (p) => (p.errors?.length ? (showProblem(form, p), true) : false) });
    if (res.ok) setPreview(null);
  });

  const exCols: DataColumn<Exemption>[] = [
    { id: "house", header: "Household", cell: (x) => `House ${x.household.houseNumber}` },
    { id: "type", header: "Type", cell: (x) => `${exemptionTypeLabel[x.type]}${x.amount ? ` (${x.amount})` : ""}` },
    { id: "reason", header: "Reason code", cell: (x) => x.reasonCode.name, hideOnMobile: true },
    { id: "expires", header: "Expires", cell: (x) => formatInZone(`${x.expiresOn}T12:00:00Z`, "date", "UTC") },
    { id: "status", header: "Status", cell: (x) => <StatusBadge status={exemptionStatusBadge[x.status]!.status} label={exemptionStatusBadge[x.status]!.label} size="sm" /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (x) =>
        !ro && x.status === "active" ? (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setEditing(x)}>Edit</Button>
            <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setRevoking(x)}>Revoke</Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Changes need a connection." /> : null}
      {ro ? (
        <Alert>
          <AlertDescription>You can view the rules. Only the Bus Duty Coordinator or a camp admin can change them.</AlertDescription>
        </Alert>
      ) : null}

      <form noValidate onSubmit={doSave} className="grid gap-6">
        <fieldset disabled={ro} className="grid gap-6 lg:grid-cols-2">
          <SectionCard title="Quotas">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField name="requiredShifts" control={form.control} label="Default shifts per household" inputMode="numeric" />
              <TextField name="tier1" control={form.control} label="1 child enrolled" inputMode="numeric" />
              <TextField name="tier2" control={form.control} label="2 children enrolled" inputMode="numeric" />
              <TextField name="tier3" control={form.control} label="3 or more children" inputMode="numeric" />
              <TextField name="reducedAmount" control={form.control} label="Reduced: shifts fewer" inputMode="numeric" />
              <TextField name="additionalAmount" control={form.control} label="Additional: shifts more" inputMode="numeric" />
              <TextField name="hardshipAllowance" control={form.control} label="Hardship: shifts fewer" inputMode="numeric" />
            </div>
          </SectionCard>
          <SectionCard title="Credits and staffing">
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField name="creditAm" control={form.control} label="AM credit" inputMode="decimal" />
              <TextField name="creditPm" control={form.control} label="PM credit" inputMode="decimal" />
              <TextField name="creditOther" control={form.control} label="Other credit" inputMode="decimal" />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <TextField name="minStaffing" control={form.control} label="Minimum volunteers per shift" inputMode="numeric" />
              <SelectField name="replacementDeadlineHours" control={form.control} label="Replacement deadline" options={["12", "24", "48", "72"].map((h) => ({ value: h, label: `${h} hours before` }))} />
              <TextField name="claimLimitPerWindow" control={form.control} label="Claim limit per window" inputMode="numeric" />
              <TextField name="eligibleVolunteersPerHousehold" control={form.control} label="Volunteers per household" inputMode="numeric" />
              <SelectField name="householdParticipation" control={form.control} label="Who takes duty" options={[{ value: "every_household", label: "Every enrolled household" }, { value: "opted_in_only", label: "Opted-in households only" }]} />
            </div>
          </SectionCard>
          <SectionCard title="Reminders and reasons">
            <Controller
              control={form.control}
              name="reminders"
              render={({ field }) => (
                <fieldset className="flex flex-wrap gap-2">
                  <legend className="mb-1 w-full text-sm font-medium">Shift reminders</legend>
                  {(["48h", "24h", "1h"] as const).map((x) => (
                    <Label key={x} className="flex min-h-11 items-center gap-2 rounded-md border px-3">
                      <Checkbox checked={field.value.includes(x)} onCheckedChange={(on) => field.onChange(on ? [...field.value, x] : field.value.filter((y) => y !== x))} />
                      {x.replace("h", " hours").replace("1 hours", "1 hour")} before
                    </Label>
                  ))}
                </fieldset>
              )}
            />
            <div className="mt-3">
              <TextField name="notRidingReasons" control={form.control} label="Not riding reasons" description="Separate with commas. Other always asks for a note." />
            </div>
          </SectionCard>
          <SectionCard title="Before you save">
            {preview ? (
              <div className="grid gap-2 text-sm">
                <p>
                  <span className="font-medium">{preview.householdsChanged}</span> households change quota
                  {preview.overClaimed ? `; ${preview.overClaimed} already hold more shifts than the new quota (they keep them)` : ""}.
                </p>
                {preview.details.length ? <ul className="list-disc ps-5 text-muted-foreground">{preview.details.map((d) => <li key={d}>{d}</li>)}</ul> : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Preview to see which households change before you save.</p>
            )}
            {!ro ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="min-h-11" disabled={busy === "preview" || !online} onClick={() => void doPreview()}>
                  Preview impact
                </Button>
                <SubmitButton type="submit" pending={busy === "save"} disabledReason={!online ? "You're offline." : undefined}>
                  Save rules
                </SubmitButton>
              </div>
            ) : null}
          </SectionCard>
        </fieldset>
      </form>

      <SectionCard title="Exemptions and exceptions" action={!ro ? <Button variant="outline" size="sm" className="min-h-11" onClick={() => setGrant(true)}><PlusIcon aria-hidden /> Grant</Button> : undefined}>
        <div className="mb-3 flex flex-wrap gap-3">
          <div className="w-40">
            <PlainSelect id="ex-st" label="Status" value={filters.status ?? "all"} onChange={(v) => set("status", v === "all" ? undefined : v)} options={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "expired", label: "Expired" }, { value: "revoked", label: "Revoked" }]} />
          </div>
          <div className="w-48">
            <PlainSelect id="ex-ty" label="Type" value={filters.type ?? "all"} onChange={(v) => set("type", v === "all" ? undefined : v)} options={[{ value: "all", label: "All types" }, ...Object.entries(exemptionTypeLabel).map(([value, label]) => ({ value, label }))]} />
          </div>
        </div>
        <DataTable
          columns={exCols}
          rows={data.exemptions.items}
          getRowId={(x) => x.id}
          page={filters.page}
          pageSize={10}
          total={data.exemptions.total}
          mobileRow={(x) => (
            <div className="grid gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">House {x.household.houseNumber}</span>
                <StatusBadge status={exemptionStatusBadge[x.status]!.status} label={exemptionStatusBadge[x.status]!.label} size="sm" />
              </div>
              <span className="text-sm">{exemptionTypeLabel[x.type]}{x.amount ? ` (${x.amount})` : ""} · {x.reasonCode.name}</span>
              <span className="text-sm text-muted-foreground">Expires {formatInZone(`${x.expiresOn}T12:00:00Z`, "date", "UTC")}</span>
              {!ro && x.status === "active" ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="min-h-11" onClick={() => setEditing(x)}>Edit</Button>
                  <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setRevoking(x)}>Revoke</Button>
                </div>
              ) : null}
            </div>
          )}
          empty={<EmptyState icon={ShieldCheckIcon} title="No exemptions" description="Grant one with a reason code and an expiry date." />}
        />
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Reason codes" action={!ro ? <Button variant="outline" size="sm" className="min-h-11" onClick={() => setCodeEdit("new")}><PlusIcon aria-hidden /> Add</Button> : undefined}>
          <ul className="divide-y">
            {data.codes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.appliesTo.join(", ")} · valid {c.validityDays} days{c.active ? "" : " · inactive"}
                  </p>
                </div>
                {!ro ? <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setCodeEdit(c)}>Edit</Button> : null}
              </li>
            ))}
          </ul>
        </SectionCard>
        <SectionCard title="Audit log">
          {data.audit.length ? <AuditTimeline entries={data.audit} timeZone={ctx.timeZone} /> : <p className="text-sm text-muted-foreground">No changes recorded yet.</p>}
        </SectionCard>
      </div>

      {grant || editing ? (
        <ExemptionDialog
          households={data.exemptions.households}
          codes={data.codes.filter((c) => c.active && (c.appliesTo.includes("exemption") || c.appliesTo.includes("hardship")))}
          editing={editing}
          onClose={() => {
            setGrant(false);
            setEditing(null);
          }}
          onSave={async (v, form) => {
            const res = editing
              ? await exec("ex", () => updateExemptionAction({ campId: ctx.campId, exemptionId: editing.id, exemption: { amount: v.amount, reasonCodeId: v.reasonCodeId, expiresOn: v.expiresOn, note: v.note }, version: editing.version }), { success: "Exemption updated", onProblem: (p) => (p.errors?.length ? (showProblem(form, p), true) : false) })
              : await exec("ex", () => grantExemptionAction({ campId: ctx.campId, exemption: v }), { success: "Exemption granted", onProblem: (p) => (p.errors?.length ? (showProblem(form, p), true) : false) });
            if (res.ok) {
              setGrant(false);
              setEditing(null);
            }
          }}
          pending={busy === "ex"}
        />
      ) : null}
      {revoking ? <RevokeDialog ex={revoking} pending={busy === "rev"} onClose={() => setRevoking(null)} onSave={async (reason) => (await exec("rev", () => revokeExemptionAction({ campId: ctx.campId, exemptionId: revoking.id, reason }), { success: "Exemption revoked" })).ok && setRevoking(null)} /> : null}
      {codeEdit ? <CodeDialog code={codeEdit === "new" ? null : codeEdit} pending={busy === "code"} onClose={() => setCodeEdit(null)} onSave={async (v) => (await exec("code", () => saveReasonCodeAction({ campId: ctx.campId, codeId: codeEdit === "new" ? undefined : codeEdit.id, version: codeEdit === "new" ? undefined : codeEdit.version, code: v }), { success: "Reason code saved" })).ok && setCodeEdit(null)} /> : null}
    </div>
  );
}

const exSchema = z
  .object({ householdId: z.string().min(1, "Choose a household."), type: z.enum(["full", "reduced", "additional", "hardship", "early_window"]), amount: z.string(), reasonCodeId: z.string().min(1, "Choose a reason code."), expiresOn: z.string().min(1, "Pick an expiry date."), note: z.string().max(300) })
  .superRefine((v, c) => {
    if ((v.type === "reduced" || v.type === "additional" || v.type === "hardship") && !/^\d+$/.test(v.amount)) c.addIssue({ code: "custom", path: ["amount"], message: "Enter the number of shifts." });
  });
type ExValues = z.infer<typeof exSchema>;
type ExOut = { householdId: string; type: ExValues["type"]; amount?: number; reasonCodeId: string; expiresOn: string; note?: string };

function ExemptionDialog({ households, codes, editing, onClose, onSave, pending }: { households: { id: string; houseNumber: string }[]; codes: ReasonCode[]; editing: Exemption | null; onClose: () => void; onSave: (v: ExOut, form: ReturnType<typeof useForm<ExValues>>) => void; pending: boolean }) {
  const form = useForm<ExValues>({
    resolver: zodResolver(exSchema),
    defaultValues: editing
      ? { householdId: editing.household.id, type: editing.type, amount: editing.amount ? String(editing.amount) : "", reasonCodeId: editing.reasonCode.id, expiresOn: editing.expiresOn, note: editing.note ?? "" }
      : { householdId: "", type: "full", amount: "", reasonCodeId: "", expiresOn: "", note: "" },
  });
  const type = useWatch({ control: form.control, name: "type" });
  const submit = form.handleSubmit((v) => onSave({ householdId: v.householdId, type: v.type, amount: v.amount ? Number(v.amount) : undefined, reasonCodeId: v.reasonCodeId, expiresOn: v.expiresOn, note: v.note.trim() || undefined }, form));
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? `Edit exemption for House ${editing.household.houseNumber}` : "Grant an exemption"}
      description="Every exemption needs a reason code and an expiry. Families see only the effect on their quota."
      footer={
        <SubmitButton type="submit" form="ex-form" pending={pending}>
          {editing ? "Save changes" : "Grant"}
        </SubmitButton>
      }
    >
      <form id="ex-form" noValidate onSubmit={submit} className="grid gap-4">
        {!editing ? <SelectField name="householdId" control={form.control} label="Household" options={households.map((h) => ({ value: h.id, label: `House ${h.houseNumber}` }))} /> : null}
        {!editing ? <SelectField name="type" control={form.control} label="Type" options={Object.entries(exemptionTypeLabel).map(([value, label]) => ({ value, label }))} /> : null}
        {type === "reduced" || type === "additional" || type === "hardship" ? <TextField name="amount" control={form.control} label="Shifts" inputMode="numeric" /> : null}
        <SelectField name="reasonCodeId" control={form.control} label="Reason code" options={codes.map((c) => ({ value: c.id, label: c.name }))} />
        <DateField name="expiresOn" control={form.control} label="Expires" />
        <TextareaField name="note" control={form.control} label="Note (coordinators only)" />
      </form>
    </ResponsiveDialog>
  );
}

function RevokeDialog({ ex, pending, onClose, onSave }: { ex: Exemption; pending: boolean; onClose: () => void; onSave: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Revoke House ${ex.household.houseNumber}'s exemption?`}
      description="Their quota goes back to the standard rules today."
      footer={
        <Button variant="destructive" className="min-h-11" disabled={pending || !reason.trim()} onClick={() => onSave(reason.trim())}>
          Revoke
        </Button>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="rv-reason">Reason</Label>
        <Textarea placeholder="Why are you changing this?" id="rv-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </div>
    </ResponsiveDialog>
  );
}

function CodeDialog({ code, pending, onClose, onSave }: { code: ReasonCode | null; pending: boolean; onClose: () => void; onSave: (v: Omit<ReasonCode, "id" | "version">) => void }) {
  const [name, setName] = useState(code?.name ?? "");
  const [applies, setApplies] = useState<ReasonCode["appliesTo"]>(code?.appliesTo ?? ["exemption"]);
  const [days, setDays] = useState(String(code?.validityDays ?? 180));
  const [active, setActive] = useState(code?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={code ? "Edit reason code" : "New reason code"}
      footer={
        <Button
          className="min-h-11"
          disabled={pending}
          onClick={() => {
            if (!name.trim()) return setError("Name the reason code.");
            if (!applies.length) return setError("Pick where it applies.");
            if (!/^\d+$/.test(days)) return setError("Enter the number of days.");
            onSave({ name: name.trim(), appliesTo: applies, validityDays: Number(days), active });
          }}
        >
          Save
        </Button>
      }
    >
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="rc-name">Name</Label>
          <Input placeholder="Exemption name" id="rc-name" className="min-h-11" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1 w-full text-sm font-medium">Applies to</legend>
          {(["exemption", "hardship", "decision"] as const).map((a) => (
            <Label key={a} className="flex min-h-11 items-center gap-2 rounded-md border px-3">
              <Checkbox checked={applies.includes(a)} onCheckedChange={(on) => setApplies(on ? [...applies, a] : applies.filter((x) => x !== a))} />
              {a === "decision" ? "Approval decisions" : a === "hardship" ? "Hardship" : "Exemptions"}
            </Label>
          ))}
        </fieldset>
        <div className="grid max-w-40 gap-1.5">
          <Label htmlFor="rc-days">Valid for (days)</Label>
          <Input placeholder="30" id="rc-days" inputMode="numeric" className="min-h-11" value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
        <Label className="flex min-h-11 items-center gap-3">
          <Switch checked={active} onCheckedChange={(v) => setActive(Boolean(v))} /> Active
        </Label>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

