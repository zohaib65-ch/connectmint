// BusinessConnect M4 Batch 3 mock: customers (profiles, contacts, notes, history, inquiries, follow-ups, appointments),
// services and bookings (catalogue, service requests, work orders with dispatch and a data-driven status flow,
// recurring contracts, digital forms, QR check-in at job sites), the Customer Portal, and money (quotes, invoices with
// line items and payments, expenses, pay from approved timesheets). Amounts are integer minor units in the business's
// currency. Quotes, invoices and work orders keep an append-only history of every state change.
// Same store, membership and permission checks as mock.ts; nothing here crosses businesses.

import "server-only";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { qrDataUrl } from "../../mock/demo-utils";
import { mockUploadUrl } from "../../mock/uploads";
import {
  seedAppointments,
  seedClientExtras,
  seedClientInvoices,
  seedContracts,
  seedExpenses,
  seedExtraServices,
  seedFollowUps,
  seedForms,
  seedInquiries,
  seedInvoicePayments,
  seedJobCodes,
  seedJobs,
  seedPayRates,
  seedPayRules,
  seedQuotes,
  seedResources,
  seedServiceForms,
  seedServiceMeta,
  seedServiceRequests,
  seedServices,
} from "@/demo-data/businesses";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import type { BusinessesApi } from "./contract";
import {
  businessesDb,
  checkVersion,
  DATE,
  has,
  inScope,
  memberName,
  moduleOn,
  need,
  nextDue,
  nextId,
  once,
  todayIn,
  weekStartOf,
  who,
  writableLocation,
  type StoredBooking,
  type StoredClient,
  type StoredMember,
  type Who,
} from "./mock";
import { timesheetOf } from "./mock-work";
import type {
  Appointment,
  AuditEntry,
  BusinessBooking,
  BusinessClient,
  ClientActivity,
  ClientContact,
  ClientInvoice,
  ClientProfile,
  DigitalForm,
  DispatchConflict,
  DispatchInput,
  Expense,
  FollowUp,
  FormField,
  Inquiry,
  JobForm,
  JobStatus,
  LineInput,
  LineItem,
  PayRun,
  Quote,
  RecurrenceRule,
  RecurringContract,
  Resource,
  ServiceItem,
  ServiceRequest,
  Totals,
  WorkOrder,
} from "./types";

type FieldError = { field: string; code: string; message: string };

// ---- Stored shapes ------------------------------------------------------------------------------------------------------

type StoredLine = { id: string; description: string; serviceId?: string; quantity: number; unitMinor: number; taxRateBps: number };
type StoredPayment = { id: string; on: string; amountMinor: number; method: "bank_transfer" | "card" | "cash" | "cheque"; reference?: string; by: string };
export type StoredInvoice = {
  id: string;
  businessId: string;
  number: string;
  clientId: string;
  locationId: string;
  issuedOn: string;
  dueOn: string;
  lines: StoredLine[];
  /** overdue and partly paid are worked out from the dates and payments. */
  status: "draft" | "sent" | "paid" | "void";
  payments: StoredPayment[];
  quoteId?: string;
  jobId?: string;
  history: AuditEntry[];
  version: number;
};
type StoredQuote = {
  id: string;
  businessId: string;
  number: string;
  title: string;
  clientId: string;
  locationId: string;
  issuedOn: string;
  validUntil: string;
  lines: StoredLine[];
  /** expired is worked out: sent and past its valid-until date. */
  status: "draft" | "sent" | "accepted" | "declined" | "invoiced";
  note?: string;
  requestId?: string;
  bookingId?: string;
  jobId?: string;
  invoiceId?: string;
  decision?: { by: string; on: string; note?: string };
  history: AuditEntry[];
  version: number;
};
type StoredService = { id: string; businessId: string; name: string; description?: string; category: string; minutes: number; priceMinor: number; taxRateBps: number; active: boolean; formIds: string[]; version: number };
type StoredForm = { id: string; businessId: string; name: string; description?: string; attachTo: DigitalForm["attachTo"]; audience: DigitalForm["audience"]; fields: FormField[]; active: boolean; version: number };
type StoredResponse = { id: string; jobId: string; formId: string; by: string; byCustomer: boolean; at: string; answers: { fieldId: string; value: string }[] };
type StoredJob = {
  id: string;
  businessId: string;
  number: string;
  title: string;
  clientId: string;
  serviceId?: string;
  locationId: string;
  siteAddress: string;
  start?: string;
  end?: string;
  staffIds: string[];
  resourceIds: string[];
  status: JobStatus;
  bookingId?: string;
  quoteId?: string;
  contractId?: string;
  requestId?: string;
  valueMinor: number;
  checkInCode: string;
  formIds: string[];
  instructions?: string;
  history: AuditEntry[];
  version: number;
};
type StoredCheckIn = { id: string; jobId: string; memberId: string; at: string; outAt?: string; method: "qr" | "app" };
type StoredRequest = Omit<ServiceRequest, "clientName" | "serviceName" | "jobId"> & { businessId: string; serviceName: string; jobId?: string };
type StoredContract = { id: string; businessId: string; number: string; clientId: string; serviceId: string; locationId: string; repeat: RecurrenceRule; startTime: string; startOn: string; endOn?: string; staffId?: string; priceMinor: number; status: RecurringContract["status"]; visitsDone: number; version: number };
type StoredInquiry = Omit<Inquiry, "assignee"> & { businessId: string; assigneeId?: string };
type StoredFollowUp = { id: string; businessId: string; title: string; clientId?: string; inquiryId?: string; dueOn: string; assigneeId?: string; note?: string; status: "open" | "done"; doneOn?: string; locationId: string; version: number };
type StoredAppointment = { id: string; businessId: string; clientId: string; title: string; kind: Appointment["kind"]; locationId: string; start: string; end: string; staffId?: string; status: Appointment["status"]; note?: string; version: number };
type StoredContact = ClientContact & { clientId: string };
type StoredNote = { id: string; clientId: string; body: string; by: string; at: string };
type StoredExpense = { id: string; businessId: string; on: string; category: Expense["category"]; vendor: string; description?: string; amountMinor: number; taxMinor: number; locationId: string; jobId?: string; receipt?: { name: string; url: string }; byId: string; status: Expense["status"]; decision?: Expense["decision"]; version: number };
type StoredPayRun = { businessId: string; weekStart: string; snapshot: PayRun };

// ---- Build (called from mock.ts build(), so it can't call businessesDb()) -----------------------------------------------

type BuildCtx = {
  now: number;
  dayOf: (businessId: string, d: number) => string;
  tzOf: (businessId: string) => string;
  clients: Map<string, StoredClient>;
  bookings: Map<string, StoredBooking>;
  members: Map<string, StoredMember>;
};

const iso = (ms: number) => new Date(ms).toISOString();
const lineOf = (id: string, l: { description: string; quantity: number; unitMinor: number; taxRateBps: number; serviceId?: string }): StoredLine => ({ id, description: l.description, quantity: l.quantity, unitMinor: l.unitMinor, taxRateBps: l.taxRateBps, serviceId: l.serviceId });

