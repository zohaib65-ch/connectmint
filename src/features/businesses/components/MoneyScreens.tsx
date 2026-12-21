"use client";

// Money (module 8): quotes (estimates) from draft to accepted, scheduled and invoiced; invoice detail with line items,
// part payments and void; expenses with receipts; and pay from approved timesheets. Amounts are integer minor units
// with the business's currency. Every state change is in the record's history. Payments are never optimistic.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BanknoteIcon, CalendarCheckIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, FilePlusIcon, LockIcon, PencilIcon, ReceiptIcon, SendIcon, WalletIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateInput, FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { addDays, fmtDate } from "@/features/home-connect/labels";
import { downloadCsv } from "@/features/households/csv";
import { uploadChatFiles } from "@/features/messaging/upload";
import type { Business, BusinessClient, BusinessMember, ClientInvoice, Expense, PayRun, Quote, Resource, ServiceItem } from "@/lib/api/domains/businesses/types";
import {
  createExpenseAction,
  createInvoiceAction,
  createQuoteAction,
  decideExpenseAction,
  decideQuoteAction,
  finalisePayAction,
  invoiceQuoteAction,
  recordPaymentAction,
  scheduleQuoteAction,
  sendInvoiceAction,
  sendQuoteAction,
  updateQuoteAction,
  voidInvoiceAction,
} from "../actions";
import { can, expenseBadge, expenseCategoryLabel, fromMinor, hoursLabel, invoiceBadge, moduleOn, paymentMethodLabel, quoteBadge, toMinor } from "../labels";
import { locationName } from "./BusinessBits";
import { AuditTrail, blankLine, defaultDispatch, DispatchDialog, draftsOf, type LineDraft, LineEditor, LinesTable, moneyOf, parseLines } from "./SalesBits";
import { SignedFileLink } from "@/features/security/components/SecurityScreens";

const live = (b: Business, clients: BusinessClient[]) => clients.filter((c) => c.status !== "inactive" && !b.locations.find((l) => l.id === c.locationId)?.paused);

export type FinanceTab = "invoices" | "quotes" | "expenses" | "pay";
export function FinanceNav({ business: b, active }: { business: Business; active: FinanceTab }) {
  const base = `/business/${b.slug}/finance`;
  const fin = can(b, "finance.view");
  const quotes = (fin || can(b, "bookings.manage")) && (moduleOn(b, "invoicing") || moduleOn(b, "bookings"));
  const tabs = [
    ...(fin && moduleOn(b, "invoicing") ? [{ id: "invoices", label: "Invoices", href: base }] : []),
    ...(quotes ? [{ id: "quotes", label: "Quotes", href: `${base}/quotes` }] : []),
    ...((fin || can(b, "bookings.manage")) && moduleOn(b, "invoicing") ? [{ id: "expenses", label: "Expenses", href: `${base}/expenses` }] : []),
    ...(fin && moduleOn(b, "invoicing") && moduleOn(b, "timesheets") ? [{ id: "pay", label: "Pay", href: `${base}/pay` }] : []),
  ];
  return tabs.length > 1 ? <NavTabs label="Finance" active={active} tabs={tabs} scroll className="mb-6" /> : null;
}

// ---- Quotes --------------------------------------------------------------------------------------------------------------

