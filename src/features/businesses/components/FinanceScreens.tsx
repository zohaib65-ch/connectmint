"use client";

// Finance (client invoices) and Reports. Money stays in minor units; charts sit beside a data table for screen readers.

import Link from "next/link";
import { type ReactNode, useMemo, useState } from "react";
import { DownloadIcon, ReceiptIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FilterSelect, Toolbar } from "@/features/admin/components/kit";
import { fmtDate } from "@/features/home-connect/labels";
import { downloadCsv } from "@/features/households/csv";
import { formatMoney } from "@/lib/format/money";
import type { Business, BusinessBooking, BusinessDashboard, BusinessMember, BusinessTask, ClientInvoice } from "@/lib/api/domains/businesses/types";
import { exportRowsAction } from "../actions";
import { can, invoiceBadge, roleLabel, taskBadge } from "../labels";
import { locationName } from "./BusinessBits";

const sum = (xs: ClientInvoice[]) => xs.reduce((n, i) => n + i.balance.amountMinor, 0);
const sumPaid = (xs: ClientInvoice[]) => xs.reduce((n, i) => n + i.amount.amountMinor, 0);

function CsvButton({ business: b, kind, label = "Export CSV" }: { business: Business; kind: "clients" | "invoices" | "team" | "bookings"; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <SubmitButton
        variant="outline"
        pending={busy}
        onClick={async () => {
          setBusy(true);
          const r = await exportRowsAction(b.id, kind);
          setBusy(false);
          if (r.ok) {
            setError(null);
            downloadCsv(`${b.slug}-${kind}.csv`, r.data.header, r.data.rows);
          } else setError("Couldn't export. Try again.");
        }}
      >
        <DownloadIcon aria-hidden />
        {label}
      </SubmitButton>
      {error ? <span role="alert" className="text-sm text-destructive">{error}</span> : null}
    </span>
  );
}

// ---- Finance -------------------------------------------------------------------------------------------------------