export function buildSales(ctx: BuildCtx) {
  const { now, dayOf, tzOf, clients, bookings, members } = ctx;
  const at = (businessId: string, d: number, hour = 9) => zonedToUtc(dayOf(businessId, d), `${String(hour).padStart(2, "0")}:00`, tzOf(businessId));
  const counters = new Map<string, number>([
    ["biz_harbor~wo", 508],
    ["biz_harbor~q", 1007],
    ["biz_harbor~sr", 304],
    ["biz_harbor~ct", 2],
  ]);

  const contacts = new Map<string, StoredContact>();
  const notes: StoredNote[] = [];
  for (const c of clients.values()) {
    const x = seedClientExtras[c.id];
    contacts.set(`cc_${c.id}_0`, { id: `cc_${c.id}_0`, clientId: c.id, name: c.contact, email: c.email, phone: c.phone, role: "Main contact", primary: true });
    x?.contacts?.forEach(([name, role, email, phone], i) => contacts.set(`cc_${c.id}_${i + 1}`, { id: `cc_${c.id}_${i + 1}`, clientId: c.id, name, role, email, phone, primary: false }));
    x?.notes?.forEach(([daysAgo, by, body], i) => notes.push({ id: `nt_${c.id}_${i}`, clientId: c.id, body, by, at: iso(now - daysAgo * 86_400_000) }));
    if (x) c.address = x.address;
  }

  const services = new Map<string, StoredService>();
  for (const [businessId, list] of Object.entries(seedServices))
    list.forEach((sv, i) => {
      const [id, category, taxRateBps, description] = seedServiceMeta[businessId]![i]!;
      services.set(id, { id, businessId, name: sv.name, description, category, minutes: sv.minutes, priceMinor: sv.priceMinor, taxRateBps, active: true, formIds: seedServiceForms[id] ?? [], version: 1 });
    });
  for (const sv of seedExtraServices) services.set(sv.id, { ...sv, formIds: seedServiceForms[sv.id] ?? [], version: 1 });
  const serviceByName = (businessId: string, name: string) => [...services.values()].find((s) => s.businessId === businessId && s.name === name);

  const resources = new Map<string, Resource & { businessId: string }>(seedResources.map((r) => [r.id, { ...r }]));

  const forms = new Map<string, StoredForm>();
  for (const f of seedForms) forms.set(f.id, { id: f.id, businessId: f.businessId, name: f.name, description: f.description, attachTo: f.attachTo, audience: f.audience, fields: f.fields.map((x, i) => ({ ...x, id: `${f.id}_f${i}` })), active: true, version: 1 });

  const inquiries = new Map<string, StoredInquiry>();
  for (const q of seedInquiries) inquiries.set(q.id, { id: q.id, businessId: q.businessId, name: q.name, email: q.email, phone: q.phone, clientId: q.clientId, locationId: q.locationId, channel: q.channel, serviceName: q.serviceName, message: q.message, receivedAt: iso(now - q.hoursAgo * 3_600_000), status: q.status, assigneeId: q.assigneeId, version: 1 });

  const followUps = new Map<string, StoredFollowUp>();
  for (const [id, title, clientId, inquiryId, dueD, assigneeId, note, done] of seedFollowUps) {
    const loc = clientId ? clients.get(clientId)!.locationId : inquiries.get(inquiryId!)!.locationId;
    followUps.set(id, { id, businessId: "biz_harbor", title, clientId: clientId ?? undefined, inquiryId: inquiryId ?? undefined, dueOn: dayOf("biz_harbor", dueD), assigneeId, note: note ?? undefined, status: done ? "done" : "open", doneOn: done ? dayOf("biz_harbor", dueD) : undefined, locationId: loc, version: 1 });
  }

  const appointments = new Map<string, StoredAppointment>();
  for (const [id, clientId, title, kind, d, hour, mins, staffId, status, note] of seedAppointments) {
    const c = clients.get(clientId)!;
    const start = at(c.businessId, d, hour);
    appointments.set(id, { id, businessId: c.businessId, clientId, title, kind, locationId: c.locationId, start, end: iso(Date.parse(start) + mins * 60_000), staffId: staffId ?? undefined, status, note: note ?? undefined, version: 1 });
  }

  const quotes = new Map<string, StoredQuote>();
  for (const q of seedQuotes) {
    const c = clients.get(q.clientId)!;
    const issuedOn = dayOf(c.businessId, q.issuedD);
    const history: AuditEntry[] = [{ id: `au_${q.id}_0`, at: at(c.businessId, q.issuedD, 9), by: "Claire Dubois", to: "draft", note: "Quote created" }];
    if (q.status !== "draft") history.push({ id: `au_${q.id}_1`, at: at(c.businessId, q.issuedD, 11), by: "Claire Dubois", from: "draft", to: "sent", note: `Sent to ${c.email}` });
    if (q.decidedD !== undefined) {
      const to = q.status === "declined" ? "declined" : "accepted";
      history.push({ id: `au_${q.id}_2`, at: at(c.businessId, q.decidedD, 15), by: q.id === "qt_hp_7" ? "Dana Fox (portal)" : "Claire Dubois", from: "sent", to, note: q.decisionNote });
    }
    if (q.status === "invoiced") history.push({ id: `au_${q.id}_3`, at: at(c.businessId, (q.decidedD ?? 0) + 1, 10), by: "Priyanka Nair", from: "accepted", to: "invoiced", note: "Converted to invoice" });
    quotes.set(q.id, {
      id: q.id,
      businessId: c.businessId,
      number: q.number,
      title: q.title,
      clientId: q.clientId,
      locationId: c.locationId,
      issuedOn,
      validUntil: dayOf(c.businessId, q.validD),
      lines: q.lines.map(([description, quantity, unitMinor, taxRateBps, serviceId], i) => lineOf(`ln_${q.id}_${i}`, { description, quantity, unitMinor, taxRateBps, serviceId })),
      status: q.status === "expired" ? "sent" : q.status,
      note: q.note,
      requestId: q.requestId,
      decision: q.decidedD !== undefined ? { by: q.id === "qt_hp_7" ? "Dana Fox" : "Claire Dubois", on: dayOf(c.businessId, q.decidedD), note: q.decisionNote } : undefined,
      history,
      version: 1,
    });
  }

  // Invoices (Batch 1 seed amounts are totals with 5% tax): one line each, paid ones carry a payment.
  const invoices = new Map<string, StoredInvoice>();
  seedClientInvoices.forEach(([clientId, monthOffset, amountMinor, seeded], i) => {
    const c = clients.get(clientId)!;
    const today = todayIn(tzOf(c.businessId), now);
    const [y, mo] = today.split("-").map(Number);
    const first = new Date(Date.UTC(y!, mo! - 1 + monthOffset, 1)).toISOString().slice(0, 10);
    const issuedOn = monthOffset === 0 ? addDaysToLocalDate(today, -(i % 3)) : addDaysToLocalDate(first, 2 + (i % 5));
    const number = `HP-${2400 + i + 1}`;
    const overdue = seeded === "overdue";
    const dueOn = overdue ? addDaysToLocalDate(today, -6 - (i % 5)) : addDaysToLocalDate(issuedOn, 30);
    const net = Math.round(amountMinor / 1.05);
    const month = new Date(`${first}T12:00:00Z`).toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
    const status = seeded === "overdue" ? "sent" : seeded;
    const id = `inv_${i + 1}`;
    const paidOn = addDaysToLocalDate(issuedOn, 12) > today ? today : addDaysToLocalDate(issuedOn, 12);
    const payments: StoredPayment[] =
      status === "paid"
        ? [{ id: `pay_${id}`, on: paidOn, amountMinor, method: i % 2 ? "card" : "bank_transfer", reference: `TT-${73100 + i}`, by: "Priyanka Nair" }]
        : (seedInvoicePayments[number] ?? []).map(([amt, d, method, reference], j) => ({ id: `pay_${id}_${j}`, on: dayOf(c.businessId, d), amountMinor: amt, method, reference, by: "Priyanka Nair" }));
    const ms = (date: string, h: number) => zonedToUtc(date, `${String(h).padStart(2, "0")}:00`, tzOf(c.businessId));
    const history: AuditEntry[] = [{ id: `au_${id}_0`, at: ms(issuedOn, 9), by: "Priyanka Nair", to: "draft", note: "Invoice created" }];
    if (status !== "draft") history.push({ id: `au_${id}_1`, at: ms(issuedOn, 10), by: "Priyanka Nair", from: "draft", to: "sent", note: `Sent to ${c.email}` });
    payments.forEach((p, j) => history.push({ id: `au_${id}_p${j}`, at: ms(p.on, 14), by: p.by, from: "sent", to: p.amountMinor >= amountMinor ? "paid" : "partially_paid", note: `Payment recorded (${p.method.replace("_", " ")})` }));
    if (status === "void") history.push({ id: `au_${id}_v`, at: ms(addDaysToLocalDate(issuedOn, 5), 12), by: "Claire Dubois", from: "sent", to: "void", note: "Client closed the account; nothing was delivered." });
    invoices.set(id, { id, businessId: c.businessId, number, clientId, locationId: c.locationId, issuedOn, dueOn, lines: [{ id: `ln_${id}_0`, description: `Cleaning services, ${month}`, quantity: 1, unitMinor: net, taxRateBps: 500 }], status, payments, history, version: 1 });
  });

  const requests = new Map<string, StoredRequest>();
  for (const r of seedServiceRequests) {
    const c = clients.get(r.clientId)!;
    const sv = services.get(r.serviceId)!;
    requests.set(r.id, {
      id: r.id,
      businessId: c.businessId,
      number: r.number,
      clientId: r.clientId,
      serviceId: r.serviceId,
      serviceName: sv.name,
      locationId: c.locationId,
      preferredDate: r.preferredD !== undefined ? dayOf(c.businessId, r.preferredD) : undefined,
      preferredTime: r.preferredTime,
      details: r.details,
      source: r.source,
      status: r.status,
      createdAt: iso(now - r.hoursAgo * 3_600_000),
      by: r.by,
      quoteId: r.quoteId,
      jobId: r.jobId,
      declineReason: r.declineReason,
      version: 1,
    });
  }

  const jobs = new Map<string, StoredJob>();
  const responses: StoredResponse[] = [];
  const checkIns: StoredCheckIn[] = [];
  const FLOW: JobStatus[] = ["requested", "scheduled", "dispatched", "in_progress", "completed", "verified"];
  for (const j of seedJobs) {
    const c = clients.get(j.clientId)!;
    const sv = services.get(j.serviceId)!;
    let bookingId: string | undefined;
    let start: string | undefined;
    let end: string | undefined;
    if (j.bookingIndex !== undefined) {
      bookingId = `bk_${j.bookingIndex + 1}`;
      const bk = bookings.get(bookingId)!;
      start = bk.start;
      end = bk.end;
    } else if (j.when) {
      start = at(c.businessId, j.when[0], j.when[1]);
      end = iso(Date.parse(start) + 8 * 3_600_000);
      bookingId = `bk_${j.id}`;
      bookings.set(bookingId, { id: bookingId, businessId: c.businessId, clientId: c.id, service: sv.name, locationId: c.locationId, start, end, staffId: j.staffIds[0], status: j.staffIds.length ? "confirmed" : "requested", priceMinor: j.valueMinor, version: 1 });
    }
    const startMs = start ? Date.parse(start) : now - 2 * 86_400_000;
    const steps = FLOW.slice(0, FLOW.indexOf(j.status) + 1);
    const manager = c.locationId === "loc_hp_marina" ? "Ama Osei" : "Marcus Lee";
    const history: AuditEntry[] = steps.map((to, k) => {
      const when = to === "requested" ? startMs - 6 * 86_400_000 : to === "scheduled" ? startMs - 5 * 86_400_000 : to === "dispatched" ? startMs - 2 * 86_400_000 : to === "in_progress" ? Math.min(now - 60_000, startMs + 4 * 60_000) : to === "completed" ? Date.parse(end!) + 5 * 60_000 : Date.parse(end!) + 20 * 3_600_000;
      const note =
        to === "requested"
          ? j.quoteId
            ? `Created from quote ${quotes.get(j.quoteId)?.number}`
            : j.requestId
              ? `Created from service request ${requests.get(j.requestId)?.number}`
              : "Job created"
          : to === "dispatched"
            ? `Assigned ${j.staffIds.map((id) => members.get(id)?.name).join(", ")}`
            : to === "in_progress"
              ? `${members.get(j.staffIds[0]!)?.name} checked in with the job QR code`
              : undefined;
      const by = to === "in_progress" || to === "completed" ? (members.get(j.staffIds[0]!)?.name ?? manager) : manager;
      return { id: `au_${j.id}_${k}`, at: iso(when), by, from: k ? steps[k - 1] : undefined, to, note };
    });
    jobs.set(j.id, {
      id: j.id,
      businessId: c.businessId,
      number: j.number,
      title: sv.name,
      clientId: c.id,
      serviceId: sv.id,
      locationId: c.locationId,
      siteAddress: seedClientExtras[c.id]?.address ?? c.name,
      start,
      end,
      staffIds: [...j.staffIds],
      resourceIds: [...j.resourceIds],
      status: j.status,
      bookingId,
      quoteId: j.quoteId,
      requestId: j.requestId,
      valueMinor: j.valueMinor,
      checkInCode: seedJobCodes[j.id] ?? `JOB-${j.number.slice(3)}-X0`,
      formIds: [...sv.formIds],
      instructions: j.instructions,
      history,
      version: 1,
    });
    if (["in_progress", "completed", "verified"].includes(j.status) && start) {
      const inAt = Math.min(now - 60_000, Date.parse(start) + 4 * 60_000);
      for (const sid of j.staffIds) checkIns.push({ id: `jc_${j.id}_${sid}`, jobId: j.id, memberId: sid, at: iso(inAt), outAt: j.status === "in_progress" ? undefined : iso(Date.parse(end!) + 3 * 60_000), method: "qr" });
    }
    for (const [formId, r] of Object.entries(j.filled ?? {})) {
      const f = forms.get(formId)!;
      responses.push({ id: `fr_${j.id}_${formId}`, jobId: j.id, formId, by: r.customer ? r.by : (members.get(r.by)?.name ?? r.by), byCustomer: Boolean(r.customer), at: iso(Math.min(now - 30_000, (start ? Date.parse(start) : now) + (r.customer ? 26 : 0.1) * 3_600_000)), answers: f.fields.map((fl, k) => ({ fieldId: fl.id, value: r.answers[k] ?? "" })).filter((a) => a.value) });
    }
  }
  // The accepted Bay Square estimate was turned into the booking and job above.
  const q3 = quotes.get("qt_hp_3")!;
  Object.assign(q3, { bookingId: "bk_wo_hp_2", jobId: "wo_hp_2" });
  q3.history.push({ id: "au_qt_hp_3_4", at: iso(Date.parse(jobs.get("wo_hp_2")!.history[0]!.at)), by: "Marcus Lee", from: "accepted", to: "accepted", note: "Scheduled as booking and job WO-502" });
  // Q-1006 was invoiced after the job was verified.
  const q6 = quotes.get("qt_hp_6")!;
  const inv6: StoredInvoice = {
    id: "inv_q6",
    businessId: q6.businessId,
    number: `HP-${2400 + seedClientInvoices.length + 1}`,
    clientId: q6.clientId,
    locationId: q6.locationId,
    issuedOn: dayOf(q6.businessId, -1),
    dueOn: dayOf(q6.businessId, 29),
    lines: q6.lines.map((l, i) => ({ ...l, id: `ln_inv_q6_${i}` })),
    status: "sent",
    payments: [],
    quoteId: q6.id,
    jobId: "wo_hp_6",
    history: [
      { id: "au_inv_q6_0", at: at(q6.businessId, -1, 10), by: "Priyanka Nair", to: "draft", note: `Converted from quote ${q6.number}` },
      { id: "au_inv_q6_1", at: at(q6.businessId, -1, 11), by: "Priyanka Nair", from: "draft", to: "sent", note: "Sent to peter@myc.example" },
    ],
    version: 1,
  };
  invoices.set(inv6.id, inv6);
  Object.assign(q6, { invoiceId: inv6.id, jobId: "wo_hp_6" });

  const contracts = new Map<string, StoredContract>();
  for (const c of seedContracts) {
    const cl = clients.get(c.clientId)!;
    contracts.set(c.id, { id: c.id, businessId: cl.businessId, number: c.number, clientId: c.clientId, serviceId: c.serviceId, locationId: cl.locationId, repeat: { every: c.every, weekdays: c.weekdays, dayOfMonth: c.dayOfMonth }, startTime: c.startTime, startOn: dayOf(cl.businessId, c.startD), endOn: c.endD !== undefined ? dayOf(cl.businessId, c.endD) : undefined, staffId: c.staffId, priceMinor: c.priceMinor, status: c.status, visitsDone: c.visitsDone, version: 1 });
  }

  const expenses = new Map<string, StoredExpense>();
  for (const x of seedExpenses)
    expenses.set(x.id, {
      id: x.id,
      businessId: x.businessId,
      on: dayOf(x.businessId, x.d),
      category: x.category,
      vendor: x.vendor,
      description: x.description,
      amountMinor: x.amountMinor,
      taxMinor: x.taxMinor,
      locationId: x.locationId,
      jobId: x.jobId,
      receipt: x.receipt ? { name: x.receipt, url: "/mock/admin/invoice-sample.pdf" } : undefined,
      byId: x.byId,
      status: x.status,
      decision: x.status === "submitted" ? undefined : { by: "Priyanka Nair", on: dayOf(x.businessId, x.d + 1), note: x.note },
      version: 1,
    });

  const sales = {
    counters,
    contacts,
    notes,
    services,
    resources,
    forms,
    inquiries,
    followUps,
    appointments,
    quotes,
    invoices,
    requests,
    jobs,
    responses,
    checkIns,
    contracts,
    expenses,
    payRates: new Map(Object.entries(seedPayRates)),
    payRules: new Map(Object.entries(seedPayRules)),
    payRuns: new Map<string, StoredPayRun>(),
  };
  for (const c of contracts.values()) materialize(sales, bookings, c, todayIn(tzOf(c.businessId), now), tzOf(c.businessId), (id) => members.get(id)?.name ?? "", "Recurring contract");
  void serviceByName;
  return sales;
}
type Sales = ReturnType<typeof buildSales>;
const sales = (): Sales => businessesDb().sales;

// ---- Small helpers ------------------------------------------------------------------------------------------------------

const money = (w: Who, amountMinor: number) => ({ amountMinor, currency: w.b.currency });
const prefixOf = (w: Who) =>
  w.b.name
    .split(/\s+/)
    .filter((x) => /^[A-Za-z]/.test(x))
    .map((x) => x[0]!.toUpperCase())
    .join("")
    .slice(0, 3) || "CM";
function nextNumber(s: Sales, businessId: string, kind: "wo" | "q" | "sr" | "ct" | "inv", start: number) {
  const k = `${businessId}~${kind}`;
  const n = (s.counters.get(k) ?? start) + 1;
  s.counters.set(k, n);
  return n;
}
const audit = (w: Who, from: string | undefined, to: string, note?: string): AuditEntry => ({ id: nextId("au"), at: new Date().toISOString(), by: w.m.name, from, to, note });
const dateOf = (w: Who, isoString: string) => localDateInZone(new Date(isoString), w.b.timeZone);
const canSeeMoney = (w: Who) => w.perms.includes("finance.view") || w.perms.includes("bookings.manage");
const canQuote = (w: Who) => w.perms.includes("finance.manage") || w.perms.includes("bookings.manage");
const isCustomer = (w: Who) => w.m.role === "customer";
const clientOf = (w: Who, clientId: string) => {
  const c = businessesDb().clients.get(clientId);
  if (!c || c.businessId !== w.b.id) throw notFound();
  if (isCustomer(w) ? w.m.clientId !== c.id : !w.scope.includes(c.locationId)) throw notFound();
  return c;
};
/** Quotes live in Bookings (estimates) and Finance; either module on is enough. */
function quotesOn(w: Who) {
  if (w.features.includes("invoicing") && w.b.modules.includes("invoicing")) return;
  moduleOn(w, "bookings");
}
const errorsOr = (errors: FieldError[]) => {
  if (errors.length) throw validation(errors);
};

function totalsOf(w: Who, lines: StoredLine[]): Totals {
  const subtotal = lines.reduce((n, l) => n + Math.round(l.quantity * l.unitMinor), 0);
  const tax = lines.reduce((n, l) => n + Math.round((Math.round(l.quantity * l.unitMinor) * l.taxRateBps) / 10_000), 0);
  return { subtotal: money(w, subtotal), tax: money(w, tax), total: money(w, subtotal + tax) };
}
const toLines = (w: Who, lines: StoredLine[]): LineItem[] =>
  lines.map((l) => ({ id: l.id, description: l.description, serviceId: l.serviceId, quantity: l.quantity, unit: money(w, l.unitMinor), taxRateBps: l.taxRateBps, amount: money(w, Math.round(l.quantity * l.unitMinor)) }));
function checkLines(lines: LineInput[] | undefined): FieldError[] {
  if (!lines?.length) return [{ field: "lines", code: "required", message: "Add at least one line." }];
  const bad = lines.findIndex((l) => !has(l.description) || !(l.quantity > 0 && l.quantity <= 10_000) || !(Number.isInteger(l.unitMinor) && l.unitMinor >= 0) || !(Number.isInteger(l.taxRateBps) && l.taxRateBps >= 0 && l.taxRateBps <= 5_000));
  return bad >= 0 ? [{ field: "lines", code: "invalid", message: `Line ${bad + 1}: enter a description, a quantity above 0, a price and a tax rate up to 50%.` }] : [];
}
const storeLines = (lines: LineInput[]) => lines.map((l) => lineOf(nextId("ln"), { ...l, description: l.description.trim() }));

/** Total of an invoice in minor units (used by the dashboard and reports in mock.ts). */
export const invoiceTotalMinor = (i: StoredInvoice) => i.lines.reduce((n, l) => n + Math.round(l.quantity * l.unitMinor) + Math.round((Math.round(l.quantity * l.unitMinor) * l.taxRateBps) / 10_000), 0);
const paidMinor = (i: StoredInvoice) => i.payments.reduce((n, p) => n + p.amountMinor, 0);

export function invoiceStatusOf(w: Who, i: StoredInvoice): ClientInvoice["status"] {
  if (i.status !== "sent") return i.status;
  const balance = invoiceTotalMinor(i) - paidMinor(i);
  if (balance <= 0) return "paid";
  if (i.dueOn < w.today) return "overdue";
  return paidMinor(i) > 0 ? "partially_paid" : "sent";
}
export function toInvoice(w: Who, i: StoredInvoice): ClientInvoice {
  const s = sales();
  const totals = totalsOf(w, i.lines);
  const paid = paidMinor(i);
  const q = i.quoteId ? s.quotes.get(i.quoteId) : undefined;
  const j = i.jobId ? s.jobs.get(i.jobId) : undefined;
  return {
    id: i.id,
    number: i.number,
    clientId: i.clientId,
    clientName: businessesDb().clients.get(i.clientId)?.name ?? "Client",
    locationId: i.locationId,
    issuedOn: i.issuedOn,
    dueOn: i.dueOn,
    amount: totals.total,
    lines: toLines(w, i.lines),
    totals,
    paid: money(w, paid),
    balance: money(w, i.status === "void" ? 0 : Math.max(0, totals.total.amountMinor - paid)),
    payments: i.payments.map((p) => ({ id: p.id, on: p.on, amount: money(w, p.amountMinor), method: p.method, reference: p.reference, by: p.by })).sort((a, b) => b.on.localeCompare(a.on)),
    status: invoiceStatusOf(w, i),
    quoteId: q?.id,
    quoteNumber: q?.number,
    jobId: j?.id,
    jobNumber: j?.number,
    history: [...i.history].reverse(),
    version: i.version,
  };
}
export function visibleInvoices(w: Who, locationId: string | null) {
  const locs = inScope(w, locationId);
  return [...sales().invoices.values()].filter((i) => i.businessId === w.b.id && locs.includes(i.locationId)).sort((a, b) => b.issuedOn.localeCompare(a.issuedOn) || b.number.localeCompare(a.number));
}
export const clientInvoices = (clientId: string) => [...sales().invoices.values()].filter((i) => i.clientId === clientId);
export const paidInvoiceMinor = (i: StoredInvoice) => (i.status === "void" ? 0 : paidMinor(i));

