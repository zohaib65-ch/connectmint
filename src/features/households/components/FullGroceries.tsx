"use client";

// M3 Batch 2 groceries for a standalone household, beside the shared Grocery Manager: grocery budgets (budget against
// spent, Chart.js and a DataTable) and recurring orders (repeat a shop on a schedule; "Add to list now" puts its items
// on the approved list for the next shopping list).

import { zodResolver } from "@hookform/resolvers/zod";
import { PauseIcon, PencilIcon, PlayIcon, PlusIcon, RepeatIcon, ShoppingCartIcon, Trash2Icon, WalletIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextField } from "@/components/forms/fields";
import { DateField, MoneyField } from "@/components/forms/fields-advanced";
import { PersonField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable } from "@/components/shared/data/DataTable";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { useOnline } from "@/hooks/use-online";
import type { GroceryBudgetReport, GroceryCategory, GroceryUnit, HcPerson, RecurringOrder, Weekday } from "@/lib/api/domains/home-connect/types";
import { runRecurringOrderAction, saveRecurringOrderAction, setGroceryBudgetAction, setRecurringOrderActiveAction } from "@/features/home-connect/actions";
import { assignablePeople } from "@/features/home-connect/components/TaskForm";
import { newKey, PlainSelect, useHcAction } from "@/features/home-connect/components/HcClient";
import { categoryLabel, fmtDate, fmtMoney, unitLabel } from "@/features/home-connect/labels";

type Ctx = { campId: string; currency: string; manager: boolean; today: string };

const monthName = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));
const monthLong = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));

// ---- Budgets ----------------------------------------------------------------------------------------------------

