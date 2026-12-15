"use client";

import { FileTextIcon, ReceiptIcon } from "lucide-react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ButtonLink } from "@/components/shared/ButtonLink";
import type { Invoice } from "@/lib/api/domains/billing/types";
import { invoiceStatus } from "../billing-labels";
import { FilterSelect, Toolbar, useParamNav } from "./kit";

/** BIL-03: invoices with PDF download. */
/** Also used by standalone HomeConnect billing (M3), which passes its own `path`. */
export function InvoicesScreen({ base, path: pathProp, timeZone, data, query }: { base: string; path?: string; timeZone: string; data: { items: Invoice[]; total: number; page: number; pageSize: number }; query: { status?: string } }) {
  const path = pathProp ?? `${base}/admin/billing/invoices`;
  const nav = useParamNav(path, query);
  const pdf = (i: Invoice) => (
    <ButtonLink href={i.pdfUrl} target="_blank" rel="noreferrer" size="sm" variant="outline" aria-label={`Download ${i.number} as PDF`}>
      <FileTextIcon aria-hidden />
      PDF
    </ButtonLink>
  );
  const cols: DataColumn<Invoice>[] = [
    { id: "number", header: "Invoice", cell: (i) => <span className="flex flex-col"><span className="font-medium">{i.number}</span><span className="text-[13px] text-muted-foreground">{i.description}</span></span> },
    { id: "issued", header: "Date", cell: (i) => <DateText value={i.issuedOn} format="dateLong" timeZone={timeZone} /> },
    { id: "period", header: "Period", hideOnMobile: true, cell: (i) => <><DateText value={i.periodFrom} format="dayMonth" timeZone={timeZone} /> to <DateText value={i.periodTo} format="dayMonth" timeZone={timeZone} /></> },
    { id: "amount", header: "Amount", align: "end", cell: (i) => <MoneyText value={i.amount} /> },
    { id: "status", header: "Status", cell: (i) => <StatusBadge status={invoiceStatus[i.status].s} label={invoiceStatus[i.status].l} size="sm" /> },
    { id: "pdf", header: <span className="sr-only">Download</span>, align: "end", cell: pdf },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any status" }, { value: "paid", label: "Paid" }, { value: "open", label: "Open" }, { value: "failed", label: "Failed" }, { value: "void", label: "Void" }]} />
      </Toolbar>
      <DataTable
        caption="Invoices"
        columns={cols}
        rows={data.items}
        getRowId={(i) => i.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath={path}
        mobileRow={(i) => (
          <div className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-medium">{i.number}</span>
              <span className="block text-[13px] text-muted-foreground"><DateText value={i.issuedOn} format="dateLong" timeZone={timeZone} /> · <MoneyText value={i.amount} /></span>
              <StatusBadge status={invoiceStatus[i.status].s} label={invoiceStatus[i.status].l} size="sm" className="mt-1" />
            </span>
            {pdf(i)}
          </div>
        )}
        empty={<EmptyState icon={ReceiptIcon} title="No invoices yet" description="Invoices appear here after your first payment." />}
      />
    </div>
  );
}
