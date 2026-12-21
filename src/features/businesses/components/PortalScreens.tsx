"use client";

// Customer Portal: a client's own jobs and their status, bookings, quotes, invoices and forms to fill in. They can
// request a service, accept or decline a sent quote, and fill in customer forms on their jobs. Nothing else is visible.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarIcon, ClipboardListIcon, FileTextIcon, ReceiptIcon, SendIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateInput, SelectInput, TextArea, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { formatInZone } from "@/lib/format/date";
import type { Business, CustomerPortal, JobForm, Quote } from "@/lib/api/domains/businesses/types";
import { createRequestAction, decideQuoteAction, submitJobFormAction } from "../actions";
import { bookingBadge, invoiceBadge, jobBadge, preferredTimeLabel, quoteBadge, requestBadge } from "../labels";
import { FormDialog, JobSteps, LinesTable } from "./SalesBits";

export function PortalHome({ business: b, portal: p }: { business: Business; portal: CustomerPortal }) {
  const router = useRouter();
  const [filling, setFilling] = useState<{ jobId: string; form: JobForm } | null>(null);
  const base = `/business/${b.slug}/portal`;
  const tz = b.timeZone;
  const waitingQuotes = p.quotes.filter((q) => q.status === "sent");
  const owed = p.invoices.filter((i) => ["sent", "partially_paid", "overdue"].includes(i.status));
  return (
    <div className="space-y-6">
      <p className="text-muted-foreground">
        You&rsquo;re signed in to {b.name}&rsquo;s Customer Portal for {p.client.name}. You see only your own jobs, quotes and invoices.
      </p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`${base}/request`}>
          <SendIcon aria-hidden />
          Request a service
        </ButtonLink>
        {waitingQuotes.length ? (
          <ButtonLink variant="outline" href={`${base}/quotes`}>
            {waitingQuotes.length} quote{waitingQuotes.length === 1 ? "" : "s"} to answer
          </ButtonLink>
        ) : null}
        {owed.length ? (
          <ButtonLink variant="outline" href={`${base}/invoices`}>
            {owed.length} invoice{owed.length === 1 ? "" : "s"} to pay
          </ButtonLink>
        ) : null}
      </div>
      {p.formsToFill.length ? (
        <SectionCard title="Forms waiting for you">
          <ul className="divide-y">
            {p.formsToFill.map((f) => (
              <li key={`${f.jobId}-${f.form.formId}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="block font-medium">{f.form.name}</span>
                  <span className="block text-sm text-muted-foreground">For job {f.jobNumber}</span>
                </span>
                <Button size="sm" onClick={() => setFilling({ jobId: f.jobId, form: f.form })}>
                  <ClipboardListIcon aria-hidden />
                  Fill in
                </Button>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
      <SectionCard title="Your jobs">
        {p.jobs.length ? (
          <ul className="divide-y">
            {p.jobs.map((j) => (
              <li key={j.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="block font-medium">
                      {j.number} · {j.title}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {j.start ? formatInZone(j.start, "datetime", tz) : "Date to be agreed"}
                      {j.staff.length ? ` · ${j.staff.map((s) => s.name.split(" ")[0]).join(", ")}` : ""}
                    </span>
                  </span>
                  <StatusBadge size="sm" {...jobBadge[j.status]} />
                </div>
                <JobSteps status={j.status} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={CalendarIcon} title="No jobs yet" description="Request a service and it shows here once it's scheduled." action={<ButtonLink href={`${base}/request`}>Request a service</ButtonLink>} />
        )}
      </SectionCard>
      {p.bookings.length ? (
        <SectionCard title="Other visits">
          <ul className="divide-y">
            {p.bookings.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="block font-medium">{x.service}</span>
                  <span className="block text-sm text-muted-foreground">{formatInZone(x.start, "datetime", tz)}</span>
                </span>
                <StatusBadge size="sm" {...bookingBadge[x.status]} />
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
      {p.requests.length ? (
        <SectionCard title="Your requests">
          <ul className="divide-y">
            {p.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="block font-medium">
                    {r.number} · {r.serviceName}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    Sent {fmtDate(r.createdAt.slice(0, 10), "dayMonth")}
                    {r.declineReason ? ` · ${r.declineReason}` : ""}
                  </span>
                </span>
                <StatusBadge size="sm" {...requestBadge[r.status]} />
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
      {filling ? (
        <FormDialog
          form={filling.form}
          onClose={() => setFilling(null)}
          onSubmit={async (answers, run) => {
            const r = await run(() => submitJobFormAction(b.id, filling.jobId, filling.form.formId, answers), { success: "Thanks, your answers were sent", refresh: false });
            if (r) {
              setFilling(null);
              router.refresh();
            }
          }}
        />
      ) : null}
    </div>
  );
}

export function PortalQuotes({ business: b, quotes }: { business: Business; quotes: Quote[] }) {
  const { run, pending, errors } = useAdminWrite();
  const [deciding, setDeciding] = useState<{ quote: Quote; decision: "accepted" | "declined" } | null>(null);
  const [note, setNote] = useState("");
  if (!quotes.length) return <EmptyState icon={FileTextIcon} title="No quotes yet" description={`When ${b.name} sends you a quote, it shows here for you to accept or decline.`} />;
  return (
    <div className="space-y-6">
      {quotes.map((q) => (
        <SectionCard
          key={q.id}
          title={`${q.number} · ${q.title}`}
          action={<StatusBadge size="sm" {...quoteBadge[q.status]} />}
        >
          <p className="mb-3 text-sm text-muted-foreground">
            Sent {fmtDate(q.issuedOn, "dayMonth")} · valid until {fmtDate(q.validUntil, "dayMonth")}
          </p>
          <LinesTable lines={q.lines} totals={q.totals} caption={`Lines on ${q.number}`} />
          {q.note ? <p className="mt-4 whitespace-pre-line rounded-control bg-muted p-3 text-sm">{q.note}</p> : null}
          {q.status === "sent" ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => setDeciding({ quote: q, decision: "accepted" })}>Accept quote</Button>
              <Button variant="outline" onClick={() => setDeciding({ quote: q, decision: "declined" })}>
                Decline
              </Button>
            </div>
          ) : q.decision ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {q.status === "declined" ? "Declined" : "Accepted"} on {fmtDate(q.decision.on, "dayMonth")}
              {q.jobNumber ? ` · scheduled as job ${q.jobNumber}` : ""}
            </p>
          ) : null}
        </SectionCard>
      ))}
      {deciding ? (
        <ResponsiveDialog
          open
          onOpenChange={(o) => !o && setDeciding(null)}
          title={deciding.decision === "accepted" ? `Accept ${deciding.quote.number}?` : `Decline ${deciding.quote.number}?`}
          description={deciding.decision === "accepted" ? `${b.name} will be in touch to schedule the work.` : `${b.name} sees your answer and any note.`}
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => decideQuoteAction(b.id, deciding.quote.id, deciding.decision, note, deciding.quote.version), { success: deciding.decision === "accepted" ? "Quote accepted" : "Quote declined" });
                if (r) {
                  setDeciding(null);
                  setNote("");
                }
              }}
            >
              {deciding.decision === "accepted" ? "Accept" : "Decline"}
            </SubmitButton>
          }
        >
          <TextArea id="pq-note" label="Note (optional)" value={note} onChange={setNote} error={errors.note} maxLength={500} />
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

export function PortalInvoices({ business: b, portal: p }: { business: Business; portal: CustomerPortal }) {
  const columns: DataColumn<CustomerPortal["invoices"][number]>[] = [
    { id: "number", header: "Invoice", cell: (i) => <span className="font-medium">{i.number}</span> },
    { id: "issued", header: "Issued", sortable: true, sortValue: (i) => i.issuedOn, cell: (i) => fmtDate(i.issuedOn, "dayMonth"), hideOnMobile: true },
    { id: "due", header: "Due", sortable: true, sortValue: (i) => i.dueOn, cell: (i) => <span className={i.status === "overdue" ? "font-medium text-destructive" : undefined}>{fmtDate(i.dueOn, "dayMonth")}</span> },
    { id: "total", header: "Total", align: "end", cell: (i) => <MoneyText value={i.totals.total} />, hideOnMobile: true },
    { id: "owed", header: "Owed", align: "end", cell: (i) => (i.status === "void" ? "–" : <MoneyText value={i.balance} />) },
    { id: "status", header: "Status", cell: (i) => <StatusBadge size="sm" {...invoiceBadge[i.status]} /> },
  ];
  const overdue = p.invoices.filter((i) => i.status === "overdue");
  return (
    <div className="space-y-6">
      {overdue.length ? (
        <Alert variant="destructive">
          <ReceiptIcon aria-hidden />
          <AlertTitle>{overdue.length === 1 ? "One invoice is overdue" : `${overdue.length} invoices are overdue`}</AlertTitle>
          <AlertDescription>Please pay by bank transfer using the invoice number as the reference, or contact {b.name}.</AlertDescription>
        </Alert>
      ) : null}
      <DataTable columns={columns} rows={p.invoices} getRowId={(i) => i.id} sortMode="client" caption="Your invoices" empty={<EmptyState icon={ReceiptIcon} title="No invoices yet" description={`Invoices from ${b.name} show here.`} />} />
      <p className="text-sm text-muted-foreground">You can&rsquo;t pay through this page. Payments you make are recorded by {b.name}.</p>
    </div>
  );
}

export function PortalRequest({ business: b, portal: p }: { business: Business; portal: CustomerPortal }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const services = p.services.filter((s) => s.active);
  const [f, setF] = useState({ serviceId: services[0]?.id ?? "", preferredDate: "", preferredTime: "any", details: "" });
  if (!services.length) return <EmptyState icon={SendIcon} title="Nothing to request right now" description={`${b.name} hasn't listed any services yet. Contact them directly.`} />;
  return (
    <SectionCard title="What do you need?">
      <div className="max-w-xl space-y-4">
        <SelectInput id="pr-svc" label="Service" value={f.serviceId} onChange={(serviceId) => setF({ ...f, serviceId })} options={services.map((s) => ({ value: s.id, label: s.name }))} error={errors.serviceId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput id="pr-date" label="Preferred date (optional)" value={f.preferredDate} onChange={(preferredDate) => setF({ ...f, preferredDate })} error={errors.preferredDate} description="Leave empty if any day works." />
          <SelectInput id="pr-time" label="Preferred time" value={f.preferredTime} onChange={(preferredTime) => setF({ ...f, preferredTime })} options={(Object.keys(preferredTimeLabel) as (keyof typeof preferredTimeLabel)[]).map((k) => ({ value: k, label: preferredTimeLabel[k] }))} />
        </div>
        <TextArea id="pr-details" label="Details" value={f.details} onChange={(details) => setF({ ...f, details })} error={errors.details} maxLength={1000} description="Rooms, access, anything the team should know." />
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton
            pending={pending}
            onClick={async () => {
              const r = await run(() => createRequestAction(b.id, f, key), { success: "Request sent", refresh: false });
              if (r) router.push(`/business/${b.slug}/portal`);
            }}
          >
            Send request
          </SubmitButton>
          <Link href={`/business/${b.slug}/portal`} className="text-sm text-primary underline-offset-4 hover:underline">
            Cancel
          </Link>
        </div>
      </div>
    </SectionCard>
  );
}