export function toClient(w: Who, c: StoredClient): BusinessClient {
  const db = businessesDb();
  const s = sales();
  const { businessId: _b, ...rest } = c;
  void _b;
  const fus = [...s.followUps.values()].filter((f) => f.clientId === c.id && f.status === "open");
  return {
    ...rest,
    bookings: [...db.bookings.values()].filter((x) => x.clientId === c.id && x.status !== "cancelled").length,
    lifetimeMinor: clientInvoices(c.id).reduce((n, i) => n + paidInvoiceMinor(i), 0),
    portal: [...db.members.values()].some((m) => m.clientId === c.id && m.status === "active"),
    followUps: { open: fus.length, overdue: fus.filter((f) => f.dueOn < w.today).length },
    balanceMinor: clientInvoices(c.id).reduce((n, i) => n + (i.status === "sent" ? Math.max(0, invoiceTotalMinor(i) - paidMinor(i)) : 0), 0),
  };
}
/** The job on a booking, for the bookings list. */
export function jobOfBooking(bookingId: string): BusinessBooking["job"] {
  const j = [...sales().jobs.values()].find((x) => x.bookingId === bookingId);
  return j ? { id: j.id, number: j.number, status: j.status } : undefined;
}

// ---- Quotes ---------------------------------------------------------------------------------------------------------------

const quoteStatusOf = (w: Who, q: StoredQuote): Quote["status"] => (q.status === "sent" && q.validUntil < w.today ? "expired" : q.status);
function toQuote(w: Who, q: StoredQuote): Quote {
  const s = sales();
  const j = q.jobId ? s.jobs.get(q.jobId) : undefined;
  const i = q.invoiceId ? s.invoices.get(q.invoiceId) : undefined;
  return {
    id: q.id,
    number: q.number,
    title: q.title,
    clientId: q.clientId,
    clientName: businessesDb().clients.get(q.clientId)?.name ?? "Client",
    locationId: q.locationId,
    issuedOn: q.issuedOn,
    validUntil: q.validUntil,
    lines: toLines(w, q.lines),
    totals: totalsOf(w, q.lines),
    status: quoteStatusOf(w, q),
    note: q.note,
    requestId: q.requestId,
    bookingId: q.bookingId,
    jobId: j?.id,
    jobNumber: j?.number,
    invoiceId: i?.id,
    invoiceNumber: i?.number,
    decision: q.decision,
    history: [...q.history].reverse(),
    version: q.version,
  };
}
function quoteIn(w: Who, quoteId: string) {
  const q = sales().quotes.get(quoteId);
  if (!q || q.businessId !== w.b.id) throw notFound();
  if (isCustomer(w) ? q.clientId !== w.m.clientId || q.status === "draft" : !w.scope.includes(q.locationId)) throw notFound();
  return q;
}

// ---- Jobs -----------------------------------------------------------------------------------------------------------------

/**
 * The work-order flow (data-driven): each status, where it can go next and what must be true first. The UI reads the
 * same rules through `next` on each job, so a button is never offered for a move the API would refuse.
 */
const JOB_FLOW: Record<JobStatus, JobStatus[]> = {
  requested: ["scheduled"],
  scheduled: ["dispatched", "requested"],
  dispatched: ["in_progress", "scheduled"],
  in_progress: ["completed"],
  completed: ["verified", "in_progress"],
  verified: [],
};
function guard(w: Who, j: StoredJob, to: JobStatus): string | null {
  const staffOnJob = j.staffIds.includes(w.m.id);
  const manager = w.perms.includes("bookings.manage");
  if (!JOB_FLOW[j.status].includes(to)) return `A job that is ${j.status.replace("_", " ")} can't move to ${to.replace("_", " ")}.`;
  if (to === "scheduled" && !j.start) return "Choose a date and time first (Dispatch).";
  if (to === "dispatched" && !j.staffIds.length) return "Assign at least one person first.";
  if (to === "in_progress" && !manager && !staffOnJob) return "Only the people on this job can start it.";
  if (to === "completed") {
    if (!manager && !staffOnJob) return "Only the people on this job, or a manager, can complete it.";
    const missing = jobForms(w, j).filter((f) => f.audience === "staff" && !f.response && f.fields.some((x) => x.required));
    if (missing.length) return `Fill in ${missing.map((f) => `“${f.name}”`).join(" and ")} first.`;
    if (sales().checkIns.some((c) => c.jobId === j.id && !c.outAt) && !manager && !staffOnJob) return "Someone is still checked in.";
  }
  if (to === "verified") {
    if (!manager) return "Only a manager can verify a job.";
    if (staffOnJob) return "Someone else has to verify work you did.";
  }
  if (["requested", "scheduled"].includes(to) && j.status !== "requested" && !manager) return "Only a manager can change the schedule.";
  return null;
}
function jobForms(w: Who, j: StoredJob): JobForm[] {
  const s = sales();
  return j.formIds.flatMap((fid) => {
    const f = s.forms.get(fid);
    if (!f) return [];
    const r = s.responses.find((x) => x.jobId === j.id && x.formId === fid);
    return [
      {
        formId: f.id,
        name: f.name,
        attachTo: f.attachTo,
        audience: f.audience,
        fields: f.fields.map((x) => ({ ...x })),
        response: r ? { id: r.id, by: r.by, byCustomer: r.byCustomer, at: r.at, answers: r.answers.map((a) => ({ fieldId: a.fieldId, label: f.fields.find((x) => x.id === a.fieldId)?.label ?? "", value: a.value })) } : undefined,
      },
    ];
  });
}
function toJob(w: Who, j: StoredJob): WorkOrder {
  const s = sales();
  const db = businessesDb();
  const customer = isCustomer(w);
  const showCode = !customer && (j.staffIds.includes(w.m.id) || w.perms.includes("bookings.manage"));
  const ins = s.checkIns.filter((c) => c.jobId === j.id).sort((a, b) => a.at.localeCompare(b.at));
  const inv = [...s.invoices.values()].find((i) => i.jobId === j.id && i.status !== "void");
  return {
    id: j.id,
    number: j.number,
    title: j.title,
    clientId: j.clientId,
    clientName: db.clients.get(j.clientId)?.name ?? "Client",
    serviceId: j.serviceId,
    locationId: j.locationId,
    siteAddress: j.siteAddress,
    start: j.start,
    end: j.end,
    staff: j.staffIds.map((id) => ({ id, name: memberName(id) })),
    resources: customer ? [] : j.resourceIds.map((id) => ({ id, name: s.resources.get(id)?.name ?? "Resource" })),
    status: j.status,
    bookingId: j.bookingId,
    quoteId: j.quoteId,
    quoteNumber: j.quoteId ? s.quotes.get(j.quoteId)?.number : undefined,
    contractId: j.contractId,
    requestId: j.requestId,
    invoiceId: customer ? undefined : inv?.id,
    value: money(w, j.valueMinor),
    checkInCode: showCode ? j.checkInCode : undefined,
    checkInQrUrl: showCode ? qrDataUrl(j.checkInCode) : undefined,
    onSite: ins.some((c) => !c.outAt),
    checkIns: customer ? [] : ins.map((c) => ({ id: c.id, member: { id: c.memberId, name: memberName(c.memberId) }, at: c.at, outAt: c.outAt, method: c.method })),
    forms: jobForms(w, j).filter((f) => !customer || f.audience === "customer"),
    instructions: j.instructions,
    history: customer ? [...j.history].reverse().map((h) => ({ ...h, by: h.by, note: undefined })) : [...j.history].reverse(),
    version: j.version,
    next: customer ? [] : JOB_FLOW[j.status].map((to) => ({ status: to, blockedBy: guard(w, j, to) })),
  };
}
function visibleJobs(w: Who, locationId: string | null) {
  const locs = inScope(w, locationId);
  const all = w.perms.includes("bookings.manage") || w.perms.includes("finance.view");
  return [...sales().jobs.values()]
    .filter((j) => j.businessId === w.b.id && locs.includes(j.locationId) && (all || j.staffIds.includes(w.m.id)))
    .sort((a, b) => (a.start ?? "9999").localeCompare(b.start ?? "9999"));
}
function jobIn(w: Who, jobId: string) {
  const j = sales().jobs.get(jobId);
  if (!j || j.businessId !== w.b.id) throw notFound();
  if (isCustomer(w)) {
    if (j.clientId !== w.m.clientId) throw notFound();
    return j;
  }
  if (!w.scope.includes(j.locationId)) throw notFound();
  if (!w.perms.includes("bookings.manage") && !w.perms.includes("finance.view") && !j.staffIds.includes(w.m.id)) throw notFound();
  return j;
}
function setJobStatusTo(w: Who, j: StoredJob, to: JobStatus, note?: string) {
  const from = j.status;
  j.status = to;
  j.version++;
  j.history.push(audit(w, from, to, note));
  // The booking follows the job.
  const bk = j.bookingId ? businessesDb().bookings.get(j.bookingId) : undefined;
  if (bk) {
    if (to === "completed" || to === "verified") bk.status = "completed";
    else if (to === "dispatched" || to === "in_progress") bk.status = "confirmed";
    bk.version++;
  }
}

/** Creates the job (and its booking, when it has a time) for every visit of an active contract in the next 14 days. */
function materialize(s: Sales, bookings: Map<string, StoredBooking>, c: StoredContract, today: string, tz: string, nameOf: (id: string) => string, by: string) {
  if (c.status !== "active") return;
  const horizon = addDaysToLocalDate(today, 14);
  const sv = s.services.get(c.serviceId);
  if (!sv) return;
  let d = nextDue(c.repeat, c.startOn > today ? c.startOn : today);
  while (d <= horizon && (!c.endOn || d <= c.endOn)) {
    const id = `wo_${c.id}_${d}`;
    if (!s.jobs.has(id)) {
      const start = zonedToUtc(d, c.startTime, tz);
      const end = new Date(Date.parse(start) + sv.minutes * 60_000).toISOString();
      const bookingId = `bk_${c.id}_${d}`;
      bookings.set(bookingId, { id: bookingId, businessId: c.businessId, clientId: c.clientId, service: sv.name, locationId: c.locationId, start, end, staffId: c.staffId, status: c.staffId ? "confirmed" : "requested", priceMinor: c.priceMinor, version: 1 });
      const n = nextNumber(s, c.businessId, "wo", 500);
      const at = new Date().toISOString();
      const steps: JobStatus[] = c.staffId ? ["requested", "scheduled", "dispatched"] : ["requested", "scheduled"];
      s.jobs.set(id, {
        id,
        businessId: c.businessId,
        number: `WO-${n}`,
        title: sv.name,
        clientId: c.clientId,
        serviceId: sv.id,
        locationId: c.locationId,
        siteAddress: businessesDb_safeAddress(c.clientId) ?? "",
        start,
        end,
        staffIds: c.staffId ? [c.staffId] : [],
        resourceIds: [],
        status: steps[steps.length - 1]!,
        bookingId,
        contractId: c.id,
        valueMinor: c.priceMinor,
        checkInCode: `JOB-${n}-${String.fromCharCode(65 + (n % 26))}${n % 10}`,
        formIds: [...sv.formIds],
        history: steps.map((to, k) => ({ id: `au_${id}_${k}`, at, by, from: k ? steps[k - 1] : undefined, to, note: k === 0 ? `Visit from contract ${c.number}` : to === "dispatched" ? `Assigned ${nameOf(c.staffId!)}` : undefined })),
        version: 1,
      });
    }
    d = nextDue(c.repeat, addDaysToLocalDate(d, 1));
  }
}
/** During build the address is copied from the seed; later from the client record. */
function businessesDb_safeAddress(clientId: string) {
  return seedClientExtras[clientId]?.address;
}
function upkeep(w: Who) {
  const s = sales();
  const db = businessesDb();
  for (const c of s.contracts.values()) if (c.businessId === w.b.id) materialize(s, db.bookings, c, w.today, w.b.timeZone, memberName, "Recurring contract");
}

/** What stops these people and resources taking the job at that time (data-driven checks, all blocking). */
function dispatchConflicts(w: Who, j: StoredJob, staffIds: string[], resourceIds: string[], start: string, end: string): DispatchConflict[] {
  const s = sales();
  const db = businessesDb();
  const out: DispatchConflict[] = [];
  const date = dateOf(w, start);
  const label = (x: StoredJob) => `${x.number} ${x.title} for ${db.clients.get(x.clientId)?.name ?? "a client"}`;
  const busyJobs = [...s.jobs.values()].filter((x) => x.id !== j.id && x.businessId === w.b.id && x.start && x.end && x.start < end && x.end > start && !["requested", "verified"].includes(x.status));
  for (const id of staffIds) {
    const m = db.members.get(id);
    if (!m || m.businessId !== w.b.id || m.role === "customer" || m.status === "ended" || m.status === "invited") {
      out.push({ who: memberName(id) || "Someone", message: "isn't an active member of the team." });
      continue;
    }
    if (!m.locationIds.includes(j.locationId)) out.push({ who: m.name, message: `doesn't work at ${db.locations.get(j.locationId)?.name ?? "this location"}.` });
    const leave = [...db.leave.values()].find((l) => l.memberId === id && l.status === "approved" && l.from <= date && l.to >= date);
    if (leave) out.push({ who: m.name, message: `is on approved leave ${leave.from === leave.to ? `on ${leave.from}` : `from ${leave.from} to ${leave.to}`}.` });
    const clash = busyJobs.find((x) => x.staffIds.includes(id));
    if (clash) out.push({ who: m.name, message: `is already on ${label(clash)} at that time.` });
    else {
      const bk = [...db.bookings.values()].find((x) => x.id !== j.bookingId && x.staffId === id && x.status !== "cancelled" && x.start < end && x.end > start && !jobOfBooking(x.id));
      if (bk) out.push({ who: m.name, message: `already has ${bk.service} for ${db.clients.get(bk.clientId)?.name ?? "a client"} at that time.` });
    }
  }
  for (const id of resourceIds) {
    const r = s.resources.get(id);
    if (!r || r.businessId !== w.b.id) {
      out.push({ who: "A resource", message: "doesn't belong to this business." });
      continue;
    }
    const clash = busyJobs.find((x) => x.resourceIds.includes(id));
    if (clash) out.push({ who: r.name, message: `is already booked for ${label(clash)}.` });
  }
  return out;
}
function dispatchTimes(w: Who, input: DispatchInput) {
  const errors: FieldError[] = [];
  if (!DATE.test(input.date ?? "")) errors.push({ field: "date", code: "invalid", message: "Choose a date." });
  if (!/^\d{2}:\d{2}$/.test(input.startTime ?? "")) errors.push({ field: "startTime", code: "invalid", message: "Choose a start time." });
  if (!(input.durationMinutes >= 15 && input.durationMinutes <= 720)) errors.push({ field: "durationMinutes", code: "invalid", message: "Choose a length between 15 minutes and 12 hours." });
  errorsOr(errors);
  const start = zonedToUtc(input.date, input.startTime, w.b.timeZone);
  return { start, end: new Date(Date.parse(start) + input.durationMinutes * 60_000).toISOString() };
}
function newJob(w: Who, x: { clientId: string; serviceId: string; locationId: string; valueMinor: number; quoteId?: string; requestId?: string; instructions?: string; note: string }): StoredJob {
  const s = sales();
  const sv = s.services.get(x.serviceId)!;
  const n = nextNumber(s, w.b.id, "wo", 500);
  const j: StoredJob = {
    id: nextId("wo"),
    businessId: w.b.id,
    number: `WO-${n}`,
    title: sv.name,
    clientId: x.clientId,
    serviceId: sv.id,
    locationId: x.locationId,
    siteAddress: businessesDb().clients.get(x.clientId)?.address ?? "",
    staffIds: [],
    resourceIds: [],
    status: "requested",
    quoteId: x.quoteId,
    requestId: x.requestId,
    valueMinor: x.valueMinor,
    checkInCode: `JOB-${n}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`,
    formIds: [...sv.formIds],
    instructions: x.instructions,
    history: [audit(w, undefined, "requested", x.note)],
    version: 1,
  };
  s.jobs.set(j.id, j);
  return j;
}
/** Sets the time, people and resources; makes or moves the booking; moves the job to scheduled or dispatched. */
function applyDispatch(w: Who, j: StoredJob, input: DispatchInput) {
  const { start, end } = dispatchTimes(w, input);
  const conflicts = dispatchConflicts(w, j, input.staffIds, input.resourceIds, start, end);
  if (conflicts.length) throw problem(409, "dispatch_conflict", "Can't dispatch this job", conflicts.map((c) => `${c.who} ${c.message}`).join(" "), { conflicts } as never);
  const db = businessesDb();
  j.start = start;
  j.end = end;
  j.staffIds = [...new Set(input.staffIds)];
  j.resourceIds = [...new Set(input.resourceIds)];
  let bk = j.bookingId ? db.bookings.get(j.bookingId) : undefined;
  if (!bk) {
    bk = { id: nextId("bk"), businessId: w.b.id, clientId: j.clientId, service: j.title, locationId: j.locationId, start, end, status: "requested", priceMinor: j.valueMinor, version: 1 };
    db.bookings.set(bk.id, bk);
    j.bookingId = bk.id;
  }
  Object.assign(bk, { start, end, staffId: j.staffIds[0], status: j.staffIds.length ? "confirmed" : "requested", version: bk.version + 1 });
  const who = j.staffIds.map(memberName).join(", ");
  const when = `${input.date} ${input.startTime}`;
  if (["requested", "scheduled", "dispatched"].includes(j.status)) {
    const to: JobStatus = j.staffIds.length ? "dispatched" : "scheduled";
    if (to !== j.status) setJobStatusTo(w, j, to, to === "dispatched" ? `Assigned ${who} for ${when}` : `Scheduled for ${when}`);
    else {
      j.version++;
      j.history.push(audit(w, j.status, j.status, `Changed to ${when}${who ? ` with ${who}` : ""}`));
    }
  } else {
    j.version++;
    j.history.push(audit(w, j.status, j.status, `Changed to ${when}${who ? ` with ${who}` : ""}`));
  }
}