export function BudgetsTab({ ctx, report, months }: { ctx: Ctx; report: GroceryBudgetReport; months: string[] }) {
  const online = useOnline();
  const router = useRouter();
  const path = usePathname();
  const [editing, setEditing] = useState<{ label: string; amountMinor: number | null } | null>(null);
  const budget = report.budgets.reduce((n, b) => n + b.budget.amountMinor, 0);
  const spent = report.budgets.reduce((n, b) => n + b.spent.amountMinor, 0) + report.unbudgetedSpent.amountMinor;
  const money = (amountMinor: number) => fmtMoney({ amountMinor, currency: ctx.currency });
  const hasHistory = report.history.some((h) => h.spent.amountMinor > 0 || h.budget.amountMinor > 0);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-56">
          <PlainSelect id="budget-month" label="Month" value={report.month} onChange={(v) => router.push(`${path}?tab=budgets&month=${v}`)} options={months.map((m) => ({ value: m, label: monthLong(m) }))} />
        </div>
        {ctx.manager ? (
          <Button className="min-h-11" disabled={!online} onClick={() => setEditing({ label: "", amountMinor: null })}>
            <PlusIcon aria-hidden /> Add budget
          </Button>
        ) : null}
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Budget this month", value: money(budget) },
          { label: "Spent", value: money(spent) },
          { label: spent > budget ? "Over budget" : "Left to spend", value: money(Math.abs(budget - spent)), warn: spent > budget },
        ].map((x) => (
          <div key={x.label} className="rounded-card border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{x.label}</dt>
            <dd className={x.warn ? "mt-1 text-xl font-semibold tabular text-destructive" : "mt-1 text-xl font-semibold tabular"}>{x.value}</dd>
          </div>
        ))}
      </dl>
      <ChartCard
        title="Budget against spent"
        description="This month and the five before it"
        state={!online ? "offline" : hasHistory ? "ready" : "empty"}
        copy={{ empty: { title: "No grocery spending yet", description: "Reconciled shopping lists count towards your budgets." } }}
      >
        <AppChart
          type="bar"
          labels={report.history.map((h) => monthName(h.month))}
          datasets={[
            { label: "Budget", data: report.history.map((h) => h.budget.amountMinor), colorIndex: 1 },
            { label: "Spent", data: report.history.map((h) => h.spent.amountMinor), colorIndex: 0 },
          ]}
          format={{ kind: "money", currency: ctx.currency }}
          legend
          ariaLabel={`Grocery budget against spending for the six months to ${monthLong(report.month)}. The table below lists each budget.`}
        />
      </ChartCard>
      <DataTable
        rows={report.budgets}
        getRowId={(b) => b.label}
        empty={<EmptyState icon={WalletIcon} title="No budgets yet" description="Add a monthly budget, like Weekly groceries. Items with that budget label count towards it." className="border-0" />}
        columns={[
          { id: "label", header: "Budget", cell: (b) => <span className="font-medium">{b.label}</span> },
          { id: "budget", header: "Monthly budget", align: "end", cell: (b) => <span className="tabular">{fmtMoney(b.budget)}</span> },
          { id: "spent", header: "Spent", align: "end", cell: (b) => <span className="tabular">{fmtMoney(b.spent)}</span> },
          {
            id: "used",
            header: "Used",
            hideOnMobile: true,
            cell: (b) => {
              const pct = b.budget.amountMinor ? Math.round((b.spent.amountMinor / b.budget.amountMinor) * 100) : 0;
              return (
                <span className="flex min-w-40 items-center gap-2">
                  <Progress value={Math.min(100, pct)} aria-label={`${b.label}: ${pct}% used`} className="h-2" />
                  <span className={pct > 100 ? "tabular font-medium text-destructive" : "tabular"}>{pct}%</span>
                </span>
              );
            },
          },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (b) =>
              ctx.manager ? (
                <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setEditing({ label: b.label, amountMinor: b.budget.amountMinor })}>
                  Change
                </Button>
              ) : null,
          },
        ]}
      />
      {report.unbudgetedSpent.amountMinor ? <p className="text-sm text-muted-foreground">Also spent without a budget label: {fmtMoney(report.unbudgetedSpent)}.</p> : null}
      {editing ? <BudgetDialog ctx={ctx} initial={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

const budgetSchema = z.object({ label: z.string().trim().min(1, "Enter a name, like Weekly groceries.").max(40), amount: z.number().int().min(0, "Enter zero or more.").nullable() });

function BudgetDialog({ ctx, initial, onClose }: { ctx: Ctx; initial: { label: string; amountMinor: number | null }; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const editing = Boolean(initial.label);
  const form = useForm<z.infer<typeof budgetSchema>>({ resolver: zodResolver(budgetSchema), defaultValues: { label: initial.label, amount: initial.amountMinor } });
  const save = form.handleSubmit(async (v) => {
    if (v.amount === null) {
      form.setError("amount", { message: "Enter an amount." });
      return;
    }
    const r = await exec("budget", () => setGroceryBudgetAction({ campId: ctx.campId, label: v.label, amountMinor: v.amount ?? 0 }), {
      success: v.amount === 0 ? "Budget removed" : "Budget saved",
      onProblem: (p) => {
        for (const e of p.errors ?? []) form.setError(e.field === "amountMinor" ? "amount" : "label", { message: e.message });
        return Boolean(p.errors?.length);
      },
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? `Change ${initial.label}` : "Add a budget"}
      description="A monthly amount. Grocery items with this budget label count towards it. Set it to 0 to remove it."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hh-budget" pending={busy === "budget"} className="min-h-11">
            Save budget
          </SubmitButton>
        </>
      }
    >
      <form id="hh-budget" noValidate onSubmit={save} className="grid gap-4 py-2">
        {editing ? null : <TextField control={form.control} name="label" label="Budget name" placeholder="For example, Weekly groceries" />}
        <MoneyField control={form.control} name="amount" label="Monthly amount" currency={ctx.currency} />
      </form>
    </ResponsiveDialog>
  );
}

// ---- Recurring orders -------------------------------------------------------------------------------------------

const everyLabel: Record<RecurringOrder["every"], string> = { week: "Every week", two_weeks: "Every 2 weeks", month: "Every month" };
const weekdayLabel: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export function RecurringOrdersTab({ ctx, orders, people, budgetLabels }: { ctx: Ctx; orders: RecurringOrder[]; people: HcPerson[]; budgetLabels: string[] }) {
  const online = useOnline();
  const { exec, busy } = useHcAction();
  const [editing, setEditing] = useState<RecurringOrder | "new" | null>(null);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">Repeat a shop on a schedule. On the day, its items go on the approved list so you can make a shopping list and assign a shopper.</p>
        {ctx.manager ? (
          <Button className="min-h-11" disabled={!online} onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden /> New recurring order
          </Button>
        ) : null}
      </div>
      {orders.length ? (
        <ItemGroup className="gap-2">
          {orders.map((o) => (
            <Item key={o.id} variant="outline" className="flex-wrap">
              <ItemContent>
                <ItemTitle>
                  {o.title}
                  <StatusBadge status={o.active ? "active" : "draft"} label={o.active ? "Active" : "Paused"} size="sm" />
                </ItemTitle>
                <ItemDescription>
                  {everyLabel[o.every]}
                  {o.weekday ? ` on ${weekdayLabel[o.weekday]}` : ""} · {o.items.length} {o.items.length === 1 ? "item" : "items"} · about {fmtMoney(o.estimatedTotal)}
                  {o.store ? ` · ${o.store}` : ""} · shopper {o.shopper.name}
                </ItemDescription>
                <ItemDescription>
                  {o.active ? `Next on ${fmtDate(o.nextDate, "weekday")}` : "Paused"}
                  {o.lastRunOn ? ` · last added ${fmtDate(o.lastRunOn, "dayMonth")}` : ""}
                </ItemDescription>
              </ItemContent>
              {ctx.manager ? (
                <ItemActions className="flex-wrap">
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-11"
                    disabled={!online || !o.active || busy !== null}
                    title={!o.active ? "Resume the order first." : undefined}
                    onClick={() =>
                      void exec(`run:${o.id}`, () => runRecurringOrderAction({ campId: ctx.campId, key: newKey(), orderId: o.id }), {
                        success: (d: { added: number }) => (d.added ? `${d.added} ${d.added === 1 ? "item" : "items"} added to the approved list` : "Everything is already on the list"),
                      })
                    }
                  >
                    <ShoppingCartIcon aria-hidden /> Add to list now
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="min-h-11"
                    disabled={!online || busy !== null}
                    onClick={() => void exec(`pause:${o.id}`, () => setRecurringOrderActiveAction({ campId: ctx.campId, orderId: o.id, version: o.version, active: !o.active }), { success: o.active ? "Order paused" : "Order resumed" })}
                  >
                    {o.active ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
                    {o.active ? "Pause" : "Resume"}
                  </Button>
                  <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setEditing(o)} aria-label={`Edit ${o.title}`}>
                    <PencilIcon aria-hidden /> Edit
                  </Button>
                </ItemActions>
              ) : null}
            </Item>
          ))}
        </ItemGroup>
      ) : (
        <EmptyState icon={RepeatIcon} title="No recurring orders" description="Set up the shop you do every week or month, like milk, bread and eggs." />
      )}
      {editing ? <OrderDialog ctx={ctx} order={editing === "new" ? undefined : editing} people={people} budgetLabels={budgetLabels} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

const UNITS = Object.keys(unitLabel) as GroceryUnit[];
const CATEGORIES = Object.keys(categoryLabel) as GroceryCategory[];
const orderSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a name.").max(60),
    store: z.string().max(60),
    every: z.enum(["week", "two_weeks", "month"]),
    weekday: z.string(),
    nextDate: z.string().min(1, "Choose the first date."),
    shopperId: z.string().min(1, "Choose who shops."),
    items: z
      .array(
        z.object({
          name: z.string().trim().min(1, "Enter the item.").max(80),
          quantity: z.string().refine((v) => Number(v) > 0 && Number(v) <= 9999, "Enter a quantity."),
          unit: z.enum(UNITS as [GroceryUnit, ...GroceryUnit[]]),
          category: z.enum(CATEGORIES as [GroceryCategory, ...GroceryCategory[]]),
          budgetLabel: z.string(),
          cost: z.number().int().min(0).nullable(),
        }),
      )
      .min(1, "Add at least one item."),
  })
  .superRefine((v, c) => {
    if (v.every !== "month" && !v.weekday) c.addIssue({ code: "custom", path: ["weekday"], message: "Choose the day." });
  });
type OrderValues = z.infer<typeof orderSchema>;

function OrderDialog({ ctx, order, people, budgetLabels, onClose }: { ctx: Ctx; order?: RecurringOrder; people: HcPerson[]; budgetLabels: string[]; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<OrderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      title: order?.title ?? "",
      store: order?.store ?? "",
      every: order?.every ?? "week",
      weekday: order?.weekday ?? "mon",
      nextDate: order?.nextDate ?? ctx.today,
      shopperId: order?.shopper.id ?? "",
      items: order?.items.map((i) => ({ name: i.name, quantity: String(i.quantity), unit: i.unit, category: i.category, budgetLabel: i.budgetLabel ?? "", cost: i.estimatedCost?.amountMinor ?? null })) ?? [
        { name: "", quantity: "1", unit: "each", category: "pantry", budgetLabel: budgetLabels[0] ?? "", cost: null },
      ],
    },
  });
  const items = useFieldArray({ control: form.control, name: "items" });
  const every = useWatch({ control: form.control, name: "every" });
  const save = form.handleSubmit(async (v) => {
    const body = {
      title: v.title,
      store: v.store || undefined,
      every: v.every,
      weekday: v.every === "month" ? undefined : v.weekday,
      nextDate: v.nextDate,
      shopperId: v.shopperId,
      items: v.items.map((i) => ({ name: i.name, quantity: Number(i.quantity), unit: i.unit, category: i.category, budgetLabel: i.budgetLabel || undefined, estimatedMinor: i.cost ?? undefined })),
    };
    const r = await exec("order", () => saveRecurringOrderAction({ campId: ctx.campId, key, orderId: order?.id ?? null, version: order?.version ?? null, order: body }), {
      success: order ? "Recurring order saved" : "Recurring order set up",
      onProblem: (p) => {
        for (const e of p.errors ?? []) {
          const f = e.field.replace(/^order\./, "");
          if (["title", "every", "weekday", "nextDate", "shopperId", "items"].includes(f)) form.setError(f as keyof OrderValues, { message: e.message });
          else if (/^items\.\d+\.(name|quantity)$/.test(f)) form.setError(f as `items.${number}.name`, { message: e.message });
        }
        return Boolean(p.errors?.length);
      },
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={order ? `Edit ${order.title}` : "New recurring order"}
      description="Its items go on the approved list on each date."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hh-order" pending={busy === "order"} className="min-h-11">
            {order ? "Save changes" : "Set up order"}
          </SubmitButton>
        </>
      }
    >
      <form id="hh-order" noValidate onSubmit={save} className="grid gap-4 py-2">
        <TextField control={form.control} name="title" label="Name" placeholder="For example, Weekly basics" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={form.control} name="every" label="How often" options={Object.entries(everyLabel).map(([value, label]) => ({ value, label }))} />
          {every !== "month" ? <SelectField control={form.control} name="weekday" label="Day" options={Object.entries(weekdayLabel).map(([value, label]) => ({ value, label }))} /> : null}
          <DateField control={form.control} name="nextDate" label={order ? "Next date" : "First date"} />
          <TextField control={form.control} name="store" label="Store (optional)" />
        </div>
        <PersonField control={form.control} name="shopperId" label="Shopper" people={assignablePeople(people)} />
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Items</legend>
          {items.fields.map((f, i) => (
            <div key={f.id} className="grid gap-3 rounded-card border p-3 sm:grid-cols-2">
              <TextField control={form.control} name={`items.${i}.name`} label="Item" />
              <div className="grid grid-cols-2 gap-3">
                <TextField control={form.control} name={`items.${i}.quantity`} label="Quantity" inputMode="decimal" />
                <SelectField control={form.control} name={`items.${i}.unit`} label="Unit" options={UNITS.map((u) => ({ value: u, label: unitLabel[u] }))} />
              </div>
              <SelectField control={form.control} name={`items.${i}.category`} label="Category" options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c] }))} />
              <SelectField control={form.control} name={`items.${i}.budgetLabel`} label="Budget" options={[{ value: "", label: "No budget" }, ...budgetLabels.map((b) => ({ value: b, label: b }))]} />
              <MoneyField control={form.control} name={`items.${i}.cost`} label="Estimated cost (optional)" currency={ctx.currency} />
              <div className="flex items-end justify-end">
                <Button type="button" variant="ghost" className="min-h-11" disabled={items.fields.length === 1} onClick={() => items.remove(i)} aria-label={`Remove item ${i + 1}`}>
                  <Trash2Icon aria-hidden /> Remove
                </Button>
              </div>
            </div>
          ))}
          {form.formState.errors.items?.message ? <p className="text-sm text-destructive">{form.formState.errors.items.message}</p> : null}
          <Button type="button" variant="outline" className="min-h-11 w-fit" onClick={() => items.append({ name: "", quantity: "1", unit: "each", category: "pantry", budgetLabel: budgetLabels[0] ?? "", cost: null })}>
            <PlusIcon aria-hidden /> Add item
          </Button>
        </fieldset>
      </form>
    </ResponsiveDialog>
  );
}
