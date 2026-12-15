"use client";

// M3 Batch 3 household budgets (budgets.view): a monthly budget per category with budget against actual (Chart.js),
// and a spending report by category, property or month with a CSV export. Actuals come from their own records:
// grocery purchases, paid pay lines, maintenance job costs, plus bills added here (utilities and other). The grocery
// Budgets tab keeps its finer budget labels; this is the household-wide view.

import { DownloadIcon, PlusIcon, ReceiptTextIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { DateInput, SelectInput, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey, PlainSelect } from "@/features/home-connect/components/HcClient";
import { fmtDate, fmtMoney } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import type { BudgetCategory, HouseholdBudgetReport, SpendingReport } from "@/lib/api/domains/household-ops/types";
import { addHouseholdExpenseAction, setHouseholdBudgetAction } from "../actions";
import { csvMoney, downloadCsv } from "../csv";
import { budgetCategoryLabel, fromMinor, spendSourceLabel, toMinor } from "../labels";

type Ctx = { householdId: string; slug: string; currency: string; today: string; properties: { id: string; name: string }[] };
export type SpendRange = "month" | "3m" | "6m" | "year";
export type SpendGroup = "category" | "property" | "month";

const monthLong = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));
const monthShort = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));
const rangeLabel: Record<SpendRange, string> = { month: "This month", "3m": "Last 3 months", "6m": "Last 6 months", year: "Last 12 months" };
const groupLabel: Record<SpendGroup, string> = { category: "Category", property: "Property", month: "Month" };

export function HouseholdBudgetsScreen({
  ctx,
  tab,
  report,
  months,
  spending,
  range,
  group,
}: {
  ctx: Ctx;
  tab: "budgets" | "spending";
  report: HouseholdBudgetReport | null;
  months: string[];
  spending: SpendingReport | null;
  range: SpendRange;
  group: SpendGroup;
}) {
  const online = useOnline();
  const base = `/homeconnect/${ctx.slug}/budgets`;
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing budgets as they were when you last loaded them. Changes need a connection." /> : null}
      <NavTabs
        label="Budgets"
        active={tab}
        tabs={[
          { id: "budgets", label: "Budgets", href: base },
          { id: "spending", label: "Spending report", href: `${base}?tab=spending` },
        ]}
      />
      {tab === "budgets" && report ? <BudgetsTab ctx={ctx} report={report} months={months} /> : null}
      {tab === "spending" && spending ? <SpendingTab ctx={ctx} report={spending} range={range} group={group} /> : null}
    </div>
  );
}

// ---- Budgets ------------------------------------------------------------------------------------------------------