// ---- Forms ----------------------------------------------------------------------------------------------------------------

function toForm(w: Who, f: StoredForm): DigitalForm {
  const s = sales();
  return {
    id: f.id,
    name: f.name,
    description: f.description,
    attachTo: f.attachTo,
    audience: f.audience,
    fields: f.fields.map((x) => ({ ...x, options: x.options ? [...x.options] : undefined })),
    active: f.active,
    serviceIds: [...s.services.values()].filter((sv) => sv.businessId === w.b.id && sv.formIds.includes(f.id)).map((sv) => sv.id),
    responses: s.responses.filter((r) => r.formId === f.id).length,
    version: f.version,
  };
}
function checkAnswers(f: StoredForm, answers: { fieldId: string; value: string }[]): { fieldId: string; value: string }[] {
  const errors: FieldError[] = [];
  const out: { fieldId: string; value: string }[] = [];
  for (const fl of f.fields) {
    const v = (answers.find((a) => a.fieldId === fl.id)?.value ?? "").trim();
    if (!v) {
      if (fl.required) errors.push({ field: fl.id, code: "required", message: `Answer “${fl.label}”.` });
      continue;
    }
    if (fl.kind === "yes_no" && !["Yes", "No"].includes(v)) errors.push({ field: fl.id, code: "invalid", message: "Choose yes or no." });
    if (fl.kind === "choice" && !(fl.options ?? []).includes(v)) errors.push({ field: fl.id, code: "invalid", message: "Choose one of the options." });
    if (fl.kind === "number" && !/^-?\d+(\.\d+)?$/.test(v)) errors.push({ field: fl.id, code: "invalid", message: "Enter a number." });
    if (fl.kind === "date" && !DATE.test(v)) errors.push({ field: fl.id, code: "invalid", message: "Choose a date." });
    if (v.length > 2000) errors.push({ field: fl.id, code: "too_long", message: "Keep it under 2,000 characters." });
    out.push({ fieldId: fl.id, value: v });
  }
  errorsOr(errors);
  return out;
}
function saveResponse(w: Who, j: StoredJob, f: StoredForm, answers: { fieldId: string; value: string }[]) {
  const s = sales();
  const clean = checkAnswers(f, answers);
  const existing = s.responses.find((r) => r.jobId === j.id && r.formId === f.id);
  if (existing && (existing.byCustomer || isCustomer(w))) throw conflict("already_filled", "This form has already been filled in.");
  const r: StoredResponse = { id: existing?.id ?? nextId("fr"), jobId: j.id, formId: f.id, by: w.m.name, byCustomer: isCustomer(w), at: new Date().toISOString(), answers: clean };
  if (existing) Object.assign(existing, r);
  else s.responses.push(r);
  j.history.push(audit(w, j.status, j.status, `${existing ? "Updated" : "Filled in"} “${f.name}”${isCustomer(w) ? " in the portal" : ""}`));
  j.version++;
}

// ---- Service requests, contracts, services -----------------------------------------------------------------------------