export function QuotesScreen({ business: b, quotes, clients, services, creating, presetClient, today, initialStatus }: { business: Business; quotes: Quote[]; clients: BusinessClient[]; services: ServiceItem[]; creating: boolean; presetClient?: string; today: string; initialStatus?: string }) {
  const write = can(b, "finance.manage") || can(b, "bookings.manage");
  const [status, setStatus] = useState(initialStatus ?? "all");
  const [open, setOpen] = useState(creating && write);
  const rows = quotes.filter((q) => status === "all" || (status === "open" ? q.status === "draft" || q.status === "sent" : q.status === status));
  const sum = (xs: Quote[]) => xs.reduce((n, q) => n + q.totals.total.amountMinor, 0);
  const sent = quotes.filter((q) => q.status === "sent");
  const won = quotes.filter((q) => q.status === "accepted" || q.status === "invoiced");
  const decided = quotes.filter((q) => ["accepted", "invoiced", "declined", "expired"].includes(q.status));
  const toSchedule = quotes.filter((q) => (q.status === "accepted" || q.status === "invoiced") && !q.jobId);
  const columns: DataColumn<Quote>[] = [
    { id: "number", header: "Quote", cell: (q) => <span className="flex flex-col"><Link href={`/business/${b.slug}/finance/quotes/${q.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{q.number}</Link><span className="text-sm text-muted-foreground">{q.title}</span></span> },
    { id: "client", header: "Client", sortable: true, sortValue: (q) => q.clientName, cell: (q) => q.clientName },
    { id: "issued", header: "Issued", sortable: true, sortValue: (q) => q.issuedOn, cell: (q) => fmtDate(q.issuedOn, "dayMonth"), hideOnMobile: true },
    { id: "valid", header: "Valid until", sortable: true, sortValue: (q) => q.validUntil, cell: (q) => <span className={q.status === "expired" ? "text-destructive" : undefined}>{fmtDate(q.validUntil, "dayMonth")}</span>, hideOnMobile: true },
    { id: "total", header: "Total", align: "end", sortable: true, sortValue: (q) => q.totals.total.amountMinor, cell: (q) => <MoneyText value={q.totals.total} /> },
    { id: "status", header: "Status", cell: (q) => <span className="flex flex-wrap gap-1"><StatusBadge size="sm" {...quoteBadge[q.status]} />{q.jobNumber ? <Badge variant="outline">Job {q.jobNumber}</Badge> : null}</span> },
  ];
  return (
    <div className="space-y-6">
      <StatGroup
        label="Quote summary"
        stats={[
          { label: "Waiting for an answer", href: `/business/${b.slug}/finance/quotes?status=sent`, value: moneyOf(b, sum(sent)), hint: `${sent.length} quote${sent.length === 1 ? "" : "s"}` },
          { label: "Won", href: `/business/${b.slug}/finance/quotes?status=accepted`, value: moneyOf(b, sum(won)), hint: decided.length ? `${Math.round((won.length / decided.length) * 100)}% of answered quotes` : "No answers yet" },
          { label: "Accepted, not scheduled", href: `/business/${b.slug}/finance/quotes?status=accepted`, value: String(toSchedule.length), hint: toSchedule.length ? "Schedule them as jobs" : "All scheduled" },
        ]}
      />
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, { value: "open", label: "Draft or sent" }, ...(Object.keys(quoteBadge) as (keyof typeof quoteBadge)[]).map((k) => ({ value: k, label: quoteBadge[k].label }))]} />
        {write ? (
          <Button className="sm:ml-auto" onClick={() => setOpen(true)} disabled={!live(b, clients).length}>
            <FilePlusIcon aria-hidden />
            New quote
          </Button>
        ) : null}
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(q) => q.id} sortMode="client" caption="Quotes" empty={<EmptyState icon={FilePlusIcon} title={quotes.length ? "No quotes match" : "No quotes yet"} description={quotes.length ? "Try another status." : "Price up work for a client. When they accept, schedule it and invoice it from the quote."} />} />
      {open ? <QuoteEditor business={b} clients={clients} services={services} presetClient={presetClient} today={today} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function QuoteEditor({ business: b, quote, clients, services, presetClient, today, onClose }: { business: Business; quote?: Quote; clients: BusinessClient[]; services: ServiceItem[]; presetClient?: string; today: string; onClose: () => void }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const options = live(b, clients);
  const [f, setF] = useState({ clientId: quote?.clientId ?? (presetClient && options.some((c) => c.id === presetClient) ? presetClient : (options[0]?.id ?? "")), title: quote?.title ?? "", validUntil: quote?.validUntil ?? addDays(today, 30), note: quote?.note ?? "" });
  const [lines, setLines] = useState<LineDraft[]>(quote ? draftsOf(quote.lines) : [blankLine(b, services.find((s) => s.active))]);
  const [lineError, setLineError] = useState<string>();
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={quote ? `Edit ${quote.number}` : "New quote"}
      description="Saved as a draft. Nothing reaches the client until you send it."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const p = parseLines(lines);
            setLineError(p.error);
            if (p.error) return;
            const input = { clientId: f.clientId, title: f.title, validUntil: f.validUntil, lines: p.lines, note: f.note || undefined, requestId: quote?.requestId };
            if (quote) {
              const r = await run(() => updateQuoteAction(b.id, quote.id, input, quote.version), { success: "Quote saved" });
              if (r) onClose();
            } else {
              const r = await run(() => createQuoteAction(b.id, input, key), { success: "Draft quote saved", refresh: false });
              if (r) router.push(`/business/${b.slug}/finance/quotes/${r.id}`);
            }
          }}
        >
          Save draft
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        {quote ? null : <SelectInput id="qe-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={options.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} />}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <TextInput id="qe-title" label="Title" value={f.title} onChange={(title) => setF({ ...f, title })} error={errors.title} maxLength={120} placeholder="Deep clean, all floors" />
          <DateInput id="qe-valid" label="Valid until" value={f.validUntil} onChange={(validUntil) => setF({ ...f, validUntil })} error={errors.validUntil} />
        </div>
        <LineEditor business={b} lines={lines} onChange={setLines} services={services} error={lineError ?? errors.lines} />
        <TextArea id="qe-note" label="Note for the client (optional)" value={f.note} onChange={(note) => setF({ ...f, note })} maxLength={1000} />
      </div>
    </ResponsiveDialog>
  );
}

export function QuoteDetail({ business: b, quote: q, clients, services, members, resources, today }: { business: Business; quote: Quote; clients: BusinessClient[]; services: ServiceItem[]; members: BusinessMember[]; resources: Resource[]; today: string }) {
  const router = useRouter();
  const write = useAdminWrite();
  const { run, pending } = write;
  const canWrite = can(b, "finance.manage") || can(b, "bookings.manage");
  const [editing, setEditing] = useState(false);
  const [deciding, setDeciding] = useState<"accepted" | "declined" | null>(null);
  const [note, setNote] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const base = `/business/${b.slug}`;
  const locked = b.locations.find((l) => l.id === q.locationId)?.paused;
  const minutes = services.find((s) => s.id === q.lines.find((l) => l.serviceId)?.serviceId)?.minutes ?? 120;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge {...quoteBadge[q.status]} />
        <span className="text-sm text-muted-foreground">
          Issued {fmtDate(q.issuedOn, "dayMonth")} · valid until {fmtDate(q.validUntil, "dayMonth")}
        </span>
      </div>
      {q.status === "expired" ? (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>This quote has expired</AlertTitle>
          <AlertDescription>It can&rsquo;t be accepted any more. Write a new one if the client still wants the work.</AlertDescription>
        </Alert>
      ) : null}
      {!locked && canWrite ? (
        <div className="flex flex-wrap gap-2">
          {q.status === "draft" ? (
            <>
              <SubmitButton
                pending={pending && busy === "send"}
                onClick={async () => {
                  setBusy("send");
                  await run(() => sendQuoteAction(b.id, q.id, q.version), { success: `${q.number} sent` });
                  setBusy(null);
                }}
              >
                <SendIcon aria-hidden />
                Send to client
              </SubmitButton>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <PencilIcon aria-hidden />
                Edit
              </Button>
            </>
          ) : null}
          {q.status === "sent" ? (
            <>
              <Button onClick={() => setDeciding("accepted")}>Client accepted</Button>
              <Button variant="outline" onClick={() => setDeciding("declined")}>
                Client declined
              </Button>
            </>
          ) : null}
          {(q.status === "accepted" || q.status === "invoiced") && !q.jobId && can(b, "bookings.manage") && moduleOn(b, "bookings") ? (
            <Button onClick={() => setScheduling(true)}>
              <CalendarCheckIcon aria-hidden />
              Schedule the work
            </Button>
          ) : null}
          {q.status === "accepted" && can(b, "finance.manage") && moduleOn(b, "invoicing") ? (
            <SubmitButton
              variant="outline"
              pending={pending && busy === "inv"}
              onClick={async () => {
                setBusy("inv");
                const i = await run(() => invoiceQuoteAction(b.id, q.id, q.version, newKey()), { success: "Draft invoice created", refresh: false });
                setBusy(null);
                if (i) router.push(`${base}/finance/invoices/${i.id}`);
              }}
            >
              <ReceiptIcon aria-hidden />
              Convert to invoice
            </SubmitButton>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <SectionCard title={q.title}>
            <LinesTable lines={q.lines} totals={q.totals} caption={`Lines on ${q.number}`} />
            {q.note ? <p className="mt-4 whitespace-pre-line rounded-control bg-muted p-3 text-sm">{q.note}</p> : null}
          </SectionCard>
          <AuditTrail business={b} entries={q.history} />
        </div>
        <aside className="space-y-6">
          <SectionCard title="Links">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Client</dt>
                <dd>
                  <Link href={`${base}/clients/${q.clientId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                    {q.clientName}
                  </Link>
                </dd>
              </div>
              {q.decision ? (
                <div>
                  <dt className="text-muted-foreground">Answer</dt>
                  <dd>
                    {q.status === "declined" ? "Declined" : "Accepted"} by {q.decision.by} on {fmtDate(q.decision.on, "dayMonth")}
                    {q.decision.note ? <span className="block text-muted-foreground">“{q.decision.note}”</span> : null}
                  </dd>
                </div>
              ) : null}
              {q.requestId ? (
                <div>
                  <dt className="text-muted-foreground">From</dt>
                  <dd>
                    <Link href={`${base}/bookings/requests`} className="text-primary underline-offset-4 hover:underline">
                      A service request
                    </Link>
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-muted-foreground">Job</dt>
                <dd>
                  {q.jobId ? (
                    <Link href={`${base}/bookings/jobs/${q.jobId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {q.jobNumber}
                    </Link>
                  ) : (
                    "Not scheduled yet"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Invoice</dt>
                <dd>
                  {q.invoiceId && can(b, "finance.view") ? (
                    <Link href={`${base}/finance/invoices/${q.invoiceId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {q.invoiceNumber}
                    </Link>
                  ) : q.invoiceNumber ? (
                    q.invoiceNumber
                  ) : (
                    "Not invoiced yet"
                  )}
                </dd>
              </div>
            </dl>
          </SectionCard>
        </aside>
      </div>
      {editing ? <QuoteEditor business={b} quote={q} clients={clients} services={services} today={today} onClose={() => setEditing(false)} /> : null}
      {deciding ? (
        <ResponsiveDialog
          open
          onOpenChange={(o) => !o && setDeciding(null)}
          title={deciding === "accepted" ? "Record that the client accepted" : "Record that the client declined"}
          description="Use this when they answered by phone or email. Clients with a portal login can answer there themselves."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => decideQuoteAction(b.id, q.id, deciding, note, q.version), { success: deciding === "accepted" ? "Quote accepted" : "Quote declined" });
                if (r) {
                  setDeciding(null);
                  setNote("");
                }
              }}
            >
              {deciding === "accepted" ? "Mark accepted" : "Mark declined"}
            </SubmitButton>
          }
        >
          <TextArea id="qd-note" label="How they answered (optional)" value={note} onChange={setNote} maxLength={500} description="For example: “Accepted by Karan on the phone.”" />
        </ResponsiveDialog>
      ) : null}
      {scheduling ? (
        <DispatchDialog
          business={b}
          title={`Schedule ${q.number}`}
          description="Creates a booking and a job for this work, linked to the quote."
          locationId={q.locationId}
          initial={defaultDispatch(b, undefined, undefined, minutes)}
          people={members.filter((m) => ["manager", "employee", "contractor"].includes(m.role) && m.status !== "ended" && m.status !== "invited").map((m) => ({ id: m.id, name: m.name, jobTitle: m.jobTitle, locationIds: m.locationIds }))}
          resources={resources}
          saveLabel="Create booking and job"
          pending={pending}
          errors={write.errors}
          onClose={() => setScheduling(false)}
          onSave={async (v) => {
            const j = await run(() => scheduleQuoteAction(b.id, q.id, v, q.version, newKey()), { success: "Booking and job created", refresh: false });
            if (j) router.push(`${base}/bookings/jobs/${j.id}`);
          }}
        />
      ) : null}
    </div>
  );
}

// ---- Invoices ------------------------------------------------------------------------------------------------------------------

export function NewInvoiceButton({ business: b, clients, services, today }: { business: Business; clients: BusinessClient[]; services: ServiceItem[]; today: string }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(newKey);
  const options = live(b, clients);
  const [f, setF] = useState({ clientId: options[0]?.id ?? "", dueOn: addDays(today, 30) });
  const [lines, setLines] = useState<LineDraft[]>([blankLine(b, services.find((s) => s.active))]);
  const [lineError, setLineError] = useState<string>();
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={!options.length}>
        <FilePlusIcon aria-hidden />
        New invoice
      </Button>
      {open ? (
        <ResponsiveDialog
          open
          onOpenChange={setOpen}
          title="New invoice"
          description="Saved as a draft. To invoice a quote or a job, open it and convert it instead."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const p = parseLines(lines);
                setLineError(p.error);
                if (p.error) return;
                const r = await run(() => createInvoiceAction(b.id, { ...f, lines: p.lines }, key), { success: "Draft invoice saved", refresh: false });
                if (r) {
                  setKey(newKey());
                  router.push(`/business/${b.slug}/finance/invoices/${r.id}`);
                }
              }}
            >
              Save draft
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <SelectInput id="ni-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={options.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} />
              <DateInput id="ni-due" label="Due" value={f.dueOn} onChange={(dueOn) => setF({ ...f, dueOn })} error={errors.dueOn} />
            </div>
            <LineEditor business={b} lines={lines} onChange={setLines} services={services} error={lineError ?? errors.lines} />
          </div>
        </ResponsiveDialog>
      ) : null}
    </>
  );
}