function BudgetsTab({ ctx, report, months }: { ctx: Ctx; report: HouseholdBudgetReport; months: string[] }) {
  const online = useOnline();
  const router = useRouter();
  const path = usePathname();
  const [editing, setEditing] = useState<{ category: BudgetCategory; minor: number } | null>(null);
  const budget = report.categories.reduce((n, c) => n + c.budget.amountMinor, 0);
  const actual = report.categories.reduce((n, c) => n + c.actual.amountMinor, 0);
  const m = (minor: number) => fmtMoney({ amountMinor: minor, currency: ctx.currency });
  const anything = budget > 0 || actual > 0;
  return (
    <div className="grid gap-4">
      <div className="w-56">
        <PlainSelect id="hb-month" label="Month" value={report.month} onChange={(v) => router.push(`${path}?month=${v}`)} options={months.map((x) => ({ value: x, label: monthLong(x) }))} />
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Budget this month", value: m(budget) },
          { label: "Spent", value: m(actual) },
          { label: actual > budget ? "Over budget" : "Left to spend", value: m(Math.abs(budget - actual)), warn: actual > budget },
        ].map((x) => (
          <div key={x.label} className="rounded-card border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{x.label}</dt>
            <dd className={x.warn ? "mt-1 text-xl font-semibold tabular text-destructive" : "mt-1 text-xl font-semibold tabular"}>{x.value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Budget against actual"
          description={monthLong(report.month)}
          state={!online ? "offline" : anything ? "ready" : "empty"}
          copy={{ empty: { title: "No budgets or spending yet", description: "Set a budget for a category, or add a bill in the spending report." } }}
        >
          <AppChart
            type="bar"
            labels={report.categories.map((c) => budgetCategoryLabel[c.category])}
            datasets={[
              { label: "Budget", data: report.categories.map((c) => c.budget.amountMinor), colorIndex: 1 },
              { label: "Actual", data: report.categories.map((c) => c.actual.amountMinor), colorIndex: 0 },
            ]}
            format={{ kind: "money", currency: ctx.currency }}
            legend
            ariaLabel={`Budget against actual spending by category for ${monthLong(report.month)}. The table below lists each category.`}
          />
        </ChartCard>
        <ChartCard
          title="The last six months"
          description="Total budget against total spending"
          state={!online ? "offline" : report.history.some((h) => h.actual.amountMinor || h.budget.amountMinor) ? "ready" : "empty"}
          copy={{ empty: { title: "No history yet", description: "Spending shows here month by month." } }}
        >
          <AppChart
            type="line"
            labels={report.history.map((h) => monthShort(h.month))}
            datasets={[
              { label: "Budget", data: report.history.map((h) => h.budget.amountMinor), colorIndex: 1 },
              { label: "Actual", data: report.history.map((h) => h.actual.amountMinor), colorIndex: 0 },
            ]}
            format={{ kind: "money", currency: ctx.currency }}
            legend
            ariaLabel={`Total budget against spending for the six months to ${monthLong(report.month)}.`}
          />
        </ChartCard>
      </div>
      <DataTable
        rows={report.categories}
        getRowId={(c) => c.category}
        caption={`Budgets for ${monthLong(report.month)}`}
        columns={[
          { id: "category", header: "Category", cell: (c) => <span className="font-medium">{budgetCategoryLabel[c.category]}</span> },
          { id: "budget", header: "Monthly budget", align: "end", cell: (c) => <span className="tabular">{c.budget.amountMinor ? fmtMoney(c.budget) : "Not set"}</span> },
          { id: "actual", header: "Actual", align: "end", cell: (c) => <span className="tabular">{fmtMoney(c.actual)}</span> },
          {
            id: "used",
            header: "Used",
            hideOnMobile: true,
            cell: (c) => {
              if (!c.budget.amountMinor) return <span className="text-muted-foreground">—</span>;
              const pct = Math.round((c.actual.amountMinor / c.budget.amountMinor) * 100);
              return (
                <span className="flex min-w-40 items-center gap-2">
                  <Progress value={Math.min(100, pct)} aria-label={`${budgetCategoryLabel[c.category]}: ${pct}% used`} className="h-2" />
                  <span className={pct > 100 ? "tabular font-medium text-destructive" : "tabular"}>{pct}%</span>
                </span>
              );
            },
          },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (c) => (
              <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setEditing({ category: c.category, minor: c.budget.amountMinor })}>
                {c.budget.amountMinor ? "Change" : "Set budget"}
              </Button>
            ),
          },
        ]}
        footer={{ category: <span className="font-medium">Total</span>, budget: <span className="tabular">{m(budget)}</span>, actual: <span className="font-semibold tabular">{m(actual)}</span> }}
      />
      <p className="text-sm text-muted-foreground">Groceries come from shopping lists, staff pay from payments recorded in Payroll, and maintenance from job costs. Add bills like electricity in the spending report.</p>
      {editing ? <BudgetDialog ctx={ctx} initial={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function BudgetDialog({ ctx, initial, onClose }: { ctx: Ctx; initial: { category: BudgetCategory; minor: number }; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [amount, setAmount] = useState(fromMinor(initial.minor || undefined));
  const [local, setLocal] = useState<string | null>(null);
  const submit = async () => {
    const minor = amount.trim() === "" ? 0 : toMinor(amount);
    if (minor === null) {
      setLocal("Enter an amount of zero or more.");
      return;
    }
    setLocal(null);
    const r = await run(() => setHouseholdBudgetAction(ctx.householdId, initial.category, minor), { success: minor ? "Budget saved" : "Budget removed" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${budgetCategoryLabel[initial.category]} budget`}
      description="A monthly amount for this category. Leave it empty or 0 to remove the budget."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Save budget
        </SubmitButton>
      }
    >
      <TextInput id="hb-amount" label={`Monthly amount (${ctx.currency})`} type="number" value={amount} onChange={setAmount} error={local ?? errors.amountMinor} />
    </ResponsiveDialog>
  );
}

// ---- Spending report ----------------------------------------------------------------------------------------------

function SpendingTab({ ctx, report, range, group }: { ctx: Ctx; report: SpendingReport; range: SpendRange; group: SpendGroup }) {
  const online = useOnline();
  const router = useRouter();
  const path = usePathname();
  const [adding, setAdding] = useState(false);
  const [category, setCategory] = useState<BudgetCategory | "all">("all");
  const go = (next: { range?: SpendRange; group?: SpendGroup }) => router.push(`${path}?tab=spending&range=${next.range ?? range}&group=${next.group ?? group}`);
  const groups =
    group === "category"
      ? report.byCategory.map((c) => ({ label: budgetCategoryLabel[c.category], amount: c.amount }))
      : group === "property"
        ? report.byProperty.map((p) => ({ label: p.property?.name ?? "Whole household", amount: p.amount }))
        : report.byMonth.map((m) => ({ label: monthShort(m.month), amount: m.amount }));
  const rows = category === "all" ? report.entries : report.entries.filter((e) => e.category === category);
  const exportCsv = () =>
    downloadCsv(
      `household-spending-${report.from}-to-${report.to}.csv`,
      ["Date", "Category", "Property", "Description", "Amount", "Currency", "Source"],
      rows.map((e) => [e.date, budgetCategoryLabel[e.category], e.property?.name ?? "", e.description, csvMoney(e.amount), e.amount.currency, spendSourceLabel[e.source]]),
    );
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <div className="w-48">
            <PlainSelect id="sp-range" label="Dates" value={range} onChange={(v) => go({ range: v as SpendRange })} options={Object.entries(rangeLabel).map(([value, label]) => ({ value, label }))} />
          </div>
          <div className="w-44">
            <PlainSelect id="sp-group" label="Group by" value={group} onChange={(v) => go({ group: v as SpendGroup })} options={Object.entries(groupLabel).map(([value, label]) => ({ value, label }))} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!rows.length} onClick={exportCsv}>
            <DownloadIcon aria-hidden /> Export CSV
          </Button>
          <Button disabled={!online} onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden /> Add a bill
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {fmtDate(report.from)} to {fmtDate(report.to)} · {fmtMoney(report.total)} in total
      </p>
      <ChartCard
        title={`Spending by ${groupLabel[group].toLowerCase()}`}
        state={!online ? "offline" : report.entries.length ? "ready" : "empty"}
        copy={{ empty: { title: "No spending in these dates", description: "Choose a longer range, or add a bill." } }}
      >
        <AppChart
          type="bar"
          horizontal={group !== "month"}
          labels={groups.map((g) => g.label)}
          datasets={[{ label: "Spent", data: groups.map((g) => g.amount.amountMinor), colorIndex: 0 }]}
          format={{ kind: "money", currency: ctx.currency }}
          ariaLabel={`Household spending by ${groupLabel[group].toLowerCase()} from ${report.from} to ${report.to}. The table below lists every entry.`}
        />
      </ChartCard>
      <div className="w-56">
        <PlainSelect id="sp-cat" label="Show" value={category} onChange={(v) => setCategory(v as BudgetCategory | "all")} options={[{ value: "all", label: "All categories" }, ...report.byCategory.map((c) => ({ value: c.category, label: budgetCategoryLabel[c.category] }))]} />
      </div>
      <DataTable
        rows={rows}
        getRowId={(e) => e.id}
        sortMode="client"
        sort="-date"
        caption="Spending"
        empty={<EmptyState icon={ReceiptTextIcon} title="Nothing spent here" description="Grocery lists, payments, maintenance costs and bills show here." className="border-0" />}
        columns={[
          { id: "date", header: "Date", sortable: true, sortValue: (e) => e.date, cell: (e) => fmtDate(e.date) },
          { id: "description", header: "What", cell: (e) => <span className="font-medium">{e.description}</span> },
          { id: "category", header: "Category", sortable: true, sortValue: (e) => e.category, cell: (e) => budgetCategoryLabel[e.category] },
          { id: "property", header: "Property", hideOnMobile: true, cell: (e) => e.property?.name ?? "Whole household" },
          { id: "source", header: "From", hideOnMobile: true, cell: (e) => spendSourceLabel[e.source] },
          { id: "amount", header: "Amount", align: "end", sortable: true, sortValue: (e) => e.amount.amountMinor, cell: (e) => <span className="tabular">{fmtMoney(e.amount)}</span> },
        ]}
        footer={{ description: <span className="font-medium">Total</span>, amount: <span className="font-semibold tabular">{fmtMoney({ amountMinor: rows.reduce((n, e) => n + e.amount.amountMinor, 0), currency: ctx.currency })}</span> }}
      />
      {adding ? <ExpenseDialog ctx={ctx} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function ExpenseDialog({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [category, setCategory] = useState<"utilities" | "other">("utilities");
  const [date, setDate] = useState(ctx.today);
  const [description, setDescription] = useState("");
  const [propertyId, setPropertyId] = useState(ctx.properties[0]?.id ?? "none");
  const [amount, setAmount] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const submit = async () => {
    const minor = toMinor(amount);
    if (!minor) {
      setLocal("Enter an amount above zero.");
      return;
    }
    setLocal(null);
    const r = await run(() => addHouseholdExpenseAction(ctx.householdId, { category, date, description, propertyId: propertyId === "none" ? undefined : propertyId, amountMinor: minor }, key), { success: "Bill added" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add a bill"
      description="Utilities and other household costs. Groceries, staff pay and maintenance are added from their own records."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Add bill
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectInput id="ex-cat" label="Category" value={category} onChange={(v) => setCategory(v as "utilities" | "other")} options={[{ value: "utilities", label: "Utilities" }, { value: "other", label: "Other" }]} error={errors.category} />
        <DateInput id="ex-date" label="Date" value={date} onChange={setDate} error={errors.date} />
        <div className="sm:col-span-2">
          <TextInput id="ex-desc" label="What it was for" value={description} onChange={setDescription} maxLength={80} error={errors.description} placeholder="For example, Electricity" />
        </div>
        <SelectInput id="ex-prop" label="Property" value={propertyId} onChange={setPropertyId} options={[{ value: "none", label: "Whole household" }, ...ctx.properties.map((p) => ({ value: p.id, label: p.name }))]} error={errors.propertyId} />
        <TextInput id="ex-amount" label={`Amount (${ctx.currency})`} type="number" value={amount} onChange={setAmount} error={local ?? errors.amountMinor} />
      </div>
    </ResponsiveDialog>
  );
}