function toRequest(r: StoredRequest): ServiceRequest {
  const { businessId: _b, ...rest } = r;
  void _b;
  return { ...rest, clientName: businessesDb().clients.get(r.clientId)?.name ?? "Client" };
}
function toContract(w: Who, c: StoredContract): RecurringContract {
  const s = sales();
  const sv = s.services.get(c.serviceId);
  const upcoming: RecurringContract["upcoming"] = [];
  if (c.status === "active") {
    let d = nextDue(c.repeat, c.startOn > w.today ? c.startOn : w.today);
    while (upcoming.length < 4 && (!c.endOn || d <= c.endOn)) {
      const j = s.jobs.get(`wo_${c.id}_${d}`);
      upcoming.push({ date: d, jobId: j?.id, jobNumber: j?.number });
      d = nextDue(c.repeat, addDaysToLocalDate(d, 1));
    }
  }
  const done = [...s.jobs.values()].filter((j) => j.contractId === c.id && (j.status === "completed" || j.status === "verified")).length;
  return {
    id: c.id,
    number: c.number,
    clientId: c.clientId,
    clientName: businessesDb().clients.get(c.clientId)?.name ?? "Client",
    serviceId: c.serviceId,
    serviceName: sv?.name ?? "Service",
    locationId: c.locationId,
    repeat: { ...c.repeat, weekdays: c.repeat.weekdays ? [...c.repeat.weekdays] : undefined },
    startTime: c.startTime,
    startOn: c.startOn,
    endOn: c.endOn,
    staff: c.staffId ? { id: c.staffId, name: memberName(c.staffId) } : undefined,
    pricePerVisit: money(w, c.priceMinor),
    status: c.status,
    upcoming,
    visitsDone: c.visitsDone + done,
    version: c.version,
  };
}
const toService = (w: Who, sv: StoredService): ServiceItem => ({ id: sv.id, name: sv.name, description: sv.description, category: sv.category, minutes: sv.minutes, price: money(w, sv.priceMinor), taxRateBps: sv.taxRateBps, active: sv.active, formIds: [...sv.formIds], version: sv.version });
const servicesOf = (w: Who) => [...sales().services.values()].filter((sv) => sv.businessId === w.b.id).sort((a, b) => Number(b.active) - Number(a.active) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
function serviceIn(w: Who, serviceId: string, field = "serviceId") {
  const sv = sales().services.get(serviceId);
  if (!sv || sv.businessId !== w.b.id || !sv.active) throw validation([{ field, code: "invalid", message: "Choose a service from your catalogue." }]);
  return sv;
}
function memberAt(w: Who, memberId: string | undefined, locationId: string, field: string) {
  if (!memberId) return;
  const m = businessesDb().members.get(memberId);
  if (!m || m.businessId !== w.b.id || m.role === "customer" || m.status === "ended" || m.status === "invited" || !m.locationIds.includes(locationId)) throw validation([{ field, code: "invalid", message: "Choose someone who works at this location." }]);
}

// ---- Customers --------------------------------------------------------------------------------------------------------

const toFollowUp = (w: Who, f: StoredFollowUp): FollowUp => ({
  id: f.id,
  title: f.title,
  clientId: f.clientId,
  clientName: f.clientId ? businessesDb().clients.get(f.clientId)?.name : f.inquiryId ? sales().inquiries.get(f.inquiryId)?.name : undefined,
  inquiryId: f.inquiryId,
  dueOn: f.dueOn,
  assignee: f.assigneeId ? { id: f.assigneeId, name: memberName(f.assigneeId) } : undefined,
  note: f.note,
  status: f.status,
  overdue: f.status === "open" && f.dueOn < w.today,
  doneOn: f.doneOn,
  version: f.version,
});
const toInquiry = (q: StoredInquiry): Inquiry => {
  const { businessId: _b, assigneeId, ...rest } = q;
  void _b;
  return { ...rest, assignee: assigneeId ? { id: assigneeId, name: memberName(assigneeId) } : undefined };
};
const toAppointment = (a: StoredAppointment): Appointment => ({
  id: a.id,
  clientId: a.clientId,
  clientName: businessesDb().clients.get(a.clientId)?.name ?? "Client",
  title: a.title,
  kind: a.kind,
  locationId: a.locationId,
  start: a.start,
  end: a.end,
  staff: a.staffId ? { id: a.staffId, name: memberName(a.staffId) } : undefined,
  status: a.status,
  note: a.note,
  version: a.version,
});

function historyOf(w: Who, c: StoredClient): ClientActivity[] {
  const db = businessesDb();
  const s = sales();
  const base = `/business/${w.b.slug}`;
  const money_ = canSeeMoney(w);
  const fin = w.perms.includes("finance.view");
  const fmt = (n: number) => `${w.b.currency} ${(n / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
  const out: ClientActivity[] = [];
  for (const x of db.bookings.values())
    if (x.clientId === c.id && !jobOfBooking(x.id)) out.push({ id: `a_${x.id}`, kind: "booking", at: x.start, title: `Booking: ${x.service}`, detail: x.staffId ? `With ${memberName(x.staffId)}` : "Nobody assigned yet", status: x.status, href: `${base}/bookings` });
  for (const j of s.jobs.values())
    if (j.clientId === c.id && (j.start || j.status === "requested")) out.push({ id: `a_${j.id}`, kind: "job", at: j.start ?? j.history[0]!.at, title: `${j.number}: ${j.title}`, detail: j.staffIds.length ? j.staffIds.map(memberName).join(", ") : undefined, status: j.status, href: `${base}/bookings/jobs/${j.id}` });
  if (money_)
    for (const q of s.quotes.values())
      if (q.clientId === c.id) out.push({ id: `a_${q.id}`, kind: "quote", at: q.history[q.history.length - 1]!.at, title: `Quote ${q.number}: ${q.title}`, detail: fmt(totalsOf(w, q.lines).total.amountMinor), status: quoteStatusOf(w, q), href: `${base}/finance/quotes/${q.id}` });
  if (fin)
    for (const i of s.invoices.values()) {
      if (i.clientId !== c.id) continue;
      out.push({ id: `a_${i.id}`, kind: "invoice", at: zonedToUtc(i.issuedOn, "10:00", w.b.timeZone), title: `Invoice ${i.number}`, detail: fmt(invoiceTotalMinor(i)), status: invoiceStatusOf(w, i), href: `${base}/finance/invoices/${i.id}` });
      for (const p of i.payments) out.push({ id: `a_${p.id}`, kind: "payment", at: zonedToUtc(p.on, "14:00", w.b.timeZone), title: `Payment for ${i.number}`, detail: `${fmt(p.amountMinor)} by ${p.method.replace("_", " ")}`, href: `${base}/finance/invoices/${i.id}` });
    }
  for (const n of s.notes) if (n.clientId === c.id) out.push({ id: `a_${n.id}`, kind: "note", at: n.at, title: `Note by ${n.by}`, detail: n.body });
  for (const a of s.appointments.values()) if (a.clientId === c.id) out.push({ id: `a_${a.id}`, kind: "appointment", at: a.start, title: a.title, detail: a.staffId ? `With ${memberName(a.staffId)}` : undefined, status: a.status, href: `${base}/clients/appointments` });
  for (const q of s.inquiries.values()) if (q.clientId === c.id) out.push({ id: `a_${q.id}`, kind: "inquiry", at: q.receivedAt, title: `Inquiry by ${q.channel.replace("_", " ")}`, detail: q.message, status: q.status, href: `${base}/clients/inquiries` });
  for (const r of s.requests.values()) if (r.clientId === c.id) out.push({ id: `a_${r.id}`, kind: "request", at: r.createdAt, title: `Service request ${r.number}: ${r.serviceName}`, detail: r.details, status: r.status, href: `${base}/bookings/requests` });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
function profileOf(w: Who, c: StoredClient): ClientProfile {
  const s = sales();
  const db = businessesDb();
  const invs = clientInvoices(c.id).filter((i) => i.status !== "void" && i.status !== "draft");
  const invoiced = invs.reduce((n, i) => n + invoiceTotalMinor(i), 0);
  const paid = invs.reduce((n, i) => n + paidMinor(i), 0);
  const fin = w.perms.includes("finance.view");
  return {
    client: toClient(w, c),
    contacts: [...s.contacts.values()].filter((x) => x.clientId === c.id).map(({ clientId: _c, ...x }) => (void _c, x)).sort((a, b) => Number(b.primary) - Number(a.primary)),
    notes: s.notes.filter((n) => n.clientId === c.id).sort((a, b) => b.at.localeCompare(a.at)).map(({ clientId: _c, ...n }) => (void _c, n)),
    followUps: [...s.followUps.values()].filter((f) => f.clientId === c.id).sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.dueOn.localeCompare(b.dueOn)).map((f) => toFollowUp(w, f)),
    appointments: [...s.appointments.values()].filter((a) => a.clientId === c.id).sort((a, b) => b.start.localeCompare(a.start)).map(toAppointment),
    history: historyOf(w, c),
    totals: {
      bookings: [...db.bookings.values()].filter((x) => x.clientId === c.id && x.status !== "cancelled").length,
      jobs: [...s.jobs.values()].filter((j) => j.clientId === c.id).length,
      quotes: canSeeMoney(w) ? [...s.quotes.values()].filter((q) => q.clientId === c.id).length : 0,
      invoiced: money(w, fin ? invoiced : 0),
      paid: money(w, fin ? paid : 0),
      balance: money(w, fin ? Math.max(0, invoiced - paid) : 0),
    },
  };
}
function clientInput(input: { name: string; contact: string; email: string }) {
  const errors: FieldError[] = [];
  if (!has(input.name) || input.name.trim().length > 80) errors.push({ field: "name", code: "required", message: "Enter the client's name." });
  if (!has(input.contact)) errors.push({ field: "contact", code: "required", message: "Enter a contact person." });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email ?? "")) errors.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
  errorsOr(errors);
}

// ---- Pay ----------------------------------------------------------------------------------------------------------------

function payRunOf(w: Who, weekStart: string): PayRun {
  const s = sales();
  const db = businessesDb();
  const saved = s.payRuns.get(`${w.b.id}~${weekStart}`);
  if (saved) return saved.snapshot;
  const weekEnd = addDaysToLocalDate(weekStart, 6);
  const rules = { overtimeAfterHours: (db.rules.get(w.b.id)?.overtimeAfterHours ?? 40) as number, overtimeMultiplier: s.payRules.get(w.b.id)?.overtimeMultiplier ?? 1.5 };
  const people = [...db.members.values()].filter((m) => m.businessId === w.b.id && ["manager", "employee", "contractor"].includes(m.role) && m.status !== "invited" && m.locationIds.some((l) => w.scope.includes(l)));
  const lines: PayRun["lines"] = [];
  const waiting: PayRun["waiting"] = [];
  for (const m of people) {
    const ts = timesheetOf(w, m.id, weekStart);
    if (!ts.workedMinutes && !ts.entries.length) continue;
    if (ts.status !== "approved") {
      waiting.push({ memberId: m.id, memberName: m.name, status: ts.status });
      continue;
    }
    const rate = s.payRates.get(m.id) ?? 0;
    const overtime = ts.overtimeMinutes;
    const regular = ts.workedMinutes - overtime;
    const regularPay = Math.round((rate * regular) / 60);
    const overtimePay = Math.round((rate * rules.overtimeMultiplier * overtime) / 60);
    lines.push({ memberId: m.id, memberName: m.name, jobTitle: m.jobTitle, hourlyRate: money(w, rate), regularMinutes: regular, overtimeMinutes: overtime, regularPay: money(w, regularPay), overtimePay: money(w, overtimePay), gross: money(w, regularPay + overtimePay) });
  }
  lines.sort((a, b) => a.memberName.localeCompare(b.memberName));
  return {
    weekStart,
    weekEnd,
    rules,
    lines,
    waiting,
    totals: { regularMinutes: lines.reduce((n, l) => n + l.regularMinutes, 0), overtimeMinutes: lines.reduce((n, l) => n + l.overtimeMinutes, 0), gross: money(w, lines.reduce((n, l) => n + l.gross.amountMinor, 0)) },
    status: "draft",
  };
}

// ---- Expenses -------------------------------------------------------------------------------------------------------------

const toExpense = (w: Who, x: StoredExpense): Expense => ({
  id: x.id,
  on: x.on,
  category: x.category,
  vendor: x.vendor,
  description: x.description,
  amount: money(w, x.amountMinor),
  tax: money(w, x.taxMinor),
  locationId: x.locationId,
  jobId: x.jobId,
  receipt: x.receipt,
  by: { id: x.byId, name: memberName(x.byId) },
  status: x.status,
  decision: x.decision,
  version: x.version,
});

// ---- Dashboard extras (read by mock.ts dashboard()) --------------------------------------------------------------------

export function dashboardSales(w: Who, locs: string[]) {
  const s = sales();
  const base = `/business/${w.b.slug}`;
  const on = (m: "clients" | "bookings" | "invoicing") => w.features.includes(m) && w.b.modules.includes(m);
  const alerts: { id: string; tone: "info" | "attention" | "danger"; title: string; detail: string; href: string }[] = [];
  if (on("clients") && w.perms.includes("clients.view")) {
    const due = [...s.followUps.values()].filter((f) => f.businessId === w.b.id && f.status === "open" && f.dueOn <= w.today && locs.includes(f.locationId) && (f.assigneeId === w.m.id || w.perms.includes("clients.manage")));
    if (due.length) alerts.push({ id: "followups", tone: due.some((f) => f.dueOn < w.today) ? "attention" : "info", title: `${due.length} follow-up${due.length === 1 ? "" : "s"} due`, detail: due.map((f) => f.title).slice(0, 2).join("; "), href: `${base}/clients/follow-ups` });
    const fresh = [...s.inquiries.values()].filter((q) => q.businessId === w.b.id && q.status === "new" && locs.includes(q.locationId));
    if (fresh.length && w.perms.includes("clients.manage")) alerts.push({ id: "inquiries", tone: "info", title: `${fresh.length} new inquir${fresh.length === 1 ? "y" : "ies"}`, detail: fresh.map((q) => q.name).join(", "), href: `${base}/clients/inquiries` });
  }
  if (on("bookings") && w.perms.includes("bookings.manage")) {
    const reqs = [...s.requests.values()].filter((r) => r.businessId === w.b.id && r.status === "new" && locs.includes(r.locationId));
    if (reqs.length) alerts.push({ id: "requests", tone: "info", title: `${reqs.length} service request${reqs.length === 1 ? "" : "s"} to answer`, detail: reqs.map((r) => `${r.serviceName} for ${businessesDb().clients.get(r.clientId)?.name}`).join("; "), href: `${base}/bookings/requests` });
    const toVerify = [...s.jobs.values()].filter((j) => j.businessId === w.b.id && j.status === "completed" && locs.includes(j.locationId) && !j.staffIds.includes(w.m.id));
    if (toVerify.length) alerts.push({ id: "verify", tone: "attention", title: `${toVerify.length} job${toVerify.length === 1 ? "" : "s"} to verify`, detail: toVerify.map((j) => j.number).join(", "), href: `${base}/bookings/jobs?status=completed` });
  }
  if (on("invoicing") && w.perms.includes("finance.manage")) {
    const exp = [...s.expenses.values()].filter((x) => x.businessId === w.b.id && x.status === "submitted" && locs.includes(x.locationId) && x.byId !== w.m.id);
    if (exp.length) alerts.push({ id: "expenses", tone: "info", title: `${exp.length} expense${exp.length === 1 ? "" : "s"} to approve`, detail: exp.map((x) => x.vendor).join(", "), href: `${base}/finance/expenses` });
  }
  return alerts;
}

// ---- API ----------------------------------------------------------------------------------------------------------------

type SalesKeys =
  | "businessClients"
  | "createBusinessClient"
  | "businessClient"
  | "updateBusinessClient"
  | "addClientContact"
  | "removeClientContact"
  | "addClientNote"
  | "businessFollowUps"
  | "createFollowUp"
  | "setFollowUpDone"
  | "businessInquiries"
  | "createInquiry"
  | "setInquiryStatus"
  | "convertInquiry"
  | "businessAppointments"
  | "createAppointment"
  | "setAppointmentStatus"
  | "businessBookings"
  | "businessServices"
  | "createBusinessService"
  | "updateBusinessService"
  | "businessResources"
  | "businessJobs"
  | "businessJob"
  | "createBusinessJob"
  | "setBusinessJobStatus"
  | "dispatchBusinessJob"
  | "checkBusinessDispatch"
  | "businessDispatch"
  | "jobCheckIn"
  | "jobCheckOut"
  | "submitJobForm"
  | "businessServiceRequests"
  | "createServiceRequest"
  | "declineServiceRequest"
  | "quoteServiceRequest"
  | "scheduleServiceRequest"
  | "businessContracts"
  | "createBusinessContract"
  | "setBusinessContractStatus"
  | "businessForms"
  | "createBusinessForm"
  | "updateBusinessForm"
  | "businessQuotes"
  | "businessQuote"
  | "createQuote"
  | "updateQuote"
  | "sendQuote"
  | "decideQuote"
  | "scheduleQuote"
  | "invoiceQuote"
  | "businessInvoices"
  | "businessInvoice"
  | "createInvoice"
  | "sendInvoice"
  | "recordInvoicePayment"
  | "voidInvoice"
  | "invoiceJob"
  | "businessExpenses"
  | "createExpense"
  | "decideExpense"
  | "businessPayRun"
  | "finaliseBusinessPayRun"
  | "businessPortal";

export const businessSalesMock: Pick<BusinessesApi, SalesKeys> = {
  // ---- Customers ----
  async businessClients(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.view");
    moduleOn(w, "clients");
    const locs = inScope(w, locationId);
    return [...businessesDb().clients.values()]
      .filter((c) => c.businessId === w.b.id && locs.includes(c.locationId))
      .map((c) => toClient(w, c))
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async createBusinessClient(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    clientInput(input);
    writableLocation(w, input.locationId);
    return once(`client:${key}`, () => {
      const db = businessesDb();
      if ([...db.clients.values()].some((c) => c.businessId === w.b.id && c.email.toLowerCase() === input.email.trim().toLowerCase())) throw conflict("client_exists", "A client with this email already exists.");
      const c: StoredClient = { id: nextId("cl"), businessId: w.b.id, name: input.name.trim(), contact: input.contact.trim(), email: input.email.trim(), phone: input.phone?.trim() || undefined, address: input.address?.trim() || undefined, locationId: input.locationId, status: input.status, version: 1 };
      db.clients.set(c.id, c);
      sales().contacts.set(`cc_${c.id}_0`, { id: `cc_${c.id}_0`, clientId: c.id, name: c.contact, email: c.email, phone: c.phone, role: "Main contact", primary: true });
      return toClient(w, c);
    });
  },

  async businessClient(session, businessId, clientId) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.view");
    moduleOn(w, "clients");
    return profileOf(w, clientOf(w, clientId));
  },

  async updateBusinessClient(session, businessId, clientId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const c = clientOf(w, clientId);
    checkVersion(c.version, version);
    clientInput(input);
    writableLocation(w, input.locationId);
    if ([...businessesDb().clients.values()].some((x) => x.id !== c.id && x.businessId === w.b.id && x.email.toLowerCase() === input.email.trim().toLowerCase())) throw conflict("client_exists", "Another client already uses this email.");
    Object.assign(c, { name: input.name.trim(), contact: input.contact.trim(), email: input.email.trim(), phone: input.phone?.trim() || undefined, address: input.address?.trim() || undefined, locationId: input.locationId, status: input.status, version: c.version + 1 });
    const primary = [...sales().contacts.values()].find((x) => x.clientId === c.id && x.primary);
    if (primary) Object.assign(primary, { name: c.contact, email: c.email, phone: c.phone });
    return toClient(w, c);
  },

  async addClientContact(session, businessId, clientId, input) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const c = clientOf(w, clientId);
    const errors: FieldError[] = [];
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter the contact's name." });
    if (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) errors.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
    if (!has(input.email) && !has(input.phone)) errors.push({ field: "phone", code: "required", message: "Add an email or a phone number." });
    errorsOr(errors);
    const s = sales();
    if (input.primary) {
      for (const x of s.contacts.values()) if (x.clientId === c.id) x.primary = false;
      Object.assign(c, { contact: input.name.trim(), email: input.email?.trim() || c.email, phone: input.phone?.trim() || c.phone, version: c.version + 1 });
    }
    const id = nextId("cc");
    s.contacts.set(id, { id, clientId: c.id, name: input.name.trim(), role: input.role?.trim() || undefined, email: input.email?.trim() || undefined, phone: input.phone?.trim() || undefined, primary: input.primary });
    return profileOf(w, c);
  },

  async removeClientContact(session, businessId, clientId, contactId) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const c = clientOf(w, clientId);
    const s = sales();
    const x = s.contacts.get(contactId);
    if (!x || x.clientId !== c.id) throw notFound();
    if (x.primary) throw conflict("primary_contact", "Make someone else the main contact first.");
    s.contacts.delete(contactId);
    return profileOf(w, c);
  },

  async addClientNote(session, businessId, clientId, body, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.view");
    moduleOn(w, "clients");
    const c = clientOf(w, clientId);
    if (!has(body) || body.trim().length > 2000) throw validation([{ field: "body", code: "required", message: "Write a note (up to 2,000 characters)." }]);
    return once(`note:${key}`, () => {
      sales().notes.push({ id: nextId("nt"), clientId: c.id, body: body.trim(), by: w.m.name, at: new Date().toISOString() });
      return profileOf(w, c);
    });
  },

  async businessFollowUps(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.view");
    moduleOn(w, "clients");
    const locs = inScope(w, locationId);
    return [...sales().followUps.values()]
      .filter((f) => f.businessId === w.b.id && locs.includes(f.locationId))
      .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.dueOn.localeCompare(b.dueOn))
      .map((f) => toFollowUp(w, f));
  },

  async createFollowUp(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const s = sales();
    const errors: FieldError[] = [];
    if (!has(input.title) || input.title.trim().length > 120) errors.push({ field: "title", code: "required", message: "Say what needs doing." });
    if (!DATE.test(input.dueOn ?? "")) errors.push({ field: "dueOn", code: "invalid", message: "Choose a date." });
    if (!input.clientId && !input.inquiryId) errors.push({ field: "clientId", code: "required", message: "Choose a client." });
    errorsOr(errors);
    const locationId = input.clientId ? clientOf(w, input.clientId).locationId : (() => {
      const q = s.inquiries.get(input.inquiryId!);
      if (!q || q.businessId !== w.b.id || !w.scope.includes(q.locationId)) throw notFound();
      return q.locationId;
    })();
    memberAt(w, input.assigneeId, locationId, "assigneeId");
    return once(`fu:${key}`, () => {
      const f: StoredFollowUp = { id: nextId("fu"), businessId: w.b.id, title: input.title.trim(), clientId: input.clientId, inquiryId: input.inquiryId, dueOn: input.dueOn, assigneeId: input.assigneeId || w.m.id, note: input.note?.trim() || undefined, status: "open", locationId, version: 1 };
      s.followUps.set(f.id, f);
      return toFollowUp(w, f);
    });
  },

  async setFollowUpDone(session, businessId, followUpId, done, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.view");
    moduleOn(w, "clients");
    const f = sales().followUps.get(followUpId);
    if (!f || f.businessId !== w.b.id || !w.scope.includes(f.locationId)) throw notFound();
    if (!w.perms.includes("clients.manage") && f.assigneeId !== w.m.id) throw forbidden("Only the person it's assigned to, or a manager, can tick this off.");
    checkVersion(f.version, version);
    Object.assign(f, { status: done ? "done" : "open", doneOn: done ? w.today : undefined, version: f.version + 1 });
    return toFollowUp(w, f);
  },

  async businessInquiries(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.view");
    moduleOn(w, "clients");
    const locs = inScope(w, locationId);
    return [...sales().inquiries.values()].filter((q) => q.businessId === w.b.id && locs.includes(q.locationId)).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).map(toInquiry);
  },

  async createInquiry(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const errors: FieldError[] = [];
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter who got in touch." });
    if (!has(input.message) || input.message.length > 2000) errors.push({ field: "message", code: "required", message: "Write what they asked for." });
    if (!has(input.email) && !has(input.phone)) errors.push({ field: "email", code: "required", message: "Add an email or a phone number so you can reply." });
    if (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) errors.push({ field: "email", code: "invalid", message: "Enter an email address like name@example.com." });
    errorsOr(errors);
    writableLocation(w, input.locationId);
    return once(`inq:${key}`, () => {
      const existing = input.email ? [...businessesDb().clients.values()].find((c) => c.businessId === w.b.id && c.email.toLowerCase() === input.email!.trim().toLowerCase()) : undefined;
      const q: StoredInquiry = { id: nextId("inq"), businessId: w.b.id, name: input.name.trim(), email: input.email?.trim() || undefined, phone: input.phone?.trim() || undefined, clientId: existing?.id, locationId: input.locationId, channel: input.channel, serviceName: input.serviceName?.trim() || undefined, message: input.message.trim(), receivedAt: new Date().toISOString(), status: "new", assigneeId: w.m.id, version: 1 };
      sales().inquiries.set(q.id, q);
      return toInquiry(q);
    });
  },

  async setInquiryStatus(session, businessId, inquiryId, status, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const q = sales().inquiries.get(inquiryId);
    if (!q || q.businessId !== w.b.id || !w.scope.includes(q.locationId)) throw notFound();
    checkVersion(q.version, version);
    Object.assign(q, { status, assigneeId: q.assigneeId ?? w.m.id, version: q.version + 1 });
    return toInquiry(q);
  },

  async convertInquiry(session, businessId, inquiryId, version, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const s = sales();
    const q = s.inquiries.get(inquiryId);
    if (!q || q.businessId !== w.b.id || !w.scope.includes(q.locationId)) throw notFound();
    checkVersion(q.version, version);
    writableLocation(w, q.locationId);
    return once(`conv:${key}`, () => {
      const db = businessesDb();
      let c = q.clientId ? db.clients.get(q.clientId) : undefined;
      if (!c) {
        if (!q.email) throw validation([{ field: "email", code: "required", message: "Add their email first: clients need one for quotes and invoices." }]);
        c = { id: nextId("cl"), businessId: w.b.id, name: q.name, contact: q.name, email: q.email, phone: q.phone, locationId: q.locationId, status: "lead", version: 1 };
        db.clients.set(c.id, c);
        s.contacts.set(`cc_${c.id}_0`, { id: `cc_${c.id}_0`, clientId: c.id, name: c.contact, email: c.email, phone: c.phone, role: "Main contact", primary: true });
        s.notes.push({ id: nextId("nt"), clientId: c.id, body: `From a ${q.channel.replace("_", " ")} inquiry: ${q.message}`, by: w.m.name, at: new Date().toISOString() });
      }
      Object.assign(q, { clientId: c.id, status: q.status === "new" ? "contacted" : q.status, version: q.version + 1 });
      return toClient(w, c);
    });
  },

  async businessAppointments(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.view");
    moduleOn(w, "clients");
    const locs = inScope(w, locationId);
    return [...sales().appointments.values()].filter((a) => a.businessId === w.b.id && locs.includes(a.locationId)).sort((a, b) => a.start.localeCompare(b.start)).map(toAppointment);
  },

  async createAppointment(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const c = clientOf(w, input.clientId);
    const errors: FieldError[] = [];
    if (!has(input.title)) errors.push({ field: "title", code: "required", message: "Say what the appointment is for." });
    if (!DATE.test(input.date ?? "") || input.date < w.today) errors.push({ field: "date", code: "invalid", message: "Choose today or a later date." });
    if (!/^\d{2}:\d{2}$/.test(input.startTime ?? "")) errors.push({ field: "startTime", code: "invalid", message: "Choose a start time." });
    if (!(input.durationMinutes >= 15 && input.durationMinutes <= 480)) errors.push({ field: "durationMinutes", code: "invalid", message: "Choose a length." });
    errorsOr(errors);
    writableLocation(w, c.locationId);
    memberAt(w, input.staffId, c.locationId, "staffId");
    const start = zonedToUtc(input.date, input.startTime, w.b.timeZone);
    const end = new Date(Date.parse(start) + input.durationMinutes * 60_000).toISOString();
    if (input.staffId) {
      const clash = [...sales().appointments.values()].find((a) => a.staffId === input.staffId && a.status === "scheduled" && a.start < end && a.end > start);
      if (clash) throw conflict("staff_busy", `${memberName(input.staffId)} already has “${clash.title}” at that time.`);
    }
    return once(`appt:${key}`, () => {
      const a: StoredAppointment = { id: nextId("ap"), businessId: w.b.id, clientId: c.id, title: input.title.trim(), kind: input.kind, locationId: c.locationId, start, end, staffId: input.staffId || undefined, status: "scheduled", note: input.note?.trim() || undefined, version: 1 };
      sales().appointments.set(a.id, a);
      return toAppointment(a);
    });
  },

  async setAppointmentStatus(session, businessId, appointmentId, status, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "clients.manage");
    moduleOn(w, "clients");
    const a = sales().appointments.get(appointmentId);
    if (!a || a.businessId !== w.b.id || !w.scope.includes(a.locationId)) throw notFound();
    checkVersion(a.version, version);
    if (a.status !== "scheduled") throw conflict("appointment_closed", "This appointment is already done or cancelled.");
    Object.assign(a, { status, version: a.version + 1 });
    return toAppointment(a);
  },

  // ---- Bookings (Batch 1 list, now with the catalogue and the job on each booking) ----
  async businessBookings(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    upkeep(w);
    const db = businessesDb();
    const locs = inScope(w, locationId);
    const bookings = [...db.bookings.values()]
      .filter((x) => x.businessId === w.b.id && locs.includes(x.locationId) && (w.perms.includes("bookings.manage") || w.perms.includes("finance.view") || x.staffId === w.m.id || Boolean([...sales().jobs.values()].find((j) => j.bookingId === x.id)?.staffIds.includes(w.m.id))))
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((x) => {
        const { businessId: _b, staffId, priceMinor, ...rest } = x;
        void _b;
        return { ...rest, clientName: db.clients.get(x.clientId)?.name ?? "Client", staff: staffId ? { id: staffId, name: memberName(staffId) } : undefined, price: money(w, priceMinor), job: jobOfBooking(x.id) };
      });
    return { bookings, services: servicesOf(w).filter((s) => s.active).map((s) => ({ name: s.name, minutes: s.minutes, price: money(w, s.priceMinor) })) };
  },

  // ---- Services ----
  async businessServices(session, businessId) {
    await delay();
    const w = who(session, businessId);
    if (!isCustomer(w)) need(w, "bookings.view");
    moduleOn(w, "bookings");
    return servicesOf(w)
      .filter((s) => s.active || !isCustomer(w))
      .map((s) => toService(w, s));
  },

  async createBusinessService(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const s = sales();
    const errors = serviceErrors(w, input);
    errorsOr(errors);
    return once(`svc:${key}`, () => {
      if (servicesOf(w).some((x) => x.name.toLowerCase() === input.name.trim().toLowerCase())) throw conflict("service_exists", "You already have a service with this name.");
      const sv: StoredService = { id: nextId("svc"), businessId: w.b.id, name: input.name.trim(), description: input.description?.trim() || undefined, category: input.category.trim(), minutes: input.minutes, priceMinor: input.priceMinor, taxRateBps: input.taxRateBps, active: input.active, formIds: [...new Set(input.formIds)], version: 1 };
      s.services.set(sv.id, sv);
      return toService(w, sv);
    });
  },

  async updateBusinessService(session, businessId, serviceId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const sv = sales().services.get(serviceId);
    if (!sv || sv.businessId !== w.b.id) throw notFound();
    checkVersion(sv.version, version);
    errorsOr(serviceErrors(w, input));
    if (servicesOf(w).some((x) => x.id !== sv.id && x.name.toLowerCase() === input.name.trim().toLowerCase())) throw conflict("service_exists", "You already have a service with this name.");
    Object.assign(sv, { name: input.name.trim(), description: input.description?.trim() || undefined, category: input.category.trim(), minutes: input.minutes, priceMinor: input.priceMinor, taxRateBps: input.taxRateBps, active: input.active, formIds: [...new Set(input.formIds)], version: sv.version + 1 });
    return toService(w, sv);
  },

  async businessResources(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    const locs = inScope(w, locationId);
    return [...sales().resources.values()].filter((r) => r.businessId === w.b.id && locs.includes(r.locationId)).map(({ businessId: _b, ...r }) => (void _b, r));
  },

  // ---- Jobs ----
  async businessJobs(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    upkeep(w);
    return visibleJobs(w, locationId).map((j) => toJob(w, j));
  },

  async businessJob(session, businessId, jobId) {
    await delay();
    const w = who(session, businessId);
    if (!isCustomer(w)) need(w, "bookings.view");
    moduleOn(w, "bookings");
    return toJob(w, jobIn(w, jobId));
  },

  async createBusinessJob(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const c = clientOf(w, input.clientId);
    const sv = serviceIn(w, input.serviceId);
    writableLocation(w, c.locationId);
    return once(`job:${key}`, () => {
      const j = newJob(w, { clientId: c.id, serviceId: sv.id, locationId: c.locationId, valueMinor: sv.priceMinor, instructions: input.instructions?.trim() || undefined, note: "Job created" });
      if (input.dispatch) applyDispatch(w, j, input.dispatch);
      return toJob(w, j);
    });
  },

  async setBusinessJobStatus(session, businessId, jobId, status, note, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    const j = jobIn(w, jobId);
    writableLocation(w, j.locationId);
    checkVersion(j.version, version);
    const blocked = guard(w, j, status);
    if (blocked) throw problem(409, "job_transition", "Can't change the job status", blocked);
    if (status === "requested") Object.assign(j, { start: undefined, end: undefined, staffIds: [], resourceIds: [] });
    if (status === "scheduled" && j.status === "dispatched") j.staffIds = [];
    if (status === "completed") for (const c of sales().checkIns) if (c.jobId === j.id && !c.outAt) c.outAt = new Date().toISOString();
    setJobStatusTo(w, j, status, note?.trim() || undefined);
    return toJob(w, j);
  },

  async dispatchBusinessJob(session, businessId, jobId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const j = jobIn(w, jobId);
    writableLocation(w, j.locationId);
    checkVersion(j.version, version);
    if (["completed", "verified"].includes(j.status)) throw problem(409, "job_closed", "Job is finished", "A completed job can't be dispatched again.");
    applyDispatch(w, j, input);
    return toJob(w, j);
  },

  async checkBusinessDispatch(session, businessId, jobId, input) {
    const w = who(session, businessId);
    need(w, "bookings.manage");
    const j = jobIn(w, jobId);
    try {
      const { start, end } = dispatchTimes(w, input);
      return dispatchConflicts(w, j, input.staffIds, input.resourceIds, start, end);
    } catch {
      return [];
    }
  },

  async businessDispatch(session, businessId, date, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    if (!DATE.test(date)) throw validation([{ field: "date", code: "invalid", message: "Choose a date." }]);
    upkeep(w);
    const locs = inScope(w, locationId);
    const db = businessesDb();
    const s = sales();
    const all = visibleJobs(w, locationId);
    const jobs = all.filter((j) => j.start && dateOf(w, j.start) === date);
    const label = (j: StoredJob) => `${j.number} ${db.clients.get(j.clientId)?.name ?? ""}`;
    return {
      date,
      jobs: jobs.map((j) => toJob(w, j)),
      unscheduled: all.filter((j) => j.status === "requested" || (j.status === "scheduled" && !j.staffIds.length && j.start && dateOf(w, j.start) >= w.today && dateOf(w, j.start) !== date)).map((j) => toJob(w, j)),
      staff: [...db.members.values()]
        .filter((m) => m.businessId === w.b.id && ["manager", "employee", "contractor"].includes(m.role) && (m.status === "active" || m.status === "on_leave") && m.locationIds.some((l) => locs.includes(l)))
        .map((m) => ({
          id: m.id,
          name: m.name,
          jobTitle: m.jobTitle,
          locationIds: [...m.locationIds],
          onLeave: [...db.leave.values()].some((l) => l.memberId === m.id && l.status === "approved" && l.from <= date && l.to >= date),
          busy: [
            ...jobs.filter((j) => j.staffIds.includes(m.id)).map((j) => ({ start: j.start!, end: j.end!, label: label(j) })),
            ...[...db.bookings.values()].filter((x) => x.staffId === m.id && x.status !== "cancelled" && dateOf(w, x.start) === date && !jobOfBooking(x.id)).map((x) => ({ start: x.start, end: x.end, label: `${x.service} ${db.clients.get(x.clientId)?.name ?? ""}` })),
          ].sort((a, b) => a.start.localeCompare(b.start)),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      resources: [...s.resources.values()].filter((r) => r.businessId === w.b.id && locs.includes(r.locationId)).map(({ businessId: _b, ...r }) => (void _b, { ...r, busy: jobs.filter((j) => j.resourceIds.includes(r.id)).map((j) => ({ start: j.start!, end: j.end!, label: label(j) })) })),
    };
  },

  async jobCheckIn(session, businessId, jobId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    const s = sales();
    const j = jobIn(w, jobId);
    if (!j.staffIds.includes(w.m.id)) throw forbidden("Only the people dispatched to this job can check in.");
    writableLocation(w, j.locationId);
    return once(`jobin:${key}`, () => {
      if (!["dispatched", "in_progress"].includes(j.status)) throw problem(409, "job_not_dispatched", "Not ready to start", j.status === "completed" || j.status === "verified" ? "This job is already finished." : "This job hasn't been dispatched yet.");
      if (s.checkIns.some((c) => c.jobId === j.id && c.memberId === w.m.id && !c.outAt)) throw problem(409, "already_checked_in", "Already checked in", "You're already checked in at this job.");
      if (input.method === "app" && businessesDb().locations.get(j.locationId)?.qrRequired) throw validation([{ field: "code", code: "qr_required", message: "Scan the QR code on the job sheet to check in." }]);
      if (input.method === "qr" && (input.code ?? "").trim().toUpperCase() !== j.checkInCode) throw validation([{ field: "code", code: "invalid", message: "That code isn't for this job. Scan the QR code on this job's sheet." }]);
      const checkInForms = j.formIds.map((id) => s.forms.get(id)).filter((f): f is StoredForm => Boolean(f && f.attachTo === "check_in" && f.audience === "staff"));
      for (const f of checkInForms) {
        if (s.responses.some((r) => r.jobId === j.id && r.formId === f.id)) continue;
        const answers = input.forms?.find((x) => x.formId === f.id)?.answers ?? [];
        if (f.fields.some((x) => x.required) && !answers.length) throw problem(409, "form_required", "Fill in the check-in form", `Fill in “${f.name}” to check in.`, { formId: f.id } as never);
        saveResponse(w, j, f, answers);
      }
      s.checkIns.push({ id: nextId("jc"), jobId: j.id, memberId: w.m.id, at: new Date().toISOString(), method: input.method });
      if (j.status === "dispatched") setJobStatusTo(w, j, "in_progress", `${w.m.name} checked in ${input.method === "qr" ? "with the job QR code" : "on the app"}`);
      else {
        j.history.push(audit(w, j.status, j.status, `${w.m.name} checked in ${input.method === "qr" ? "with the job QR code" : "on the app"}`));
        j.version++;
      }
      return toJob(w, j);
    });
  },

  async jobCheckOut(session, businessId, jobId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    const j = jobIn(w, jobId);
    const c = sales().checkIns.find((x) => x.jobId === j.id && x.memberId === w.m.id && !x.outAt);
    if (!c) throw problem(409, "not_checked_in", "Not checked in", "You aren't checked in at this job.");
    c.outAt = new Date().toISOString();
    j.history.push(audit(w, j.status, j.status, `${w.m.name} checked out`));
    j.version++;
    return toJob(w, j);
  },

  async submitJobForm(session, businessId, jobId, formId, answers) {
    await delay();
    const w = who(session, businessId);
    if (!isCustomer(w)) need(w, "bookings.view");
    moduleOn(w, "bookings");
    const j = jobIn(w, jobId);
    const f = sales().forms.get(formId);
    if (!f || !j.formIds.includes(formId)) throw notFound();
    if (isCustomer(w) ? f.audience !== "customer" : f.audience !== "staff") throw forbidden(isCustomer(w) ? "This form is for the team." : "This form is for the customer to fill in, in their portal.");
    if (!isCustomer(w) && !j.staffIds.includes(w.m.id) && !w.perms.includes("bookings.manage")) throw forbidden("Only the people on this job can fill in its forms.");
    if (!isCustomer(w) && j.status === "verified") throw problem(409, "job_closed", "Job is verified", "A verified job's forms can't change.");
    if (isCustomer(w) && !["in_progress", "completed", "verified"].includes(j.status)) throw problem(409, "too_early", "Not yet", "You can sign off once the work has started.");
    saveResponse(w, j, f, answers);
    return toJob(w, j);
  },

  // ---- Service requests ----
  async businessServiceRequests(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    const locs = inScope(w, locationId);
    return [...sales().requests.values()]
      .filter((r) => r.businessId === w.b.id && locs.includes(r.locationId) && (w.perms.includes("bookings.manage") || w.perms.includes("clients.view")))
      .sort((a, b) => Number(a.status !== "new") - Number(b.status !== "new") || b.createdAt.localeCompare(a.createdAt))
      .map(toRequest);
  },

  async createServiceRequest(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    moduleOn(w, "bookings");
    const customer = isCustomer(w);
    if (customer) need(w, "portal.use");
    else need(w, "bookings.manage");
    const clientId = customer ? w.m.clientId : input.clientId;
    if (!clientId) throw validation([{ field: "clientId", code: "required", message: "Choose a client." }]);
    const c = clientOf(w, clientId);
    const sv = serviceIn(w, input.serviceId);
    const errors: FieldError[] = [];
    if (!has(input.details) || input.details.trim().length > 1000) errors.push({ field: "details", code: "required", message: "Tell us what you need (up to 1,000 characters)." });
    if (input.preferredDate && (!DATE.test(input.preferredDate) || input.preferredDate < w.today)) errors.push({ field: "preferredDate", code: "invalid", message: "Choose today or a later date." });
    errorsOr(errors);
    return once(`sr:${key}`, () => {
      const s = sales();
      const r: StoredRequest = { id: nextId("sr"), businessId: w.b.id, number: `SR-${nextNumber(s, w.b.id, "sr", 300)}`, clientId: c.id, serviceId: sv.id, serviceName: sv.name, locationId: c.locationId, preferredDate: input.preferredDate || undefined, preferredTime: input.preferredTime, details: input.details.trim(), source: customer ? "portal" : "staff", status: "new", createdAt: new Date().toISOString(), by: w.m.name, version: 1 };
      s.requests.set(r.id, r);
      return toRequest(r);
    });
  },

  async declineServiceRequest(session, businessId, requestId, reason, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const r = requestIn(w, requestId);
    checkVersion(r.version, version);
    if (r.status !== "new" && r.status !== "quoted") throw conflict("request_closed", "This request has already been scheduled or declined.");
    if (!has(reason)) throw validation([{ field: "reason", code: "required", message: "Tell the client why, so they know what to do next." }]);
    Object.assign(r, { status: "declined", declineReason: reason.trim(), version: r.version + 1 });
    return toRequest(r);
  },

  async quoteServiceRequest(session, businessId, requestId, version, key) {
    await delay();
    const w = who(session, businessId);
    if (!canQuote(w)) throw forbidden("Your role doesn't include writing quotes.");
    quotesOn(w);
    const r = requestIn(w, requestId);
    checkVersion(r.version, version);
    if (r.status !== "new") throw conflict("request_closed", "This request already has a quote or a job.");
    return once(`srq:${key}`, () => {
      const s = sales();
      const sv = r.serviceId ? s.services.get(r.serviceId) : undefined;
      const q: StoredQuote = {
        id: nextId("qt"),
        businessId: w.b.id,
        number: `Q-${nextNumber(s, w.b.id, "q", 1000)}`,
        title: `${r.serviceName} (${r.number})`,
        clientId: r.clientId,
        locationId: r.locationId,
        issuedOn: w.today,
        validUntil: addDaysToLocalDate(w.today, 30),
        lines: sv ? [lineOf(nextId("ln"), { description: sv.name, quantity: 1, unitMinor: sv.priceMinor, taxRateBps: sv.taxRateBps, serviceId: sv.id })] : [],
        status: "draft",
        note: r.details,
        requestId: r.id,
        history: [audit(w, undefined, "draft", `Drafted from service request ${r.number}`)],
        version: 1,
      };
      s.quotes.set(q.id, q);
      Object.assign(r, { status: "quoted", quoteId: q.id, version: r.version + 1 });
      return toQuote(w, q);
    });
  },

  async scheduleServiceRequest(session, businessId, requestId, input, version, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const r = requestIn(w, requestId);
    checkVersion(r.version, version);
    if (r.status === "scheduled" || r.status === "declined") throw conflict("request_closed", "This request has already been scheduled or declined.");
    writableLocation(w, r.locationId);
    return once(`srs:${key}`, () => {
      const sv = serviceIn(w, r.serviceId ?? "", "serviceId");
      const j = newJob(w, { clientId: r.clientId, serviceId: sv.id, locationId: r.locationId, valueMinor: sv.priceMinor, requestId: r.id, instructions: r.details, note: `Created from service request ${r.number}` });
      if (input) {
        try {
          applyDispatch(w, j, input);
        } catch (e) {
          sales().jobs.delete(j.id);
          throw e;
        }
      }
      Object.assign(r, { status: "scheduled", jobId: j.id, version: r.version + 1 });
      return toJob(w, j);
    });
  },

  // ---- Contracts ----
  async businessContracts(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    upkeep(w);
    const locs = inScope(w, locationId);
    return [...sales().contracts.values()]
      .filter((c) => c.businessId === w.b.id && locs.includes(c.locationId) && (w.perms.includes("bookings.manage") || c.staffId === w.m.id))
      .sort((a, b) => Number(a.status !== "active") - Number(b.status !== "active") || a.number.localeCompare(b.number))
      .map((c) => toContract(w, c));
  },

  async createBusinessContract(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const c = clientOf(w, input.clientId);
    const sv = serviceIn(w, input.serviceId);
    const errors: FieldError[] = [];
    if (!DATE.test(input.startOn ?? "") || input.startOn < w.today) errors.push({ field: "startOn", code: "invalid", message: "Choose today or a later date." });
    if (input.endOn && (!DATE.test(input.endOn) || input.endOn <= input.startOn)) errors.push({ field: "endOn", code: "invalid", message: "The end date must be after the start." });
    if (!/^\d{2}:\d{2}$/.test(input.startTime ?? "")) errors.push({ field: "startTime", code: "invalid", message: "Choose a start time." });
    if (input.repeat.every === "week" && !input.repeat.weekdays?.length) errors.push({ field: "weekdays", code: "required", message: "Choose at least one day." });
    if (input.repeat.every === "month" && !(input.repeat.dayOfMonth! >= 1 && input.repeat.dayOfMonth! <= 28)) errors.push({ field: "dayOfMonth", code: "invalid", message: "Choose a day from 1 to 28." });
    if (input.repeat.every === "day") errors.push({ field: "every", code: "invalid", message: "Contracts repeat weekly or monthly." });
    if (!(Number.isInteger(input.pricePerVisitMinor) && input.pricePerVisitMinor >= 0)) errors.push({ field: "pricePerVisitMinor", code: "invalid", message: "Enter a price per visit." });
    errorsOr(errors);
    writableLocation(w, c.locationId);
    memberAt(w, input.staffId, c.locationId, "staffId");
    return once(`ct:${key}`, () => {
      const s = sales();
      const ct: StoredContract = { id: nextId("ct"), businessId: w.b.id, number: `CT-${String(nextNumber(s, w.b.id, "ct", 0)).padStart(2, "0")}`, clientId: c.id, serviceId: sv.id, locationId: c.locationId, repeat: { every: input.repeat.every, weekdays: input.repeat.every === "week" ? [...new Set(input.repeat.weekdays)].sort() : undefined, dayOfMonth: input.repeat.every === "month" ? input.repeat.dayOfMonth : undefined }, startTime: input.startTime, startOn: input.startOn, endOn: input.endOn || undefined, staffId: input.staffId || undefined, priceMinor: input.pricePerVisitMinor, status: "active", visitsDone: 0, version: 1 };
      s.contracts.set(ct.id, ct);
      materialize(s, businessesDb().bookings, ct, w.today, w.b.timeZone, memberName, w.m.name);
      return toContract(w, ct);
    });
  },

  async setBusinessContractStatus(session, businessId, contractId, status, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const s = sales();
    const c = s.contracts.get(contractId);
    if (!c || c.businessId !== w.b.id || !w.scope.includes(c.locationId)) throw notFound();
    checkVersion(c.version, version);
    if (c.status === "ended") throw conflict("contract_ended", "An ended contract can't be changed. Start a new one.");
    Object.assign(c, { status, endOn: status === "ended" ? w.today : c.endOn, version: c.version + 1 });
    if (status === "active") materialize(s, businessesDb().bookings, c, w.today, w.b.timeZone, memberName, w.m.name);
    return toContract(w, c);
  },

  // ---- Forms ----
  async businessForms(session, businessId) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.view");
    moduleOn(w, "bookings");
    return [...sales().forms.values()].filter((f) => f.businessId === w.b.id).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)).map((f) => toForm(w, f));
  },

  async createBusinessForm(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    errorsOr(formErrors(input));
    return once(`form:${key}`, () => {
      const s = sales();
      const id = nextId("fm");
      const f: StoredForm = { id, businessId: w.b.id, name: input.name.trim(), description: input.description?.trim() || undefined, attachTo: input.attachTo, audience: input.attachTo === "check_in" ? "staff" : input.audience, fields: input.fields.map((x, i) => cleanField(x, `${id}_f${i}`)), active: input.active, version: 1 };
      s.forms.set(id, f);
      linkServices(w, id, input.serviceIds);
      return toForm(w, f);
    });
  },

  async updateBusinessForm(session, businessId, formId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const f = sales().forms.get(formId);
    if (!f || f.businessId !== w.b.id) throw notFound();
    checkVersion(f.version, version);
    errorsOr(formErrors(input));
    // Fields keep their ids by position so earlier answers still line up; new ones get new ids.
    Object.assign(f, { name: input.name.trim(), description: input.description?.trim() || undefined, attachTo: input.attachTo, audience: input.attachTo === "check_in" ? "staff" : input.audience, fields: input.fields.map((x, i) => cleanField(x, f.fields[i]?.id ?? `${f.id}_f${i}_${f.version}`)), active: input.active, version: f.version + 1 });
    linkServices(w, f.id, input.serviceIds);
    return toForm(w, f);
  },

  // ---- Quotes ----
  async businessQuotes(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    if (!canSeeMoney(w)) throw forbidden("Your role doesn't include quotes.");
    quotesOn(w);
    const locs = inScope(w, locationId);
    return [...sales().quotes.values()]
      .filter((q) => q.businessId === w.b.id && locs.includes(q.locationId))
      .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn) || b.number.localeCompare(a.number))
      .map((q) => toQuote(w, q));
  },

  async businessQuote(session, businessId, quoteId) {
    await delay();
    const w = who(session, businessId);
    if (!isCustomer(w) && !canSeeMoney(w)) throw forbidden("Your role doesn't include quotes.");
    quotesOn(w);
    return toQuote(w, quoteIn(w, quoteId));
  },

  async createQuote(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    if (!canQuote(w)) throw forbidden("Your role doesn't include writing quotes.");
    quotesOn(w);
    const c = clientOf(w, input.clientId);
    const errors = [...checkLines(input.lines)];
    if (!has(input.title) || input.title.trim().length > 120) errors.push({ field: "title", code: "required", message: "Give the quote a title the client will recognise." });
    if (!DATE.test(input.validUntil ?? "") || input.validUntil < w.today) errors.push({ field: "validUntil", code: "invalid", message: "Choose today or a later date." });
    errorsOr(errors);
    writableLocation(w, c.locationId);
    return once(`quote:${key}`, () => {
      const s = sales();
      const q: StoredQuote = { id: nextId("qt"), businessId: w.b.id, number: `Q-${nextNumber(s, w.b.id, "q", 1000)}`, title: input.title.trim(), clientId: c.id, locationId: c.locationId, issuedOn: w.today, validUntil: input.validUntil, lines: storeLines(input.lines), status: "draft", note: input.note?.trim() || undefined, history: [audit(w, undefined, "draft", "Quote created")], version: 1 };
      s.quotes.set(q.id, q);
      return toQuote(w, q);
    });
  },

  async updateQuote(session, businessId, quoteId, input, version) {
    await delay();
    const w = who(session, businessId);
    if (!canQuote(w)) throw forbidden("Your role doesn't include writing quotes.");
    quotesOn(w);
    const q = quoteIn(w, quoteId);
    checkVersion(q.version, version);
    if (q.status !== "draft") throw conflict("quote_sent", "A sent quote can't be changed. Write a new one instead, so the client's copy stays true.");
    const errors = [...checkLines(input.lines)];
    if (!has(input.title)) errors.push({ field: "title", code: "required", message: "Give the quote a title." });
    if (!DATE.test(input.validUntil ?? "") || input.validUntil < w.today) errors.push({ field: "validUntil", code: "invalid", message: "Choose today or a later date." });
    errorsOr(errors);
    Object.assign(q, { title: input.title.trim(), validUntil: input.validUntil, lines: storeLines(input.lines), note: input.note?.trim() || undefined, version: q.version + 1 });
    q.history.push(audit(w, "draft", "draft", "Lines changed"));
    return toQuote(w, q);
  },

  async sendQuote(session, businessId, quoteId, version) {
    await delay();
    const w = who(session, businessId);
    if (!canQuote(w)) throw forbidden("Your role doesn't include sending quotes.");
    quotesOn(w);
    const q = quoteIn(w, quoteId);
    checkVersion(q.version, version);
    if (q.status !== "draft") throw conflict("quote_sent", "This quote was already sent.");
    if (!q.lines.length) throw validation([{ field: "lines", code: "required", message: "Add at least one line before sending." }]);
    q.status = "sent";
    q.issuedOn = w.today;
    q.version++;
    q.history.push(audit(w, "draft", "sent", `Sent to ${businessesDb().clients.get(q.clientId)?.email ?? "the client"}${portalNote(q.clientId)}`));
    return toQuote(w, q);
  },

  async decideQuote(session, businessId, quoteId, decision, note, version) {
    await delay();
    const w = who(session, businessId);
    const customer = isCustomer(w);
    if (!customer && !canQuote(w)) throw forbidden("Your role doesn't include quotes.");
    quotesOn(w);
    const q = quoteIn(w, quoteId);
    checkVersion(q.version, version);
    if (quoteStatusOf(w, q) === "expired") throw problem(409, "quote_expired", "Quote has expired", customer ? "This quote is past its valid-until date. Ask us for an updated one." : "This quote is past its valid-until date. Write a new one.");
    if (q.status !== "sent") throw conflict("quote_decided", "This quote has already been answered.");
    q.status = decision;
    q.decision = { by: w.m.name, on: w.today, note: note?.trim() || undefined };
    q.version++;
    q.history.push(audit(w, "sent", decision, `${decision === "accepted" ? "Accepted" : "Declined"}${customer ? " in the portal" : " on the client's behalf"}${note?.trim() ? `: ${note.trim()}` : ""}`));
    return toQuote(w, q);
  },

  async scheduleQuote(session, businessId, quoteId, input, version, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "bookings.manage");
    moduleOn(w, "bookings");
    const q = quoteIn(w, quoteId);
    checkVersion(q.version, version);
    if (q.status !== "accepted" && q.status !== "invoiced") throw conflict("quote_not_accepted", "Only an accepted quote can be scheduled.");
    if (q.jobId) throw conflict("quote_scheduled", "This quote already has a job.");
    writableLocation(w, q.locationId);
    return once(`qs:${key}`, () => {
      const s = sales();
      const svId = q.lines.find((l) => l.serviceId)?.serviceId ?? servicesOf(w).find((x) => x.active)?.id;
      if (!svId) throw validation([{ field: "serviceId", code: "required", message: "Add a service to your catalogue first." }]);
      const j = newJob(w, { clientId: q.clientId, serviceId: svId, locationId: q.locationId, valueMinor: totalsOf(w, q.lines).total.amountMinor, quoteId: q.id, instructions: q.note, note: `Created from quote ${q.number}` });
      j.title = q.title;
      try {
        applyDispatch(w, j, input);
      } catch (e) {
        s.jobs.delete(j.id);
        throw e;
      }
      Object.assign(q, { jobId: j.id, bookingId: j.bookingId, version: q.version + 1 });
      q.history.push(audit(w, q.status, q.status, `Scheduled as booking and job ${j.number}`));
      if (q.requestId) {
        const r = s.requests.get(q.requestId);
        if (r) Object.assign(r, { status: "scheduled", jobId: j.id, version: r.version + 1 });
      }
      return toJob(w, j);
    });
  },

  async invoiceQuote(session, businessId, quoteId, version, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    const q = quoteIn(w, quoteId);
    checkVersion(q.version, version);
    if (q.status !== "accepted") throw conflict("quote_not_accepted", q.status === "invoiced" ? "This quote has already been invoiced." : "Only an accepted quote can be turned into an invoice.");
    return once(`qi:${key}`, () => {
      const s = sales();
      const i: StoredInvoice = { id: nextId("inv"), businessId: w.b.id, number: `${prefixOf(w)}-${nextNumber(s, w.b.id, "inv", 2400 + s.invoices.size)}`, clientId: q.clientId, locationId: q.locationId, issuedOn: w.today, dueOn: addDaysToLocalDate(w.today, 30), lines: q.lines.map((l) => ({ ...l, id: nextId("ln") })), status: "draft", payments: [], quoteId: q.id, jobId: q.jobId, history: [audit(w, undefined, "draft", `Converted from quote ${q.number}`)], version: 1 };
      s.invoices.set(i.id, i);
      Object.assign(q, { status: "invoiced", invoiceId: i.id, version: q.version + 1 });
      q.history.push(audit(w, "accepted", "invoiced", `Converted to invoice ${i.number}`));
      return toInvoice(w, i);
    });
  },

  // ---- Invoices ----
  async businessInvoices(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.view");
    moduleOn(w, "invoicing");
    return visibleInvoices(w, locationId).map((i) => toInvoice(w, i));
  },

  async businessInvoice(session, businessId, invoiceId) {
    await delay();
    const w = who(session, businessId);
    if (!isCustomer(w)) need(w, "finance.view");
    moduleOn(w, "invoicing");
    return toInvoice(w, invoiceIn(w, invoiceId));
  },

  async createInvoice(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    const c = clientOf(w, input.clientId);
    const errors = [...checkLines(input.lines)];
    if (!DATE.test(input.dueOn ?? "") || input.dueOn < w.today) errors.push({ field: "dueOn", code: "invalid", message: "Choose today or a later date." });
    errorsOr(errors);
    const s = sales();
    const j = input.jobId ? s.jobs.get(input.jobId) : undefined;
    if (input.jobId && (!j || j.clientId !== c.id)) throw validation([{ field: "jobId", code: "invalid", message: "Choose one of this client's jobs." }]);
    return once(`inv:${key}`, () => {
      const i: StoredInvoice = { id: nextId("inv"), businessId: w.b.id, number: `${prefixOf(w)}-${nextNumber(s, w.b.id, "inv", 2400 + s.invoices.size)}`, clientId: c.id, locationId: c.locationId, issuedOn: w.today, dueOn: input.dueOn, lines: storeLines(input.lines), status: "draft", payments: [], jobId: j?.id, history: [audit(w, undefined, "draft", j ? `Invoice created for job ${j.number}` : "Invoice created")], version: 1 };
      s.invoices.set(i.id, i);
      return toInvoice(w, i);
    });
  },

  async invoiceJob(session, businessId, jobId, key) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    const j = jobIn(w, jobId);
    if (!["completed", "verified"].includes(j.status)) throw problem(409, "job_not_done", "Job isn't finished", "Invoice a job once it's completed.");
    const s = sales();
    if ([...s.invoices.values()].some((i) => i.jobId === j.id && i.status !== "void")) throw conflict("job_invoiced", "This job already has an invoice.");
    return once(`ij:${key}`, () => {
      const q = j.quoteId ? s.quotes.get(j.quoteId) : undefined;
      const sv = j.serviceId ? s.services.get(j.serviceId) : undefined;
      const lines = q ? q.lines.map((l) => ({ ...l, id: nextId("ln") })) : [lineOf(nextId("ln"), { description: `${j.title} (${j.number})`, quantity: 1, unitMinor: j.valueMinor, taxRateBps: sv?.taxRateBps ?? 0, serviceId: j.serviceId })];
      const i: StoredInvoice = { id: nextId("inv"), businessId: w.b.id, number: `${prefixOf(w)}-${nextNumber(s, w.b.id, "inv", 2400 + s.invoices.size)}`, clientId: j.clientId, locationId: j.locationId, issuedOn: w.today, dueOn: addDaysToLocalDate(w.today, 30), lines, status: "draft", payments: [], quoteId: q?.id, jobId: j.id, history: [audit(w, undefined, "draft", `Invoice created for job ${j.number}`)], version: 1 };
      s.invoices.set(i.id, i);
      j.history.push(audit(w, j.status, j.status, `Invoiced as ${i.number}`));
      j.version++;
      return toInvoice(w, i);
    });
  },

  async sendInvoice(session, businessId, invoiceId, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    const i = invoiceIn(w, invoiceId);
    checkVersion(i.version, version);
    if (i.status !== "draft") throw conflict("invoice_sent", "This invoice was already sent.");
    i.status = "sent";
    i.issuedOn = w.today;
    if (i.dueOn < w.today) i.dueOn = addDaysToLocalDate(w.today, 30);
    i.version++;
    i.history.push(audit(w, "draft", "sent", `Sent to ${businessesDb().clients.get(i.clientId)?.email ?? "the client"}${portalNote(i.clientId)}`));
    return toInvoice(w, i);
  },

  async recordInvoicePayment(session, businessId, invoiceId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    const i = invoiceIn(w, invoiceId);
    checkVersion(i.version, version);
    if (i.status !== "sent") throw conflict("not_payable", "Only a sent invoice with money owed can take a payment.");
    const balance = invoiceTotalMinor(i) - paidMinor(i);
    const errors: FieldError[] = [];
    if (!(Number.isInteger(input.amountMinor) && input.amountMinor > 0)) errors.push({ field: "amountMinor", code: "invalid", message: "Enter an amount above 0." });
    else if (input.amountMinor > balance) errors.push({ field: "amountMinor", code: "too_much", message: `That's more than the ${w.b.currency} ${(balance / 100).toFixed(2)} still owed.` });
    if (!DATE.test(input.on ?? "") || input.on > w.today) errors.push({ field: "on", code: "invalid", message: "Choose the date it arrived (today or earlier)." });
    errorsOr(errors);
    const before = invoiceStatusOf(w, i);
    i.payments.push({ id: nextId("pay"), on: input.on, amountMinor: input.amountMinor, method: input.method, reference: input.reference?.trim() || undefined, by: w.m.name });
    if (input.amountMinor === balance) i.status = "paid";
    i.version++;
    const after = invoiceStatusOf(w, i);
    i.history.push(audit(w, before, after, `Payment of ${w.b.currency} ${(input.amountMinor / 100).toFixed(2)} recorded (${input.method.replace("_", " ")}${input.reference ? `, ${input.reference.trim()}` : ""})`));
    return toInvoice(w, i);
  },

  async voidInvoice(session, businessId, invoiceId, reason, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    const i = invoiceIn(w, invoiceId);
    checkVersion(i.version, version);
    if (i.status === "void" || i.status === "paid") throw conflict("not_voidable", "A paid or void invoice can't be voided.");
    if (i.payments.length) throw conflict("has_payments", "This invoice has payments. Refund them outside CollabMint first, then void it.");
    if (!has(reason)) throw validation([{ field: "reason", code: "required", message: "Say why, for the audit trail." }]);
    const before = invoiceStatusOf(w, i);
    i.status = "void";
    i.version++;
    i.history.push(audit(w, before, "void", reason.trim()));
    if (i.quoteId) {
      const q = sales().quotes.get(i.quoteId);
      if (q && q.invoiceId === i.id) {
        Object.assign(q, { status: "accepted", invoiceId: undefined, version: q.version + 1 });
        q.history.push(audit(w, "invoiced", "accepted", `Invoice ${i.number} voided`));
      }
    }
    return toInvoice(w, i);
  },

  // ---- Expenses ----
  async businessExpenses(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    if (!w.perms.includes("finance.view") && !w.perms.includes("bookings.manage")) throw forbidden("Your role doesn't include expenses.");
    moduleOn(w, "invoicing");
    const locs = inScope(w, locationId);
    return [...sales().expenses.values()]
      .filter((x) => x.businessId === w.b.id && locs.includes(x.locationId) && (w.perms.includes("finance.view") || x.byId === w.m.id))
      .sort((a, b) => b.on.localeCompare(a.on))
      .map((x) => toExpense(w, x));
  },

  async createExpense(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    if (!w.perms.includes("finance.view") && !w.perms.includes("bookings.manage")) throw forbidden("Your role doesn't include expenses.");
    moduleOn(w, "invoicing");
    const errors: FieldError[] = [];
    if (!has(input.vendor)) errors.push({ field: "vendor", code: "required", message: "Who did you pay?" });
    if (!DATE.test(input.on ?? "") || input.on > w.today) errors.push({ field: "on", code: "invalid", message: "Choose the date you paid (today or earlier)." });
    if (!(Number.isInteger(input.amountMinor) && input.amountMinor > 0)) errors.push({ field: "amountMinor", code: "invalid", message: "Enter the amount paid, tax included." });
    if (!(Number.isInteger(input.taxMinor) && input.taxMinor >= 0 && input.taxMinor <= input.amountMinor)) errors.push({ field: "taxMinor", code: "invalid", message: "Tax can't be more than the amount." });
    errorsOr(errors);
    writableLocation(w, input.locationId);
    if (input.jobId) {
      const j = sales().jobs.get(input.jobId);
      if (!j || j.businessId !== w.b.id) throw validation([{ field: "jobId", code: "invalid", message: "Choose one of your jobs." }]);
    }
    return once(`exp:${key}`, () => {
      const x: StoredExpense = { id: nextId("ex"), businessId: w.b.id, on: input.on, category: input.category, vendor: input.vendor.trim(), description: input.description?.trim() || undefined, amountMinor: input.amountMinor, taxMinor: input.taxMinor, locationId: input.locationId, jobId: input.jobId, receipt: input.receipt ? { name: input.receipt.name, url: mockUploadUrl(input.receipt.uploadId) } : undefined, byId: w.m.id, status: "submitted", version: 1 };
      sales().expenses.set(x.id, x);
      return toExpense(w, x);
    });
  },

  async decideExpense(session, businessId, expenseId, decision, note, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    const x = sales().expenses.get(expenseId);
    if (!x || x.businessId !== w.b.id || !w.scope.includes(x.locationId)) throw notFound();
    checkVersion(x.version, version);
    if (x.byId === w.m.id) throw forbidden("Someone else has to approve your own expense.");
    if (x.status !== "submitted") throw conflict("expense_decided", "This expense has already been decided.");
    if (decision === "rejected" && !has(note)) throw validation([{ field: "note", code: "required", message: "Say why, so they can fix it." }]);
    Object.assign(x, { status: decision, decision: { by: w.m.name, on: w.today, note: note?.trim() || undefined }, version: x.version + 1 });
    return toExpense(w, x);
  },

  // ---- Pay ----
  async businessPayRun(session, businessId, weekStart) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.view");
    moduleOn(w, "invoicing");
    moduleOn(w, "timesheets");
    if (!DATE.test(weekStart)) throw validation([{ field: "week", code: "invalid", message: "Choose a week." }]);
    return payRunOf(w, weekStartOf(weekStart));
  },

  async finaliseBusinessPayRun(session, businessId, weekStart) {
    await delay();
    const w = who(session, businessId);
    need(w, "finance.manage");
    moduleOn(w, "invoicing");
    moduleOn(w, "timesheets");
    const ws = weekStartOf(weekStart);
    const s = sales();
    if (s.payRuns.has(`${w.b.id}~${ws}`)) throw conflict("pay_finalised", "This week's pay is already finalised.");
    if (addDaysToLocalDate(ws, 6) >= w.today) throw problem(409, "week_open", "Week not over", "You can finalise pay once the week has ended.");
    const run = payRunOf(w, ws);
    if (!run.lines.length) throw problem(409, "nothing_to_pay", "Nothing approved yet", "Approve at least one timesheet for this week first.");
    const snapshot: PayRun = { ...run, status: "finalised", finalised: { by: w.m.name, at: new Date().toISOString() } };
    s.payRuns.set(`${w.b.id}~${ws}`, { businessId: w.b.id, weekStart: ws, snapshot });
    return snapshot;
  },

  // ---- Customer Portal ----
  async businessPortal(session, businessId) {
    await delay();
    const w = who(session, businessId);
    need(w, "portal.use");
    if (!isCustomer(w) || !w.m.clientId) throw notFound();
    const db = businessesDb();
    const s = sales();
    const c = db.clients.get(w.m.clientId);
    if (!c) throw notFound();
    const on = (m: "bookings" | "invoicing") => w.features.includes(m) && w.b.modules.includes(m);
    const jobs = on("bookings") ? [...s.jobs.values()].filter((j) => j.clientId === c.id).sort((a, b) => (b.start ?? "9999").localeCompare(a.start ?? "9999")) : [];
    return {
      client: toClient(w, c),
      jobs: jobs.map((j) => toJob(w, j)),
      bookings: on("bookings")
        ? [...db.bookings.values()]
            .filter((x) => x.clientId === c.id && !jobOfBooking(x.id))
            .sort((a, b) => b.start.localeCompare(a.start))
            .map((x) => ({ id: x.id, clientId: x.clientId, clientName: c.name, service: x.service, locationId: x.locationId, start: x.start, end: x.end, staff: x.staffId ? { id: x.staffId, name: memberName(x.staffId) } : undefined, status: x.status, price: money(w, x.priceMinor), version: x.version }))
        : [],
      quotes: on("bookings") || on("invoicing") ? [...s.quotes.values()].filter((q) => q.clientId === c.id && q.status !== "draft").sort((a, b) => b.issuedOn.localeCompare(a.issuedOn)).map((q) => toQuote(w, q)) : [],
      invoices: on("invoicing") ? clientInvoices(c.id).filter((i) => i.status !== "draft" && i.status !== "void").sort((a, b) => b.issuedOn.localeCompare(a.issuedOn)).map((i) => toInvoice(w, i)) : [],
      requests: [...s.requests.values()].filter((r) => r.clientId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toRequest),
      services: on("bookings") ? servicesOf(w).filter((x) => x.active).map((x) => toService(w, x)) : [],
      formsToFill: jobs
        .filter((j) => ["in_progress", "completed", "verified"].includes(j.status))
        .flatMap((j) => jobForms(w, j).filter((f) => f.audience === "customer" && !f.response).map((form) => ({ jobId: j.id, jobNumber: j.number, form }))),
    };
  },
};