export function FinanceScreen({ business: b, base, invoices, today, initialStatus, action }: { business: Business; base: string; invoices: ClientInvoice[]; today: string; initialStatus?: string; action?: ReactNode }) {
  const [status, setStatus] = useState(initialStatus ?? "all");
  const open = (i: ClientInvoice) => i.status === "sent" || i.status === "overdue" || i.status === "partially_paid";
  const rows = useMemo(() => invoices.filter((i) => status === "all" || (status === "unpaid" ? open(i) : i.status === status)), [invoices, status]);
  const money = (n: number) => formatMoney({ amountMinor: n, currency: b.currency });
  const month = today.slice(0, 7);
  const outstanding = invoices.filter(open);
  const overdue = invoices.filter((i) => i.status === "overdue");
  const paidMonth = invoices.filter((i) => i.status === "paid" && i.issuedOn.startsWith(month));
  const columns: DataColumn<ClientInvoice>[] = [
    { id: "number", header: "Invoice", cell: (i) => <Link href={`${base}/finance/invoices/${i.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{i.number}</Link> },
    { id: "client", header: "Client", cell: (i) => i.clientName },
    { id: "location", header: "Location", cell: (i) => locationName(b, i.locationId), hideOnMobile: b.locations.length < 2 },
    { id: "issued", header: "Issued", sortable: true, sortValue: (i) => i.issuedOn, cell: (i) => fmtDate(i.issuedOn, "dayMonth"), hideOnMobile: true },
    { id: "due", header: "Due", sortable: true, sortValue: (i) => i.dueOn, cell: (i) => <span className={i.status === "overdue" ? "font-medium text-destructive" : undefined}>{fmtDate(i.dueOn, "dayMonth")}</span> },
    { id: "amount", header: "Amount", align: "end", sortable: true, sortValue: (i) => i.amount.amountMinor, cell: (i) => <MoneyText value={i.amount} />, hideOnMobile: true },
    { id: "balance", header: "Owed", align: "end", sortable: true, sortValue: (i) => i.balance.amountMinor, cell: (i) => (i.status === "void" ? "–" : <MoneyText value={i.balance} />) },
    { id: "status", header: "Status", cell: (i) => <StatusBadge size="sm" {...invoiceBadge[i.status]} /> },
  ];
  return (
    <div className="space-y-6">
      <StatGroup
        label="Invoice summary"
        stats={[
          { label: "Outstanding", value: money(sum(outstanding)), hint: `${outstanding.length} invoice${outstanding.length === 1 ? "" : "s"}`, href: `${base}/finance?status=unpaid` },
          { label: "Overdue", value: money(sum(overdue)), hint: `${overdue.length} invoice${overdue.length === 1 ? "" : "s"}`, href: `${base}/finance?status=overdue` },
          { label: "Paid this month", value: money(sumPaid(paidMonth)), hint: `${paidMonth.length} invoice${paidMonth.length === 1 ? "" : "s"}`, href: `${base}/finance?status=paid` },
        ]}
      />
      <Toolbar>
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={[{ value: "all", label: "Any status" }, { value: "unpaid", label: "Not paid" }, { value: "overdue", label: "Overdue" }, { value: "partially_paid", label: "Partly paid" }, { value: "paid", label: "Paid" }, { value: "draft", label: "Draft" }, { value: "void", label: "Void" }]}
        />
        <span className="flex flex-wrap gap-2 sm:ml-auto">{invoices.length ? <CsvButton business={b} kind="invoices" /> : null}{action}</span>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(i) => i.id}
        sortMode="client"
        caption="Client invoices"
        empty={<EmptyState icon={ReceiptIcon} title={invoices.length ? "No invoices match" : "No invoices yet"} description={invoices.length ? "Try another status." : "Create one, or convert a quote or a completed job."} />}
      />
      <p className="text-sm text-muted-foreground">Open an invoice to send it, record a full or part payment taken outside CollabMint, or void it. Clients never pay through this page.</p>
    </div>
  );
}

// ---- Reports -------------------------------------------------------------------------------------------------------

type Row = { label: string; value: string };

function MiniTable({ caption, rows, head }: { caption: string; rows: Row[]; head: [string, string] }) {
  return (
    <Table className="mt-4 text-sm">
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">{head[0]}</TableHead>
          <TableHead scope="col" className="text-right">{head[1]}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.label}>
            <TableHead scope="row" className="font-normal text-foreground">{r.label}</TableHead>
            <TableCell className="tabular text-right">{r.value}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function ReportsScreen({
  business: b,
  dashboard: d,
  bookings,
  tasks,
  members,
  invoices,
}: {
  business: Business;
  dashboard: BusinessDashboard;
  bookings: BusinessBooking[];
  tasks: BusinessTask[];
  members: BusinessMember[];
  invoices: ClientInvoice[] | null;
}) {
  const money = (n: number) => formatMoney({ amountMinor: n, currency: b.currency });
  const live = bookings.filter((x) => x.status !== "cancelled");
  const byService = Object.entries(live.reduce<Record<string, number>>((acc, x) => ({ ...acc, [x.service]: (acc[x.service] ?? 0) + 1 }), {})).sort((a, b2) => b2[1] - a[1]);
  const taskStatus = (["open", "in_progress", "done"] as const).map((s) => ({ s, n: tasks.filter((t) => t.status === s).length }));
  const team = members.filter((m) => m.status !== "ended" && m.status !== "invited");
  const byRole = Object.entries(team.reduce<Record<string, number>>((acc, m) => ({ ...acc, [roleLabel[m.role]]: (acc[roleLabel[m.role]] ?? 0) + 1 }), {}));
  const byLocation = b.locations.map((l) => ({ name: l.name, bookings: live.filter((x) => x.locationId === l.id).length, tasks: tasks.filter((t) => t.locationId === l.id && t.status !== "done").length }));
  const revenue = d.revenueByMonth ?? [];
  const monthLabel = (m: string) => fmtDate(`${m}-01`, "dayMonth").split(" ")[1] ?? m;
  const empty = !live.length && !tasks.length && !revenue.some((x) => x.amountMinor);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {can(b, "finance.view") && invoices ? <CsvButton business={b} kind="invoices" label="Invoices CSV" /> : null}
        {can(b, "bookings.view") ? <CsvButton business={b} kind="bookings" label="Bookings CSV" /> : null}
        {can(b, "clients.view") ? <CsvButton business={b} kind="clients" label="Clients CSV" /> : null}
        {can(b, "team.view") ? <CsvButton business={b} kind="team" label="Team CSV" /> : null}
      </div>
      {empty ? <EmptyState icon={ReceiptIcon} title="Not enough activity yet" description="Reports fill in as you add bookings, tasks and invoices." /> : null}
      <div className="grid gap-6 xl:grid-cols-2">
        {d.revenueByMonth ? (
          <ChartCard title="Revenue by month" description="Paid client invoices, last six months." state={revenue.some((x) => x.amountMinor) ? "ready" : "empty"}>
            <AppChart
              type="bar"
              format={{ kind: "money", currency: b.currency }}
              labels={revenue.map((x) => monthLabel(x.month))}
              datasets={[{ label: "Revenue", data: revenue.map((x) => x.amountMinor) }]}
              ariaLabel={`Revenue by month: ${revenue.map((x) => `${x.month} ${money(x.amountMinor)}`).join(", ")}`}
              height={240}
            />
            <MiniTable caption="Revenue by month" head={["Month", "Revenue"]} rows={revenue.map((x) => ({ label: monthLabel(x.month), value: money(x.amountMinor) }))} />
          </ChartCard>
        ) : null}
        <ChartCard title="Bookings by service" description="All bookings except cancelled ones." state={byService.length ? "ready" : "empty"}>
          <AppChart type="bar" horizontal labels={byService.map(([s]) => s)} datasets={[{ label: "Bookings", data: byService.map(([, n]) => n) }]} ariaLabel={`Bookings by service: ${byService.map(([s, n]) => `${s} ${n}`).join(", ")}`} height={240} />
          <MiniTable caption="Bookings by service" head={["Service", "Bookings"]} rows={byService.map(([s, n]) => ({ label: s, value: String(n) }))} />
        </ChartCard>
        <ChartCard title="Tasks by status" description="Every task in the locations you can see." state={tasks.length ? "ready" : "empty"}>
          <AppChart type="doughnut" legend labels={taskStatus.map((x) => taskBadge[x.s].label)} datasets={[{ label: "Tasks", data: taskStatus.map((x) => x.n) }]} ariaLabel={`Tasks: ${taskStatus.map((x) => `${taskBadge[x.s].label} ${x.n}`).join(", ")}`} height={240} />
          <MiniTable caption="Tasks by status" head={["Status", "Tasks"]} rows={taskStatus.map((x) => ({ label: taskBadge[x.s].label, value: String(x.n) }))} />
        </ChartCard>
        {can(b, "team.view") ? (
          <ChartCard title="Team by role" description="Active and on-leave members." state={team.length ? "ready" : "empty"}>
            <AppChart type="bar" labels={byRole.map(([r]) => r)} datasets={[{ label: "People", data: byRole.map(([, n]) => n) }]} ariaLabel={`Team by role: ${byRole.map(([r, n]) => `${r} ${n}`).join(", ")}`} height={240} />
            <MiniTable caption="Team by role" head={["Role", "People"]} rows={byRole.map(([r, n]) => ({ label: r, value: String(n) }))} />
          </ChartCard>
        ) : null}
      </div>
      {b.locations.length > 1 ? (
        <SectionCard title="By location">
          <MiniTable caption="Bookings by location" head={["Location", "Bookings"]} rows={byLocation.map((l) => ({ label: l.name, value: String(l.bookings) }))} />
          <MiniTable caption="Open tasks by location" head={["Location", "Open tasks"]} rows={byLocation.map((l) => ({ label: l.name, value: String(l.tasks) }))} />
        </SectionCard>
      ) : null}
    </div>
  );
}
