"use client";

import { UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { adminAction } from "@/features/admin/actions";
import { DateInput, SelectInput, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import type { AppointInput, MyDelegation } from "@/lib/api/domains/delegations/types";
import { functionLabels, type FunctionKey } from "@/lib/permissions/delegation-keys";
import { formatMoney, parseMoneyInput } from "@/lib/format/money";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * COO-02: a coordinator appoints an assistant under their own delegation, only when it allows assistants. Only tools
 * and spending the coordinator holds can be granted; the service answers 403 out_of_scope for anything else.
 */
export function AppointAssistant({ campId, d }: { campId: string; d: MyDelegation }) {
  const { run, pending, online, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string; house?: string }[] | null>(null);
  const grantable = d.keys.filter((k) => k !== "assistants.assign");
  const blank = {
    personId: "",
    keys: grantable.filter((k) => k !== "finance.request") as FunctionKey[],
    limit: "",
    startsOn: today(),
    expiresOn: "",
  };
  const [v, setV] = useState(blank);
  const currency = d.limit?.currency ?? "EUR";
  const spends = v.keys.includes("finance.request");

  const start = async () => {
    const list = await run(() => adminAction("assistantCandidates", campId, d.id), { refresh: false });
    if (!list) return;
    setPeople(list);
    setV(blank);
    setOpen(true);
  };

  const submit = async () => {
    const limitMinor = spends && v.limit ? (parseMoneyInput(v.limit, currency) ?? undefined) : undefined;
    const input: AppointInput = {
      personId: v.personId,
      area: d.area,
      customName: d.customName,
      committeeId: d.committee?.id,
      mode: "custom",
      keys: v.keys,
      limitMinor,
      startsOn: v.startsOn,
      expiresOn: v.expiresOn || d.expiresAt?.slice(0, 10) || undefined,
      allowAssistants: false,
      parentId: d.id,
    };
    if (await run(() => adminAction("appointDelegation", campId, input), { success: "Assistant appointed" })) setOpen(false);
  };

  return (
    <>
      <Button variant="outline" onClick={start} disabled={pending || !online}>
        <UserPlusIcon aria-hidden />
        Appoint an assistant
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => !o && !pending && setOpen(false)}
        title="Appoint an assistant"
        description={`They get only the tools you choose from your ${d.areaLabel} delegation, and lose them if yours ends.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={pending || !online || !v.personId || !v.keys.length}>
              Appoint
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {people && people.length ? (
            <SelectInput
              id="as-person"
              label="Resident"
              value={v.personId}
              onChange={(p) => setV({ ...v, personId: p })}
              options={people.map((p) => ({ value: p.id, label: p.house ? `${p.name} · House ${p.house}` : p.name }))}
              error={errors.personId}
            />
          ) : (
            <p className="text-sm text-muted-foreground">No other residents can be appointed right now.</p>
          )}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Tools</legend>
            {grantable.map((k: FunctionKey) => (
              <div key={k} className="flex items-center gap-2">
                <Checkbox
                  id={`as-${k}`}
                  checked={v.keys.includes(k)}
                  onCheckedChange={(c) => setV({ ...v, keys: c ? [...v.keys, k] : v.keys.filter((x) => x !== k) })}
                />
                <Label htmlFor={`as-${k}`} className="font-normal">
                  {functionLabels[k].label}
                </Label>
              </div>
            ))}
            {errors.keys ? <p className="text-[13px] text-destructive">{errors.keys}</p> : null}
          </fieldset>
          {spends ? (
            <TextInput
              id="as-limit"
              type="number"
              label={`Spending limit (${currency})`}
              description={d.limit ? `Up to your own limit of ${formatMoney(d.limit)}.` : undefined}
              value={v.limit}
              onChange={(x) => setV({ ...v, limit: x })}
              error={errors.limitMinor}
            />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <DateInput
              id="as-start"
              label="Starts"
              value={v.startsOn}
              onChange={(x) => setV({ ...v, startsOn: x })}
              error={errors.startsOn}
            />
            <DateInput
              id="as-end"
              label="Ends (optional)"
              value={v.expiresOn}
              onChange={(x) => setV({ ...v, expiresOn: x })}
              error={errors.expiresOn}
            />
          </div>
        </div>
      </ResponsiveDialog>
    </>
  );
}