// ---- Helpers that need the API section's context ---------------------------------------------------------------------

function requestIn(w: Who, requestId: string) {
  const r = sales().requests.get(requestId);
  if (!r || r.businessId !== w.b.id || !w.scope.includes(r.locationId)) throw notFound();
  return r;
}
function invoiceIn(w: Who, invoiceId: string) {
  const i = sales().invoices.get(invoiceId);
  if (!i || i.businessId !== w.b.id) throw notFound();
  if (isCustomer(w) ? i.clientId !== w.m.clientId || i.status === "draft" || i.status === "void" : !w.scope.includes(i.locationId)) throw notFound();
  return i;
}
function portalNote(clientId: string) {
  return [...businessesDb().members.values()].some((m) => m.clientId === clientId && m.status === "active") ? " and their portal" : "";
}
function serviceErrors(w: Who, input: { name: string; category: string; minutes: number; priceMinor: number; taxRateBps: number; formIds: string[] }): FieldError[] {
  const errors: FieldError[] = [];
  if (!has(input.name) || input.name.trim().length > 80) errors.push({ field: "name", code: "required", message: "Name the service." });
  if (!has(input.category)) errors.push({ field: "category", code: "required", message: "Choose or type a category." });
  if (!(Number.isInteger(input.minutes) && input.minutes >= 15 && input.minutes <= 720)) errors.push({ field: "minutes", code: "invalid", message: "Choose a length between 15 minutes and 12 hours." });
  if (!(Number.isInteger(input.priceMinor) && input.priceMinor >= 0)) errors.push({ field: "priceMinor", code: "invalid", message: "Enter a price like 250 or 250.50." });
  if (!(Number.isInteger(input.taxRateBps) && input.taxRateBps >= 0 && input.taxRateBps <= 5000)) errors.push({ field: "taxRateBps", code: "invalid", message: "Enter a tax rate from 0 to 50%." });
  const forms = sales().forms;
  if (input.formIds.some((id) => forms.get(id)?.businessId !== w.b.id)) errors.push({ field: "formIds", code: "invalid", message: "Choose your own forms." });
  return errors;
}
function formErrors(input: { name: string; fields: { label: string; kind: string; options?: string[] }[] }): FieldError[] {
  const errors: FieldError[] = [];
  if (!has(input.name) || input.name.trim().length > 80) errors.push({ field: "name", code: "required", message: "Name the form." });
  if (!input.fields.length) errors.push({ field: "fields", code: "required", message: "Add at least one question." });
  if (input.fields.length > 30) errors.push({ field: "fields", code: "too_many", message: "Keep a form to 30 questions or fewer." });
  const bad = input.fields.findIndex((f) => !has(f.label) || (f.kind === "choice" && (f.options ?? []).filter((o) => o.trim()).length < 2));
  if (bad >= 0) errors.push({ field: "fields", code: "invalid", message: `Question ${bad + 1}: write the question${input.fields[bad]!.kind === "choice" ? " and at least two options" : ""}.` });
  return errors;
}
function cleanField(x: Omit<FormField, "id">, id: string): FormField {
  return { id, label: x.label.trim(), kind: x.kind, required: x.required, options: x.kind === "choice" ? (x.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined, help: x.help?.trim() || undefined };
}
function linkServices(w: Who, formId: string, serviceIds: string[]) {
  for (const sv of sales().services.values()) {
    if (sv.businessId !== w.b.id) continue;
    const want = serviceIds.includes(sv.id);
    const has_ = sv.formIds.includes(formId);
    if (want && !has_) sv.formIds = [...sv.formIds, formId];
    if (!want && has_) sv.formIds = sv.formIds.filter((x) => x !== formId);
  }
}
