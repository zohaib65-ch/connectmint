"use client";

// FIN-07 Expenses and commitments: fiscal year, tabs, filters, table with server totals, Add expense (FIN/ADM)
// and the read-only summary dialog committee leads get instead of FIN-08 (opened by ?expense=).

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileSearchIcon, PlusIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { DatePicker } from "@/components/forms/fields-advanced";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { MetaLine } from "@/components/shared/display/MetaLine";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Allocation, Expense, ExpensePage, ExpenseSummary, FiscalYear } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { expenseSourceLabels, expenseStatusBadge, paymentMethodLabels } from "../../labels";
import { CurrencyAmount } from "../CShared";
import { FiscalYearSelect } from "../dashboard/common";
import { AddExpenseDialog } from "./AddExpenseDialog";

export type ExpenseTab = "open" | "paid" | "cancelled" | "all";

export type ExpensesCtx = {
  campId: string;
  base: string;
  full: boolean;
  timeZone: string;
  currencies: string[];
  baseCurrency: string;
};

type Opt = { value: string; label: string };

function FilterSelect({ id, label, options, value, onChange }: { id: string; label: string; options: Opt[]; value: string; onChange: (v: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select items={options} value={value || null} onValueChange={(v) => onChange((v as string | null) ?? "")}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Any" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function ExpenseHeaderActions({
  ctx,
  committees,
  allocations,
  year,
}: {
  ctx: ExpensesCtx;
  committees: Opt[];
  allocations: Allocation[];
  year: FiscalYear | undefined;
}) {
  const [adding, setAdding] = useState(false);
  const closed = !year || year.status === "closed";
  const statuses = Object.entries(expenseStatusBadge).map(([value, b]) => ({ value, label: b.label }));
  return (
    <span className="flex flex-wrap gap-2">
      <FilterSheet keys={["q", "committee", "source", "status", "currency", "from", "to"]} description="Narrow the expenses list.">
        {(d, set) => (
          <>
            <Field>
              <FieldLabel htmlFor="exp-q">Reference, description or vendor</FieldLabel>
              <Input placeholder="Search expenses" id="exp-q" value={d.q ?? ""} onChange={(e) => set("q", e.target.value)} />
            </Field>
            <FilterSelect id="exp-committee" label="Committee" options={committees} value={d.committee ?? ""} onChange={(v) => set("committee", v)} />
            <FilterSelect
              id="exp-source"
              label="Source"
              options={Object.entries(expenseSourceLabels).map(([value, label]) => ({ value, label }))}
              value={d.source ?? ""}
              onChange={(v) => set("source", v)}
            />
            <FilterSelect id="exp-status" label="Status" options={statuses} value={d.status ?? ""} onChange={(v) => set("status", v)} />
            <FilterSelect
              id="exp-currency"
              label="Currency"
              options={ctx.currencies.map((c) => ({ value: c, label: c }))}
              value={d.currency ?? ""}
              onChange={(v) => set("currency", v)}
            />
            <Field>
              <FieldLabel htmlFor="exp-from">From</FieldLabel>
              <DatePicker id="exp-from" value={d.from} onChange={(v) => set("from", v)} clearable />
            </Field>
            <Field data-invalid={Boolean(d.from && d.to && d.to < d.from)}>
              <FieldLabel htmlFor="exp-to">To</FieldLabel>
              <DatePicker id="exp-to" value={d.to} onChange={(v) => set("to", v)} clearable invalid={Boolean(d.from && d.to && d.to < d.from)} />
              {d.from && d.to && d.to < d.from ? <p className="text-sm text-destructive">The end date must be on or after the start date.</p> : null}
            </Field>
          </>
        )}
      </FilterSheet>
      {ctx.full ? (
        closed ? (
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} />}>
              <Button className="h-11" disabled>
                <PlusIcon aria-hidden /> Add expense
              </Button>
            </TooltipTrigger>
            <TooltipContent>{year ? `${year.name} is closed. Record this in the current year.` : "There is no open fiscal year."}</TooltipContent>
          </Tooltip>
        ) : (
          <Button className="h-11" onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden /> Add expense
          </Button>
        )
      ) : null}
      {adding && year ? (
        <AddExpenseDialog
          campId={ctx.campId}
          allocations={allocations.filter((a) => a.fiscalYearId === year.id)}
          currencies={ctx.currencies}
          baseCurrency={ctx.baseCurrency}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </span>
  );
}

export function ExpenseFilters({ ctx, years, yearId, tab }: { ctx: ExpensesCtx; years: FiscalYear[]; yearId: string; tab: ExpenseTab }) {
  const params = useSearchParams();
  const tabs: { id: ExpenseTab; label: string }[] = [
    { id: "open", label: "Open" },
    { id: "paid", label: "Paid" },
    { id: "cancelled", label: "Cancelled" },
    { id: "all", label: "All" },
  ];
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <FiscalYearSelect years={years} value={yearId} />
      <NavTabs
        label="Expense status"
        active={tab}
        scroll={false}
        tabs={tabs.map((t) => ({ ...t, href: hrefWith(`${ctx.base}/finance/expenses`, params, { tab: t.id, page: null, status: null }) }))}
      />
    </div>
  );
}

const statusBadge = (e: ExpenseSummary) => <StatusBadge {...expenseStatusBadge[e.status]} size="sm" />;

