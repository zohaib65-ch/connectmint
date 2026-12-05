"use client";

// FIN-12 Currencies (enabled list, base read-only) and Exchange rates (ExchangeRateTable + Add rate). Rates are
// decimal strings validated as text and never parsed to floats; rates are never edited, only superseded.

import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { ArrowLeftRightIcon } from "lucide-react";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, TextField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { ComboboxField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ItemContent, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import type { ExchangeRate, FinanceSettings } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { formatInZone } from "@/lib/format/date";
import { createRateAction, updateSettingsAction } from "../../actions";
import { formatRate } from "../../labels";
import { RATE_PATTERN } from "../../schemas";
import { problemText, UnmappedAlert, useIdemKey } from "../dashboard/common";

/** ISO 4217 codes offered in the enabled-currencies picker (any enabled code is always included). */
const ISO_CODES = [
  "AED", "AUD", "BHD", "CAD", "CHF", "CNY", "EGP", "EUR", "GBP", "HKD", "INR", "JOD", "JPY", "KWD", "NZD", "OMR",
  "PKR", "QAR", "SAR", "SGD", "USD", "ZAR",
];

/** 412 and fiscal-year conflicts: refetch and explain above the form. */
function isConflict(p: Problem) {
  return p.status === 412 || p.code === "version_mismatch";
}

// ---------------------------------------------------------------------------------------------------------------

export function CurrenciesPanel({ campId, settings }: { campId: string; settings: FinanceSettings }) {
  const router = useRouter();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const base = settings.baseCurrency;
  const schema = z.object({
    enabledCurrencies: z.array(z.string()).refine((v) => v.includes(base), "The base currency must stay enabled."),
  });
  type V = z.input<typeof schema>;
  const form = useForm<V>({ resolver: zodResolver(schema), defaultValues: { enabledCurrencies: settings.enabledCurrencies } });
  const codes = [...new Set([...ISO_CODES, ...settings.enabledCurrencies])].sort();
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await updateSettingsAction(campId, { enabledCurrencies: v.enabledCurrencies }, settings.version, key);
    if (res.ok) {
      renew();
      toast.add({ title: "Currencies saved", type: "success" });
      router.refresh();
      return;
    }
    const p = res.problem;
    if (p.code === "currency_in_use") {
      const list = (p as { current?: { currencies?: string[] } }).current?.currencies ?? settings.currenciesInUse;
      form.setValue("enabledCurrencies", [...new Set([...v.enabledCurrencies, ...list])]);
      setAlert(`${list.join(", ")} ${list.length === 1 ? "is" : "are"} used by open requests or expenses. Settle them first.`);
      return;
    }
    if (isConflict(p)) {
      setAlert("Someone else changed these settings. The latest values are shown; review and save again.");
      router.refresh();
      return;
    }
    const unmapped = applyServerErrors(form, p);
    setAlert(unmapped.length ? unmapped.join(" ") : problemText(p));
  });
  return (
    <SectionCard title="Currencies">
      <form noValidate onSubmit={submit} className="flex max-w-xl flex-col gap-4">
        <MetaList items={[{ label: "Base currency", value: <span className="font-semibold">{base}</span> }]} />
        <p className="-mt-2 text-sm text-muted-foreground">Set from the camp currency when the year was created.</p>
        <ComboboxField
          name="enabledCurrencies"
          control={form.control}
          label="Enabled currencies"
          multiple
          placeholder="Add a currency"
          options={codes.map((c) => ({ value: c, label: c }))}
          description={settings.currenciesInUse.length ? `In use by open items: ${settings.currenciesInUse.join(", ")}.` : undefined}
        />
        <UnmappedAlert text={alert} />
        <div>
          <SubmitButton className="h-11" pending={form.formState.isSubmitting}>
            Save currencies
          </SubmitButton>
        </div>
      </form>
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------------------------------------------

const rateColumns = (timeZone: string): DataColumn<ExchangeRate>[] => [
  { id: "currency", header: "Currency", cell: (r) => <span className="font-medium">{r.currency}</span> },
  { id: "rate", header: "Rate", cell: (r) => <span className="tabular">{formatRate(r.rate, r.currency, r.baseCurrency)}</span> },
  { id: "effective", header: "Effective from", cell: (r) => formatInZone(r.effectiveOn, "date", "UTC") },
  { id: "source", header: "Source", cell: (r) => <span className="text-muted-foreground">{r.source ?? "Not given"}</span> },
  {
    id: "addedBy",
    header: "Added by",
    cell: (r) => (
      <>
        {r.addedBy.name}
        <span className="block text-xs text-muted-foreground">
          <DateText value={r.addedAt} format="date" timeZone={timeZone} />
        </span>
      </>
    ),
  },
  {
    id: "used",
    header: "Used",
    cell: (r) => (
      <span className="space-x-1">
        {r.used ? <StatusBadge size="sm" status="active" label="Used" /> : null}
        {r.supersededBy ? <StatusBadge size="sm" status="archived" label="Superseded" /> : null}
      </span>
    ),
  },
];

export function RatesPanel({ campId, settings, rates, timeZone, today }: { campId: string; settings: FinanceSettings; rates: ExchangeRate[]; timeZone: string; today: string }) {
  const [adding, setAdding] = useState(false);
  const base = settings.baseCurrency;
  const foreign = settings.enabledCurrencies.filter((c) => c !== base);
  const add = (
    <Button className="h-11" onClick={() => setAdding(true)} disabled={foreign.length === 0}>
      Add rate
    </Button>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Exchange rates</h2>
        {add}
      </div>
      {foreign.length === 0 ? (
        <Alert>
          <AlertDescription>Enable a currency besides {base} on the Currencies tab before adding rates.</AlertDescription>
        </Alert>
      ) : null}
      {rates.length === 0 ? (
        <EmptyState icon={ArrowLeftRightIcon} title="Exchange rates show here" description={`Add a rate for each currency you accept besides ${base}.`} />
      ) : (
        <DataTable
          columns={rateColumns(timeZone)}
          rows={rates}
          getRowId={(r) => r.id}
          caption="Exchange rates"
          mobileRow={(r) => (
            <ItemContent>
              <ItemTitle className="flex w-full items-center justify-between gap-2">
                <span className="tabular">{formatRate(r.rate, r.currency, r.baseCurrency)}</span>
                {r.used ? <StatusBadge size="sm" status="active" label="Used" /> : null}
              </ItemTitle>
              <MetaList
                items={[
                  { label: "Effective from", value: formatInZone(r.effectiveOn, "date", "UTC") },
                  { label: "Added by", value: r.addedBy.name },
                  ...(r.source ? [{ label: "Source", value: r.source }] : []),
                ]}
              />
            </ItemContent>
          )}
        />
      )}
      {adding ? <AddRateDialog campId={campId} base={base} currencies={foreign} today={today} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function AddRateDialog({ campId, base, currencies, today, onClose }: { campId: string; base: string; currencies: string[]; today: string; onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const schema = z.object({
    currency: z.string().refine((v) => currencies.includes(v), `Choose a currency other than ${base}.`),
    rate: z
      .string()
      .trim()
      .regex(/^\d+(\.\d+)?$/, "Enter a rate like 3.6725.")
      .refine((v) => !/\.\d{9,}$/.test(v), "Use up to 8 decimal places.")
      .refine((v) => RATE_PATTERN.test(v), "Enter a rate like 3.6725."),
    effectiveOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date this rate starts."),
    source: z.string().trim().max(120, "Keep the source under 120 characters."),
  });
  type V = z.input<typeof schema>;
  const form = useForm<V>({
    resolver: zodResolver(schema),
    defaultValues: { currency: currencies.length === 1 ? currencies[0]! : "", rate: "", effectiveOn: today, source: "" },
  });
  const pending = form.formState.isSubmitting;
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const res = await createRateAction(campId, { currency: v.currency, rate: v.rate.trim(), effectiveOn: v.effectiveOn, ...(v.source.trim() ? { source: v.source.trim() } : {}) }, key);
    if (res.ok) {
      renew();
      toast.add({ title: "Exchange rate added", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.code === "duplicate") {
      form.setError("effectiveOn", { message: `There's already a ${v.currency} rate from ${formatInZone(v.effectiveOn, "date", "UTC")}. Choose another date.` });
      return;
    }
    const unmapped = applyServerErrors(form, res.problem);
    setAlert(unmapped.length ? unmapped.join(" ") : null);
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title="Add exchange rate"
      description={`How much one unit of the currency is worth in ${base}. A correction is a new rate; rates are never edited.`}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={pending}>
            Add rate
          </SubmitButton>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <SelectField name="currency" control={form.control} label="Currency" options={currencies.map((c) => ({ value: c, label: c }))} placeholder="Choose a currency" />
        <TextField name="rate" control={form.control} label={`Rate in ${base}`} inputMode="decimal" placeholder="3.6725" />
        <DateField name="effectiveOn" control={form.control} label="Effective from" />
        <TextField name="source" control={form.control} label="Source (optional)" placeholder="Central bank" />
        <UnmappedAlert text={alert} />
      </form>
    </ResponsiveDialog>
  );
}