export function InvoiceDetail({ business: b, invoice: i, today }: { business: Business; invoice: ClientInvoice; today: string }) {
  const manage = can(b, "finance.manage");
  const { run, pending, errors } = useAdminWrite();
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  const [p, setP] = useState({ amount: fromMinor(i.balance.amountMinor), on: today, method: "bank_transfer", reference: "" });
  const [amountError, setAmountError] = useState<string>();
  const base = `/business/${b.slug}`;
  const open = ["sent", "partially_paid", "overdue"].includes(i.status);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge {...invoiceBadge[i.status]} />
        <span className="text-sm text-muted-foreground">
          Issued {fmtDate(i.issuedOn, "dayMonth")} · due {fmtDate(i.dueOn, "dayMonth")}
        </span>
      </div>
      {i.status === "overdue" ? (
        <Alert variant="destructive">
          <BanknoteIcon aria-hidden />
          <AlertTitle>Overdue</AlertTitle>
          <AlertDescription>
            <MoneyText value={i.balance} /> was due on {fmtDate(i.dueOn, "long")}.
          </AlertDescription>
        </Alert>
      ) : null}
      {manage ? (
        <div className="flex flex-wrap gap-2">
          {i.status === "draft" ? (
            <SubmitButton pending={pending} onClick={() => run(() => sendInvoiceAction(b.id, i.id, i.version), { success: `${i.number} sent` })}>
              <SendIcon aria-hidden />
              Send to client
            </SubmitButton>
          ) : null}
          {open ? (
            <Button onClick={() => setPaying(true)}>
              <WalletIcon aria-hidden />
              Record a payment
            </Button>
          ) : null}
          {i.status !== "void" && i.status !== "paid" && !i.payments.length ? (
            <Button variant="ghost" onClick={() => setVoiding(true)}>
              Void invoice
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <SectionCard title={`${i.number} for ${i.clientName}`}>
            <LinesTable
              lines={i.lines}
              totals={i.totals}
              caption={`Lines on ${i.number}`}
              extra={i.status === "void" ? undefined : [
                { label: "Paid", value: <MoneyText value={i.paid} /> },
                { label: "Still owed", value: <MoneyText value={i.balance} className="font-semibold" /> },
              ]}
            />
          </SectionCard>
          <SectionCard title="Payments">
            {i.payments.length ? (
              <ul className="divide-y">
                {i.payments.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span>
                      <span className="block font-medium">{fmtDate(x.on, "long")}</span>
                      <span className="block text-sm text-muted-foreground">
                        {paymentMethodLabel[x.method]}
                        {x.reference ? ` · ${x.reference}` : ""} · recorded by {x.by}
                      </span>
                    </span>
                    <MoneyText value={x.amount} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No payments yet.</p>
            )}
            <p className="mt-3 text-sm text-muted-foreground">Payments are taken outside CollabMint (bank transfer, card terminal, cash). Recording one here keeps the balance right.</p>
          </SectionCard>
          <AuditTrail business={b} entries={i.history} />
        </div>
        <aside>
          <SectionCard title="Links">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Client</dt>
                <dd>
                  {can(b, "clients.view") ? (
                    <Link href={`${base}/clients/${i.clientId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {i.clientName}
                    </Link>
                  ) : (
                    i.clientName
                  )}
                </dd>
              </div>
              {b.locations.length > 1 ? (
                <div>
                  <dt className="text-muted-foreground">Location</dt>
                  <dd>{locationName(b, i.locationId)}</dd>
                </div>
              ) : null}
              {i.quoteId ? (
                <div>
                  <dt className="text-muted-foreground">Quote</dt>
                  <dd>
                    <Link href={`${base}/finance/quotes/${i.quoteId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {i.quoteNumber}
                    </Link>
                  </dd>
                </div>
              ) : null}
              {i.jobId ? (
                <div>
                  <dt className="text-muted-foreground">Job</dt>
                  <dd>
                    <Link href={`${base}/bookings/jobs/${i.jobId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {i.jobNumber}
                    </Link>
                  </dd>
                </div>
              ) : null}
            </dl>
          </SectionCard>
        </aside>
      </div>
      {paying ? (
        <ResponsiveDialog
          open
          onOpenChange={setPaying}
          title={`Record a payment for ${i.number}`}
          description={`Up to ${moneyOf(b, i.balance.amountMinor)} is still owed. Record part of it if that's what arrived.`}
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const amountMinor = toMinor(p.amount);
                if (!amountMinor) return setAmountError("Enter an amount like 250 or 250.50.");
                setAmountError(undefined);
                const r = await run(() => recordPaymentAction(b.id, i.id, { amountMinor, on: p.on, method: p.method, reference: p.reference || undefined }, i.version), { success: amountMinor === i.balance.amountMinor ? "Paid in full" : "Part payment recorded" });
                if (r) setPaying(false);
              }}
            >
              Record payment
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput id="pay-amt" label={`Amount (${b.currency})`} value={p.amount} onChange={(amount) => setP({ ...p, amount })} error={amountError ?? errors.amountMinor} />
              <DateInput id="pay-on" label="Arrived on" value={p.on} onChange={(on) => setP({ ...p, on })} error={errors.on} />
              <SelectInput id="pay-method" label="How" value={p.method} onChange={(method) => setP({ ...p, method })} options={(Object.keys(paymentMethodLabel) as (keyof typeof paymentMethodLabel)[]).map((k) => ({ value: k, label: paymentMethodLabel[k] }))} />
              <TextInput id="pay-ref" label="Reference (optional)" value={p.reference} onChange={(reference) => setP({ ...p, reference })} maxLength={60} />
            </div>
          </div>
        </ResponsiveDialog>
      ) : null}
      {voiding ? (
        <ResponsiveDialog
          open
          onOpenChange={setVoiding}
          title={`Void ${i.number}?`}
          description="It stays on record, marked void, and the client no longer owes it. This can't be undone."
          footer={
            <SubmitButton
              variant="destructive"
              pending={pending}
              onClick={async () => {
                const r = await run(() => voidInvoiceAction(b.id, i.id, reason, i.version), { success: `${i.number} voided` });
                if (r) setVoiding(false);
              }}
            >
              Void invoice
            </SubmitButton>
          }
        >
          <TextArea id="void-reason" label="Reason (kept in the history)" value={reason} onChange={setReason} error={errors.reason} maxLength={500} />
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

// ---- Expenses ------------------------------------------------------------------------------------------------------------------

export function ExpensesScreen({ business: b, expenses, today }: { business: Business; expenses: Expense[]; today: string }) {
  const approve = can(b, "finance.manage");
  const { run, pending, errors } = useAdminWrite();
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [open, setOpen] = useState(false);
  const [rejecting, setRejecting] = useState<Expense | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const rows = expenses.filter((x) => (status === "all" || x.status === status) && (category === "all" || x.category === category));
  const month = today.slice(0, 7);
  const sum = (xs: Expense[]) => xs.reduce((n, x) => n + x.amount.amountMinor, 0);
  const waiting = expenses.filter((x) => x.status === "submitted");
  const approvedMonth = expenses.filter((x) => x.status === "approved" && x.on.startsWith(month));
  const tax = approvedMonth.reduce((n, x) => n + x.tax.amountMinor, 0);
  const columns: DataColumn<Expense>[] = [
    { id: "on", header: "Date", sortable: true, sortValue: (x) => x.on, cell: (x) => fmtDate(x.on, "dayMonth") },
    { id: "vendor", header: "Paid to", cell: (x) => <span className="flex flex-col"><span className="font-medium">{x.vendor}</span><span className="text-sm text-muted-foreground">{expenseCategoryLabel[x.category]}{x.description ? ` · ${x.description}` : ""}</span></span> },
    { id: "by", header: "By", cell: (x) => x.by.name, hideOnMobile: true },
    { id: "loc", header: "Location", cell: (x) => locationName(b, x.locationId), hideOnMobile: b.locations.length < 2 },
    { id: "receipt", header: "Receipt", cell: (x) => (x.receipt ? <SignedFileLink url={x.receipt.url} name={`receipt ${x.receipt.name}`} label="View" /> : <span className="text-muted-foreground">None</span>), hideOnMobile: true },
    { id: "amount", header: "Amount", align: "end", sortable: true, sortValue: (x) => x.amount.amountMinor, cell: (x) => <span className="flex flex-col items-end"><MoneyText value={x.amount} /><span className="text-xs text-muted-foreground">incl. <MoneyText value={x.tax} /> tax</span></span> },
    { id: "status", header: "Status", cell: (x) => <span className="flex flex-col gap-1"><StatusBadge size="sm" {...expenseBadge[x.status]} />{x.decision?.note ? <span className="text-xs text-muted-foreground">{x.decision.note}</span> : null}</span> },
    ...(approve
      ? [
          {
            id: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "end" as const,
            cell: (x: Expense) =>
              x.status === "submitted" && x.by.id !== b.viewer.memberId ? (
                <div className="flex justify-end gap-2">
                  <SubmitButton
                    size="sm"
                    pending={pending && busy === x.id}
                    disabled={pending}
                    onClick={async () => {
                      setBusy(x.id);
                      await run(() => decideExpenseAction(b.id, x.id, "approved", "", x.version), { success: "Expense approved" });
                      setBusy(null);
                    }}
                  >
                    Approve
                  </SubmitButton>
                  <Button size="sm" variant="ghost" onClick={() => setRejecting(x)}>
                    Send back
                  </Button>
                </div>
              ) : null,
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-6">
      <StatGroup
        label="Expense summary"
        stats={[
          { label: "Waiting for approval", href: `/business/${b.slug}/finance/expenses`, value: moneyOf(b, sum(waiting)), hint: `${waiting.length} expense${waiting.length === 1 ? "" : "s"}` },
          { label: "Approved this month", href: `/business/${b.slug}/finance/expenses`, value: moneyOf(b, sum(approvedMonth)), hint: `${moneyOf(b, tax)} of it is tax` },
        ]}
      />
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, ...(Object.keys(expenseBadge) as (keyof typeof expenseBadge)[]).map((k) => ({ value: k, label: expenseBadge[k].label }))]} />
        <FilterSelect label="Category" value={category} onChange={setCategory} options={[{ value: "all", label: "Every category" }, ...(Object.keys(expenseCategoryLabel) as (keyof typeof expenseCategoryLabel)[]).map((k) => ({ value: k, label: expenseCategoryLabel[k] }))]} />
        <div className="flex gap-2 sm:ml-auto">
          {expenses.length ? (
            <Button variant="outline" onClick={() => downloadCsv(`${b.slug}-expenses.csv`, ["Date", "Paid to", "Category", "Description", "Amount", "Tax", "Currency", "Status", "By"], rows.map((x) => [x.on, x.vendor, x.category, x.description ?? "", fromMinor(x.amount.amountMinor), fromMinor(x.tax.amountMinor), x.amount.currency, x.status, x.by.name]))}>
              <DownloadIcon aria-hidden />
              Export CSV
            </Button>
          ) : null}
          <Button onClick={() => setOpen(true)} disabled={!b.locations.some((l) => !l.paused)}>
            <ReceiptIcon aria-hidden />
            Add expense
          </Button>
        </div>
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(x) => x.id} sortMode="client" caption="Expenses" empty={<EmptyState icon={ReceiptIcon} title={expenses.length ? "No expenses match" : "No expenses yet"} description={expenses.length ? "Try another status or category." : "Record what the business spends, with the receipt."} />} />
      {open ? <ExpenseDialog business={b} today={today} onClose={() => setOpen(false)} /> : null}
      {rejecting ? (
        <ResponsiveDialog
          open
          onOpenChange={(o) => !o && setRejecting(null)}
          title={`Send back ${rejecting.vendor}?`}
          description={`${rejecting.by.name} sees your note and can add a corrected one.`}
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => decideExpenseAction(b.id, rejecting.id, "rejected", note, rejecting.version), { success: "Expense sent back" });
                if (r) {
                  setRejecting(null);
                  setNote("");
                }
              }}
            >
              Send back
            </SubmitButton>
          }
        >
          <TextArea id="ex-note" label="What needs fixing" value={note} onChange={setNote} error={errors.note} maxLength={300} />
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

function ExpenseDialog({ business: b, today, onClose }: { business: Business; today: string; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const first = b.locations.find((l) => !l.paused)?.id ?? "";
  const [f, setF] = useState({ on: today, category: "supplies", vendor: "", description: "", amount: "", tax: "", locationId: first });
  const [file, setFile] = useState<File | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add an expense"
      description={can(b, "finance.manage") ? "Someone else in finance approves it." : "Finance approves it."}
      footer={
        <SubmitButton
          pending={pending || uploading}
          onClick={async () => {
            const amountMinor = toMinor(f.amount);
            const taxMinor = f.tax.trim() ? toMinor(f.tax) : 0;
            const e: Record<string, string> = {};
            if (!amountMinor) e.amount = "Enter the amount paid, like 250 or 250.50.";
            if (taxMinor === null) e.tax = "Enter the tax like 12.50, or leave it empty.";
            setLocal(e);
            if (Object.keys(e).length) return;
            let receipt: { uploadId: string; name: string } | undefined;
            if (file) {
              setUploading(true);
              const up = await uploadChatFiles(`biz:${b.id}`, [file]);
              setUploading(false);
              if (!up) return;
              receipt = up[0] ? { uploadId: up[0].uploadId, name: up[0].name } : undefined;
            }
            const r = await run(() => createExpenseAction(b.id, { on: f.on, category: f.category, vendor: f.vendor, description: f.description || undefined, amountMinor: amountMinor!, taxMinor: taxMinor!, locationId: f.locationId, receipt }, key), { success: "Expense sent for approval" });
            if (r) onClose();
          }}
        >
          Add expense
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="ex-vendor" label="Paid to" value={f.vendor} onChange={(vendor) => setF({ ...f, vendor })} error={errors.vendor} maxLength={80} />
          <SelectInput id="ex-cat" label="Category" value={f.category} onChange={(category) => setF({ ...f, category })} options={(Object.keys(expenseCategoryLabel) as (keyof typeof expenseCategoryLabel)[]).map((k) => ({ value: k, label: expenseCategoryLabel[k] }))} />
          <DateInput id="ex-on" label="Paid on" value={f.on} onChange={(on) => setF({ ...f, on })} error={errors.on} />
          {b.locations.length > 1 ? <SelectInput id="ex-loc" label="Location" value={f.locationId} onChange={(locationId) => setF({ ...f, locationId })} options={b.locations.filter((l) => !l.paused).map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
          <TextInput id="ex-amt" label={`Amount with tax (${b.currency})`} value={f.amount} onChange={(amount) => setF({ ...f, amount })} error={local.amount ?? errors.amountMinor} />
          <TextInput id="ex-tax" label="Of which tax (optional)" value={f.tax} onChange={(tax) => setF({ ...f, tax })} error={local.tax ?? errors.taxMinor} />
        </div>
        <TextInput id="ex-desc" label="What for (optional)" value={f.description} onChange={(description) => setF({ ...f, description })} maxLength={300} />
        <div className="space-y-1">
          <Label htmlFor="ex-file">Receipt (photo or PDF, optional)</Label>
          <Input id="ex-file" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <p className="text-sm text-muted-foreground">Up to 25 MB.</p>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Pay ---------------------------------------------------------------------------------------------------------------------

export function PayScreen({ business: b, run: r, today }: { business: Business; run: PayRun; today: string }) {
  const write = useAdminWrite();
  const base = `/business/${b.slug}/finance/pay`;
  const weekOver = r.weekEnd < today;
  const h = (m: number) => (m ? hoursLabel(m) : "–");
  const columns: DataColumn<PayRun["lines"][number]>[] = [
    { id: "who", header: "Person", cell: (l) => <span className="flex flex-col"><span className="font-medium">{l.memberName}</span><span className="text-sm text-muted-foreground">{l.jobTitle}</span></span> },
    { id: "rate", header: "Rate", align: "end", cell: (l) => (l.hourlyRate.amountMinor ? <span><MoneyText value={l.hourlyRate} />/h</span> : <Badge variant="destructive">No rate set</Badge>) },
    { id: "reg", header: "Regular", align: "end", cell: (l) => h(l.regularMinutes) },
    { id: "ot", header: "Overtime", align: "end", cell: (l) => h(l.overtimeMinutes) },
    { id: "regpay", header: "Regular pay", align: "end", cell: (l) => <MoneyText value={l.regularPay} />, hideOnMobile: true },
    { id: "otpay", header: `Overtime pay (×${r.rules.overtimeMultiplier})`, align: "end", cell: (l) => <MoneyText value={l.overtimePay} />, hideOnMobile: true },
    { id: "gross", header: "Gross", align: "end", cell: (l) => <MoneyText value={l.gross} className="font-semibold" /> },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink variant="outline" size="sm" href={`${base}?week=${addDays(r.weekStart, -7)}`} aria-label="Previous week">
          <ChevronLeftIcon aria-hidden />
        </ButtonLink>
        <p className="font-medium">
          Week of {fmtDate(r.weekStart, "dayMonth")} – {fmtDate(r.weekEnd, "dayMonth")}
        </p>
        <ButtonLink variant="outline" size="sm" href={`${base}?week=${addDays(r.weekStart, 7)}`} aria-label="Next week">
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
        {r.status === "finalised" ? <StatusBadge status="closed" label="Finalised" /> : <StatusBadge status="draft" label="Draft" />}
      </div>
      <StatGroup
        label="Pay summary"
        stats={[
          { label: "Gross pay", href: `${base}?week=${r.weekStart}`, value: moneyOf(b, r.totals.gross.amountMinor), hint: `${r.lines.length} ${r.lines.length === 1 ? "person" : "people"}` },
          { label: "Regular hours", href: `/business/${b.slug}/schedule/timesheets?week=${r.weekStart}`, value: hoursLabel(r.totals.regularMinutes) },
          { label: "Overtime hours", href: `/business/${b.slug}/schedule/timesheets?week=${r.weekStart}`, value: hoursLabel(r.totals.overtimeMinutes), hint: `After ${r.rules.overtimeAfterHours} h a week, at ×${r.rules.overtimeMultiplier}` },
        ]}
      />
      {r.finalised ? (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>Finalised by {r.finalised.by}</AlertTitle>
          <AlertDescription>These figures are locked, even if a timesheet changes later. Pay is made outside CollabMint.</AlertDescription>
        </Alert>
      ) : null}
      {r.waiting.length ? (
        <Alert>
          <CalendarCheckIcon aria-hidden />
          <AlertTitle>
            {r.waiting.length} timesheet{r.waiting.length === 1 ? "" : "s"} not approved yet
          </AlertTitle>
          <AlertDescription>
            <p>Only approved timesheets are paid: {r.waiting.map((w) => w.memberName).join(", ")}.</p>
            <Link href={`/business/${b.slug}/schedule/timesheets?week=${r.weekStart}`} className="font-medium text-primary underline-offset-4 hover:underline">
              Open timesheets for this week
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}
      <Toolbar>
        <p className="text-sm text-muted-foreground">Hours come from approved timesheets; rates from each person&rsquo;s pay rate.</p>
        <div className="flex gap-2 sm:ml-auto">
          {r.lines.length ? (
            <Button variant="outline" onClick={() => downloadCsv(`${b.slug}-pay-${r.weekStart}.csv`, ["Person", "Rate", "Regular hours", "Overtime hours", "Regular pay", "Overtime pay", "Gross", "Currency"], r.lines.map((l) => [l.memberName, fromMinor(l.hourlyRate.amountMinor), (l.regularMinutes / 60).toFixed(2), (l.overtimeMinutes / 60).toFixed(2), fromMinor(l.regularPay.amountMinor), fromMinor(l.overtimePay.amountMinor), fromMinor(l.gross.amountMinor), l.gross.currency]))}>
              <DownloadIcon aria-hidden />
              Export CSV
            </Button>
          ) : null}
          {can(b, "finance.manage") && r.status === "draft" ? (
            weekOver && r.lines.length ? (
              <ConfirmDialog
                trigger={
                  <Button>
                    <LockIcon aria-hidden />
                    Finalise pay
                  </Button>
                }
                title="Finalise this week's pay?"
                description={`Locks ${moneyOf(b, r.totals.gross.amountMinor)} for ${r.lines.length} ${r.lines.length === 1 ? "person" : "people"}.${r.waiting.length ? ` ${r.waiting.length} unapproved timesheet${r.waiting.length === 1 ? " is" : "s are"} left out.` : ""}`}
                confirmLabel="Finalise"
                onConfirm={async () => Boolean(await write.run(() => finalisePayAction(b.id, r.weekStart), { success: "Pay finalised" }))}
              />
            ) : (
              <Button disabled title={weekOver ? "Approve a timesheet first" : "The week isn't over yet"}>
                <LockIcon aria-hidden />
                Finalise pay
              </Button>
            )
          ) : null}
        </div>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={r.lines}
        getRowId={(l) => l.memberId}
        caption={`Pay for the week of ${r.weekStart}`}
        footer={r.lines.length ? { who: <span className="font-semibold">Total</span>, reg: h(r.totals.regularMinutes), ot: h(r.totals.overtimeMinutes), gross: <MoneyText value={r.totals.gross} className="font-semibold" /> } : undefined}
        empty={<EmptyState icon={WalletIcon} title="Nothing to pay yet" description={r.waiting.length ? "Approve this week's timesheets and they show here." : "Nobody has hours this week."} />}
      />
    </div>
  );
}