export function ExpenseTable({
  ctx,
  page,
  pageNumber,
  pageSize,
  filtered,
  yearName,
}: {
  ctx: ExpensesCtx;
  page: ExpensePage;
  pageNumber: number;
  pageSize: number;
  filtered: boolean;
  yearName: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const href = (e: ExpenseSummary) => (ctx.full ? `${ctx.base}/finance/expenses/${e.id}` : hrefWith(pathname, params, { expense: e.id }));
  const columns: DataColumn<ExpenseSummary>[] = [
    {
      id: "reference",
      header: "Reference",
      cell: (e) => (
        <Link href={href(e)} scroll={false} className="font-medium tabular underline-offset-2 hover:underline">
          {e.reference}
        </Link>
      ),
    },
    { id: "description", header: "Description", cell: (e) => e.description },
    { id: "committee", header: "Committee", cell: (e) => e.committee.name },
    { id: "source", header: "Source", cell: (e) => expenseSourceLabels[e.source.type] },
    { id: "vendor", header: "Vendor", cell: (e) => e.vendor },
    { id: "committed", header: "Committed", align: "end", cell: (e) => <CurrencyAmount value={e.committed} base={e.baseAmounts.committed} rate={e.rate} /> },
    { id: "paid", header: "Paid", align: "end", cell: (e) => <MoneyText value={e.paid} /> },
    { id: "outstanding", header: "Outstanding", align: "end", cell: (e) => <MoneyText value={e.outstanding} emphasis /> },
    { id: "status", header: "Status", cell: statusBadge },
  ];
  const empty = filtered ? (
    <EmptyState
      icon={FileSearchIcon}
      title="No expenses match"
      description="No expenses match these filters."
      action={
        <ButtonLink variant="outline" href={`${ctx.base}/finance/expenses?tab=all`}>
          Clear filters
        </ButtonLink>
      }
    />
  ) : (
    <EmptyState icon={WalletIcon} title="No expenses yet" description={`Expenses and commitments show here. Nothing has been committed in ${yearName} yet.`} />
  );
  return (
    <div className="flex flex-col gap-4">
      <DataTable
        caption="Expenses and commitments"
        columns={columns}
        rows={page.items}
        getRowId={(e) => e.id}
        page={pageNumber}
        pageSize={pageSize}
        total={page.total}
        empty={empty}
        mobileRow={(e) => (
          <>
            <ItemContent className="min-w-0">
              <ItemTitle>
                <Link href={href(e)} scroll={false} className="truncate">
                  {e.description}
                </Link>
              </ItemTitle>
              <ItemDescription>
                <MetaLine>
                  <span className="tabular">{e.reference}</span>
                  {e.committee.name}
                </MetaLine>
              </ItemDescription>
              {statusBadge(e)}
            </ItemContent>
            <ItemActions className="flex-col items-end gap-0 text-right">
              <MoneyText value={e.outstanding} emphasis />
              <span className="text-xs text-muted-foreground">outstanding</span>
            </ItemActions>
          </>
        )}
      />
      {page.items.length ? (
        <dl aria-label="Totals in base currency" className="grid grid-cols-3 gap-3 rounded-card border bg-card p-4 shadow-card">
          {(
            [
              ["Committed", page.totals.committed],
              ["Paid", page.totals.paid],
              ["Outstanding", page.totals.outstanding],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-[13px] text-muted-foreground">{label}</dt>
              <dd className="font-medium">
                <MoneyText value={value} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

type Summary = { ok: true; expense: Expense } | { ok: false; problem: Problem };

/** CCH: read-only summary and payments (FIN-08 is FIN/ADM only). */
export function ExpenseSummaryDialog({ ctx, summary }: { ctx: ExpensesCtx; summary: Summary | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  if (!summary) return null;
  const close = () => router.push(hrefWith(pathname, params, { expense: null }), { scroll: false });
  const e = summary.ok ? summary.expense : null;
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && close()} title={e ? `${e.reference} ${e.description}` : "Expense"}>
      {e ? (
        <div className="flex flex-col gap-4 pb-2">
          {statusBadge(e)}
          <MetaList
            items={[
              { label: "Committee", value: e.committee.name },
              { label: "Budget line", value: e.allocation.name },
              { label: "Vendor", value: e.vendor },
              { label: "Source", value: expenseSourceLabels[e.source.type] },
              { label: "Committed", value: <CurrencyAmount value={e.committed} base={e.baseAmounts.committed} rate={e.rate} /> },
              { label: "Paid", value: <MoneyText value={e.paid} /> },
              { label: "Refunded", value: <MoneyText value={e.refunded} /> },
              { label: "Outstanding", value: <MoneyText value={e.outstanding} emphasis /> },
            ]}
          />
          <section aria-labelledby="ro-payments" className="flex flex-col gap-2">
            <h3 id="ro-payments" className="font-medium">
              Payments
            </h3>
            {e.payments.length === 0 ? <p className="text-sm text-muted-foreground">Payments show here. Nothing has been paid yet.</p> : null}
            <ul className="divide-y rounded-card border">
              {e.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <MetaLine>
                    <DateText value={p.paidOn} format="date" timeZone="UTC" />
                    {paymentMethodLabels[p.method]}
                  </MetaLine>
                  <span className="flex items-center gap-2">
                    {p.reversed ? <StatusBadge status="cancelled" label="Reversed" size="sm" /> : null}
                    <MoneyText value={p.amount} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : summary.ok ? null : summary.problem.status === 403 || summary.problem.status === 404 ? (
        <PermissionDenied reason="Committee leads see their own committee's expenses." backHref={`${ctx.base}/finance/expenses`} backLabel="Back to expenses" />
      ) : (
        <ErrorState title="We couldn't load this expense. Try again." requestId={summary.problem.requestId} onRetry={() => router.refresh()} />
      )}
    </ResponsiveDialog>
  );
}
