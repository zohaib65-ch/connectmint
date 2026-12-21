"use client";

// Customer management (module 6): client profiles with contacts, notes and the full history (bookings, jobs, quotes,
// invoices, payments), inquiries, follow-ups with reminders, and appointments. Writing needs clients.manage; anyone
// who can see a client can add a note. Money only shows to roles that can see it.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarClockIcon, CalendarPlusIcon, ContactIcon, InboxIcon, ListChecksIcon, MailIcon, PencilIcon, PhoneIcon, PlusIcon, StickyNoteIcon, Trash2Icon, UserPlusIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DateInput, FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { formatInZone } from "@/lib/format/date";
import type { Appointment, Business, BusinessClient, BusinessMember, ClientActivity, ClientProfile, FollowUp, Inquiry } from "@/lib/api/domains/businesses/types";
import {
  addContactAction,
  addNoteAction,
  convertInquiryAction,
  createAppointmentAction,
  createFollowUpAction,
  createInquiryAction,
  removeContactAction,
  setAppointmentStatusAction,
  setFollowUpDoneAction,
  setInquiryStatusAction,
  updateClientAction,
} from "../actions";
import { activityKindLabel, appointmentBadge, appointmentKindLabel, can, channelLabel, clientBadge, inquiryBadge, moduleOn } from "../labels";
import { locationName } from "./BusinessBits";
import { LENGTHS, moneyOf, TIMES } from "./SalesBits";

const staffOf = (members: BusinessMember[], locationId?: string) => members.filter((m) => m.role !== "customer" && (m.status === "active" || m.status === "on_leave") && (!locationId || m.locationIds.includes(locationId)));
const locOptions = (b: Business) => b.locations.filter((l) => !l.paused).map((l) => ({ value: l.id, label: l.name }));

export type ClientsTab = "clients" | "inquiries" | "follow-ups" | "appointments";
export function ClientsNav({ business: b, active, overdue }: { business: Business; active: ClientsTab; overdue?: number }) {
  const base = `/business/${b.slug}/clients`;
  return (
    <NavTabs
      label="Clients"
      active={active}
      scroll
      className="mb-6"
      tabs={[
        { id: "clients", label: "Clients", href: base },
        { id: "inquiries", label: "Inquiries", href: `${base}/inquiries` },
        { id: "follow-ups", label: "Follow-ups", href: `${base}/follow-ups`, count: overdue || undefined },
        { id: "appointments", label: "Appointments", href: `${base}/appointments` },
      ]}
    />
  );
}

// ---- Profile -------------------------------------------------------------------------------------------------------------

export function ClientProfileScreen({ business: b, profile: p, members, tab, today }: { business: Business; profile: ClientProfile; members: BusinessMember[]; tab: "overview" | "history" | "notes"; today: string }) {
  const c = p.client;
  const manage = can(b, "clients.manage");
  const base = `/business/${b.slug}`;
  const fin = can(b, "finance.view");
  const [editing, setEditing] = useState(false);
  const [followUp, setFollowUp] = useState(false);
  const [appt, setAppt] = useState(false);
  const paused = b.locations.find((l) => l.id === c.locationId)?.paused;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge {...clientBadge[c.status]} />
        {c.portal ? <Badge variant="outline">Customer Portal</Badge> : null}
        {b.locations.length > 1 ? <Badge variant="outline">{locationName(b, c.locationId)}</Badge> : null}
        {c.followUps.overdue ? <Badge variant="destructive">{c.followUps.overdue} follow-up{c.followUps.overdue === 1 ? "" : "s"} overdue</Badge> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {manage && !paused ? (
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <PencilIcon aria-hidden />
              Edit details
            </Button>
            <Button variant="outline" onClick={() => setFollowUp(true)}>
              <ListChecksIcon aria-hidden />
              Add follow-up
            </Button>
            <Button variant="outline" onClick={() => setAppt(true)}>
              <CalendarClockIcon aria-hidden />
              Book appointment
            </Button>
          </>
        ) : null}
        {moduleOn(b, "bookings") && can(b, "bookings.manage") && !paused ? (
          <ButtonLink variant="outline" href={`${base}/bookings/requests?new=1&client=${c.id}`}>
            <CalendarPlusIcon aria-hidden />
            New service request
          </ButtonLink>
        ) : null}
        {(can(b, "finance.manage") || can(b, "bookings.manage")) && (moduleOn(b, "invoicing") || moduleOn(b, "bookings")) && !paused ? (
          <ButtonLink href={`${base}/finance/quotes?new=1&client=${c.id}`}>
            <PlusIcon aria-hidden />
            New quote
          </ButtonLink>
        ) : null}
      </div>
      <StatGroup
        label="Client summary"
        stats={[
          { label: "Bookings", href: `/business/${b.slug}/clients/${c.id}?tab=history`, value: String(p.totals.bookings), hint: `${p.totals.jobs} job${p.totals.jobs === 1 ? "" : "s"}` },
          ...(can(b, "finance.manage") || can(b, "bookings.manage") || fin ? [{ label: "Quotes", href: `/business/${b.slug}/clients/${c.id}?tab=history`, value: String(p.totals.quotes) }] : []),
          ...(fin
            ? [
                { label: "Paid", href: `/business/${b.slug}/clients/${c.id}?tab=history`, value: moneyOf(b, p.totals.paid.amountMinor), hint: `of ${moneyOf(b, p.totals.invoiced.amountMinor)} invoiced` },
                { label: "Still owed", href: `/business/${b.slug}/finance?status=unpaid`, value: moneyOf(b, p.totals.balance.amountMinor), hint: c.balanceMinor ? "Open invoices" : "Nothing owed" },
              ]
            : []),
        ]}
      />
      <NavTabs
        label="Client sections"
        active={tab}
        scroll
        tabs={[
          { id: "overview", label: "Overview", href: `${base}/clients/${c.id}` },
          { id: "history", label: "History", href: `${base}/clients/${c.id}?tab=history`, count: p.history.length || undefined },
          { id: "notes", label: "Notes", href: `${base}/clients/${c.id}?tab=notes`, count: p.notes.length || undefined },
        ]}
      />
      {tab === "overview" ? <Overview business={b} profile={p} today={today} /> : tab === "history" ? <History business={b} items={p.history} /> : <Notes business={b} profile={p} />}
      {editing ? <EditClient business={b} client={c} onClose={() => setEditing(false)} /> : null}
      {followUp ? <FollowUpDialog business={b} clients={[c]} members={members} preset={{ clientId: c.id }} today={today} onClose={() => setFollowUp(false)} /> : null}
      {appt ? <AppointmentDialog business={b} clients={[c]} members={members} preset={c.id} today={today} onClose={() => setAppt(false)} /> : null}
    </div>
  );
}

function Overview({ business: b, profile: p, today }: { business: Business; profile: ClientProfile; today: string }) {
  const manage = can(b, "clients.manage");
  const { run, pending, errors } = useAdminWrite();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", role: "", email: "", phone: "", primary: false });
  const c = p.client;
  const upcoming = p.appointments.filter((a) => a.status === "scheduled");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard
        title="Contacts"
        action={
          manage ? (
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <UserPlusIcon aria-hidden />
              Add contact
            </Button>
          ) : undefined
        }
      >
        {c.address ? <p className="mb-3 text-sm text-muted-foreground">{c.address}</p> : null}
        <ul className="divide-y">
          {p.contacts.map((x) => (
            <li key={x.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <span className="min-w-0">
                <span className="block font-medium">
                  {x.name} {x.primary ? <Badge variant="outline" className="ml-1">Main contact</Badge> : null}
                </span>
                {x.role ? <span className="block text-sm text-muted-foreground">{x.role}</span> : null}
                <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {x.email ? (
                    <a href={`mailto:${x.email}`} className="inline-flex min-h-11 items-center gap-1 text-primary underline-offset-4 hover:underline sm:min-h-0">
                      <MailIcon aria-hidden className="size-4" />
                      {x.email}
                    </a>
                  ) : null}
                  {x.phone ? (
                    <a href={`tel:${x.phone.replace(/\s/g, "")}`} className="inline-flex min-h-11 items-center gap-1 text-primary underline-offset-4 hover:underline sm:min-h-0">
                      <PhoneIcon aria-hidden className="size-4" />
                      {x.phone}
                    </a>
                  ) : null}
                </span>
              </span>
              {manage && !x.primary ? (
                <ConfirmDialog
                  trigger={
                    <Button size="sm" variant="ghost" aria-label={`Remove ${x.name}`}>
                      <Trash2Icon aria-hidden />
                    </Button>
                  }
                  title={`Remove ${x.name}?`}
                  description="They stay in past history; they just won't be listed as a contact."
                  confirmLabel="Remove"
                  tone="destructive"
                  onConfirm={async () => Boolean(await run(() => removeContactAction(b.id, c.id, x.id), { success: "Contact removed" }))}
                />
              ) : null}
            </li>
          ))}
        </ul>
      </SectionCard>
      <SectionCard title="Follow-ups">
        {p.followUps.length ? <FollowUpList business={b} items={p.followUps} today={today} compact /> : <p className="text-sm text-muted-foreground">No follow-ups. Add one to get a reminder on the dashboard.</p>}
      </SectionCard>
      <SectionCard title="Appointments">
        {p.appointments.length ? (
          <ul className="divide-y">
            {(upcoming.length ? upcoming : p.appointments.slice(0, 3)).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <span className="block font-medium">{a.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {formatInZone(a.start, "datetime", b.timeZone)}
                    {a.staff ? ` · ${a.staff.name}` : ""}
                  </span>
                </span>
                <StatusBadge size="sm" {...appointmentBadge[a.status]} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No appointments yet.</p>
        )}
      </SectionCard>
      <SectionCard title="Latest activity">
        {p.history.length ? <History business={b} items={p.history.slice(0, 5)} bare /> : <p className="text-sm text-muted-foreground">Nothing yet.</p>}
      </SectionCard>
      {adding ? (
        <ResponsiveDialog
          open
          onOpenChange={setAdding}
          title={`Add a contact at ${c.name}`}
          description="People you deal with: accounts, site managers, reception."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => addContactAction(b.id, c.id, f), { success: `${f.name || "Contact"} added` });
                if (r) {
                  setAdding(false);
                  setF({ name: "", role: "", email: "", phone: "", primary: false });
                }
              }}
            >
              Add contact
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput id="ct-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
              <TextInput id="ct-role" label="Role (optional)" value={f.role} onChange={(role) => setF({ ...f, role })} maxLength={60} />
              <TextInput id="ct-email" type="email" label="Email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} />
              <TextInput id="ct-phone" label="Phone" value={f.phone} onChange={(phone) => setF({ ...f, phone })} error={errors.phone} maxLength={30} />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="ct-primary" checked={f.primary} onCheckedChange={(v) => setF({ ...f, primary: Boolean(v) })} />
              <Label htmlFor="ct-primary" className="font-normal">
                Make them the main contact (quotes and invoices go to them)
              </Label>
            </div>
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

function History({ business: b, items, bare }: { business: Business; items: ClientActivity[]; bare?: boolean }) {
  const [kind, setKind] = useState("all");
  const kinds = [...new Set(items.map((i) => i.kind))];
  const rows = items.filter((i) => kind === "all" || i.kind === kind);
  return (
    <div className="space-y-4">
      {bare ? null : (
        <Toolbar>
          <FilterSelect label="Show" value={kind} onChange={setKind} options={[{ value: "all", label: "Everything" }, ...kinds.map((k) => ({ value: k, label: activityKindLabel[k] }))]} />
        </Toolbar>
      )}
      {rows.length ? (
        <ol className={bare ? "divide-y" : "divide-y rounded-card border bg-card"}>
          {rows.map((i) => (
            <li key={i.id} className={bare ? "py-3" : "p-4"}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block text-sm text-muted-foreground">
                    {activityKindLabel[i.kind]} · {formatInZone(i.at, "datetime", b.timeZone)}
                  </span>
                  {i.href ? (
                    <Link href={i.href} className="font-medium text-primary underline-offset-4 hover:underline">
                      {i.title}
                    </Link>
                  ) : (
                    <span className="font-medium">{i.title}</span>
                  )}
                  {i.detail ? <span className="block text-sm">{i.detail}</span> : null}
                </span>
                {i.status ? <Badge variant="outline">{i.status.replace("_", " ")}</Badge> : null}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState icon={InboxIcon} title="Nothing to show" description={items.length ? "Try showing everything." : "Bookings, jobs, quotes, invoices and notes for this client show here."} />
      )}
    </div>
  );
}

function Notes({ business: b, profile: p }: { business: Business; profile: ClientProfile }) {
  const { run, pending, errors } = useAdminWrite();
  const [body, setBody] = useState("");
  const [key, setKey] = useState(newKey);
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-card border bg-card p-4">
        <TextArea id="note-body" label="Add a note" value={body} onChange={setBody} error={errors.body} rows={3} maxLength={2000} description="The whole team that can see this client can read it." />
        <SubmitButton
          pending={pending}
          disabled={!body.trim()}
          onClick={async () => {
            const r = await run(() => addNoteAction(b.id, p.client.id, body, key), { success: "Note saved" });
            if (r) {
              setBody("");
              setKey(newKey());
            }
          }}
        >
          Save note
        </SubmitButton>
      </div>
      {p.notes.length ? (
        <ul className="space-y-3">
          {p.notes.map((n) => (
            <li key={n.id} className="rounded-card border bg-card p-4">
              <p className="whitespace-pre-line">{n.body}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {n.by} · {formatInZone(n.at, "datetime", b.timeZone)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={StickyNoteIcon} title="No notes yet" description="Keep access codes, preferences and what was agreed here." />
      )}
    </div>
  );
}

function EditClient({ business: b, client: c, onClose }: { business: Business; client: BusinessClient; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState({ name: c.name, contact: c.contact, email: c.email, phone: c.phone ?? "", address: c.address ?? "", locationId: c.locationId, status: c.status as string });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit ${c.name}`}
      description="Changes show on new quotes and invoices; ones already sent keep what they said."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const r = await run(() => updateClientAction(b.id, c.id, { ...f, phone: f.phone || undefined, address: f.address || undefined }, c.version), { success: "Client saved" });
            if (r) onClose();
          }}
        >
          Save
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="ec-name" label="Client or company name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="ec-contact" label="Main contact" value={f.contact} onChange={(contact) => setF({ ...f, contact })} error={errors.contact} maxLength={80} />
          <TextInput id="ec-email" type="email" label="Email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} />
          <TextInput id="ec-phone" label="Phone (optional)" value={f.phone} onChange={(phone) => setF({ ...f, phone })} maxLength={30} />
          <SelectInput id="ec-status" label="Status" value={f.status} onChange={(status) => setF({ ...f, status })} options={[{ value: "active", label: "Active" }, { value: "lead", label: "Lead" }, { value: "inactive", label: "Inactive" }]} />
        </div>
        <TextInput id="ec-addr" label="Site address (optional)" value={f.address} onChange={(address) => setF({ ...f, address })} maxLength={200} description="Copied onto new jobs as the site address." />
        {b.locations.length > 1 ? <SelectInput id="ec-loc" label="Location" value={f.locationId} onChange={(locationId) => setF({ ...f, locationId })} options={locOptions(b)} error={errors.locationId} /> : null}
      </div>
    </ResponsiveDialog>
  );
}

// ---- Inquiries -----------------------------------------------------------------------------------------------------------

export function InquiriesScreen({ business: b, inquiries, members, today, creating }: { business: Business; inquiries: Inquiry[]; members: BusinessMember[]; today: string; creating: boolean }) {
  const manage = can(b, "clients.manage");
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [status, setStatus] = useState("open");
  const [open, setOpen] = useState(creating && manage);
  const [follow, setFollow] = useState<Inquiry | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [key, setKey] = useState(newKey);
  const first = b.locations.find((l) => !l.paused)?.id ?? "";
  const blank = { name: "", email: "", phone: "", locationId: first, channel: "phone", serviceName: "", message: "" };
  const [f, setF] = useState(blank);
  const rows = inquiries.filter((q) => (status === "open" ? q.status === "new" || q.status === "contacted" : status === "all" || q.status === status));
  const act = async (q: Inquiry, s: Inquiry["status"]) => {
    setBusy(q.id);
    await run(() => setInquiryStatusAction(b.id, q.id, s, q.version), { success: `Marked as ${inquiryBadge[s].label.toLowerCase()}` });
    setBusy(null);
  };
  const columns: DataColumn<Inquiry>[] = [
    {
      id: "who",
      header: "From",
      cell: (q) => (
        <span className="flex flex-col">
          {q.clientId ? (
            <Link href={`/business/${b.slug}/clients/${q.clientId}`} className="font-medium text-primary underline-offset-4 hover:underline">
              {q.name}
            </Link>
          ) : (
            <span className="font-medium">{q.name}</span>
          )}
          <span className="text-sm text-muted-foreground">{[q.email, q.phone].filter(Boolean).join(" · ")}</span>
        </span>
      ),
    },
    { id: "msg", header: "Asked for", cell: (q) => <span className="flex flex-col"><span>{q.serviceName ?? "General"}</span><span className="line-clamp-2 text-sm text-muted-foreground">{q.message}</span></span> },
    { id: "via", header: "How", cell: (q) => <span className="flex flex-col"><span>{channelLabel[q.channel]}</span><span className="text-sm text-muted-foreground">{formatInZone(q.receivedAt, "datetime", b.timeZone)}</span></span>, hideOnMobile: true },
    { id: "who2", header: "Handled by", cell: (q) => q.assignee?.name ?? <span className="text-muted-foreground">Nobody yet</span>, hideOnMobile: true },
    { id: "status", header: "Status", cell: (q) => <StatusBadge size="sm" {...inquiryBadge[q.status]} /> },
    ...(manage
      ? [
          {
            id: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "end" as const,
            cell: (q: Inquiry) => (
              <div className="flex flex-wrap justify-end gap-2">
                {q.status === "new" ? (
                  <SubmitButton size="sm" variant="outline" pending={pending && busy === q.id} disabled={pending} onClick={() => act(q, "contacted")}>
                    Mark contacted
                  </SubmitButton>
                ) : null}
                {!q.clientId && q.status !== "lost" ? (
                  <SubmitButton
                    size="sm"
                    pending={pending && busy === `c${q.id}`}
                    disabled={pending}
                    onClick={async () => {
                      setBusy(`c${q.id}`);
                      const c = await run(() => convertInquiryAction(b.id, q.id, q.version, newKey()), { success: "Client added", refresh: false });
                      setBusy(null);
                      if (c) router.push(`/business/${b.slug}/clients/${c.id}`);
                    }}
                  >
                    Make client
                  </SubmitButton>
                ) : null}
                {q.status === "new" || q.status === "contacted" ? (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setFollow(q)}>
                      Follow up
                    </Button>
                    <SubmitButton size="sm" variant="ghost" pending={pending && busy === `w${q.id}`} disabled={pending} onClick={() => act(q, "won")}>
                      Won
                    </SubmitButton>
                    <SubmitButton size="sm" variant="ghost" pending={pending && busy === `l${q.id}`} disabled={pending} onClick={() => act(q, "lost")}>
                      Lost
                    </SubmitButton>
                  </>
                ) : null}
              </div>
            ),
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "open", label: "Open (new and contacted)" }, { value: "new", label: "New" }, { value: "won", label: "Won" }, { value: "lost", label: "Lost" }, { value: "all", label: "All" }]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setOpen(true)} disabled={!first}>
            <PlusIcon aria-hidden />
            Log an inquiry
          </Button>
        ) : null}
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(q) => q.id}
        caption="Inquiries"
        empty={<EmptyState icon={InboxIcon} title={inquiries.length ? "No inquiries match" : "No inquiries yet"} description={inquiries.length ? "Try another status." : "Calls, emails and website messages from people who might become clients."} />}
      />
      {open ? (
        <ResponsiveDialog
          open
          onOpenChange={setOpen}
          title="Log an inquiry"
          description="Someone asked about your services. Make them a client when they're ready."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => createInquiryAction(b.id, { ...f, email: f.email || undefined, phone: f.phone || undefined, serviceName: f.serviceName || undefined }, key), { success: "Inquiry logged" });
                if (r) {
                  setOpen(false);
                  setF(blank);
                  setKey(newKey());
                }
              }}
            >
              Save
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <TextInput id="iq-name" label="Name or company" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput id="iq-email" type="email" label="Email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} />
              <TextInput id="iq-phone" label="Phone" value={f.phone} onChange={(phone) => setF({ ...f, phone })} maxLength={30} />
              <SelectInput id="iq-ch" label="How they got in touch" value={f.channel} onChange={(channel) => setF({ ...f, channel })} options={(["phone", "email", "web", "walk_in"] as const).map((c) => ({ value: c, label: channelLabel[c] }))} />
              <TextInput id="iq-svc" label="Service (optional)" value={f.serviceName} onChange={(serviceName) => setF({ ...f, serviceName })} maxLength={80} />
            </div>
            {b.locations.length > 1 ? <SelectInput id="iq-loc" label="Location" value={f.locationId} onChange={(locationId) => setF({ ...f, locationId })} options={locOptions(b)} error={errors.locationId} /> : null}
            <TextArea id="iq-msg" label="What they asked for" value={f.message} onChange={(message) => setF({ ...f, message })} error={errors.message} maxLength={2000} />
          </div>
        </ResponsiveDialog>
      ) : null}
      {follow ? <FollowUpDialog business={b} clients={[]} members={members} preset={{ inquiryId: follow.id, clientId: follow.clientId, title: `Get back to ${follow.name}`, locationId: follow.locationId }} today={today} onClose={() => setFollow(null)} /> : null}
    </div>
  );
}

// ---- Follow-ups ------------------------------------------------------------------------------------------------------------

function FollowUpList({ business: b, items, today, compact }: { business: Business; items: FollowUp[]; today: string; compact?: boolean }) {
  const { run, pending } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  const mayTick = (f: FollowUp) => can(b, "clients.manage") || f.assignee?.id === b.viewer.memberId;
  return (
    <ul className="divide-y">
      {items.map((f) => (
        <li key={f.id} className="flex items-start gap-3 py-3">
          <Checkbox
            id={`fu-${f.id}`}
            className="mt-1"
            checked={f.status === "done"}
            disabled={!mayTick(f) || (pending && busy === f.id)}
            onCheckedChange={async (v) => {
              setBusy(f.id);
              await run(() => setFollowUpDoneAction(b.id, f.id, Boolean(v), f.version), { success: v ? "Follow-up done" : "Follow-up reopened" });
              setBusy(null);
            }}
          />
          <span className="min-w-0 flex-1">
            <Label htmlFor={`fu-${f.id}`} className={f.status === "done" ? "font-normal text-muted-foreground line-through" : "font-medium"}>
              {f.title}
            </Label>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              {f.status === "done" ? `Done ${f.doneOn ? fmtDate(f.doneOn, "dayMonth") : ""}` : f.dueOn === today ? "Due today" : f.overdue ? `Was due ${fmtDate(f.dueOn, "weekday")}` : `Due ${fmtDate(f.dueOn, "weekday")}`}
              {f.assignee ? ` · ${f.assignee.name}` : ""}
              {!compact && f.clientName ? (
                <>
                  {" · "}
                  {f.clientId ? (
                    <Link href={`/business/${b.slug}/clients/${f.clientId}`} className="text-primary underline-offset-4 hover:underline">
                      {f.clientName}
                    </Link>
                  ) : (
                    f.clientName
                  )}
                </>
              ) : null}
            </span>
            {f.note ? <span className="mt-1 block text-sm">{f.note}</span> : null}
          </span>
          {f.overdue ? <Badge variant="destructive">Overdue</Badge> : f.status === "open" && f.dueOn === today ? <Badge variant="outline">Today</Badge> : null}
        </li>
      ))}
    </ul>
  );
}

export function FollowUpsScreen({ business: b, followUps, clients, members, today }: { business: Business; followUps: FollowUp[]; clients: BusinessClient[]; members: BusinessMember[]; today: string }) {
  const manage = can(b, "clients.manage");
  const [who, setWho] = useState(manage ? "all" : "mine");
  const [state, setState] = useState("open");
  const [open, setOpen] = useState(false);
  const rows = followUps.filter((f) => (who === "all" || f.assignee?.id === b.viewer.memberId) && (state === "all" || f.status === state));
  const overdue = rows.filter((f) => f.overdue);
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Whose" value={who} onChange={setWho} options={[{ value: "mine", label: "Mine" }, { value: "all", label: "Everyone's" }]} />
        <FilterSelect label="Status" value={state} onChange={setState} options={[{ value: "open", label: "To do" }, { value: "done", label: "Done" }, { value: "all", label: "All" }]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setOpen(true)} disabled={!clients.length}>
            <PlusIcon aria-hidden />
            Add follow-up
          </Button>
        ) : null}
      </Toolbar>
      {overdue.length ? (
        <p role="status" className="text-sm font-medium text-destructive">
          {overdue.length} overdue. Overdue and today&rsquo;s follow-ups also show as reminders on the dashboard.
        </p>
      ) : null}
      {rows.length ? (
        <div className="rounded-card border bg-card px-4">
          <FollowUpList business={b} items={rows} today={today} />
        </div>
      ) : (
        <EmptyState icon={ListChecksIcon} title={followUps.length ? "Nothing here" : "No follow-ups yet"} description={followUps.length ? "Try everyone's, or done ones." : "Set a date to call or email a client back, and get a reminder on the dashboard."} />
      )}
      {open ? <FollowUpDialog business={b} clients={clients} members={members} preset={{}} today={today} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function FollowUpDialog({ business: b, clients, members, preset, today, onClose }: { business: Business; clients: BusinessClient[]; members: BusinessMember[]; preset: { clientId?: string; inquiryId?: string; title?: string; locationId?: string }; today: string; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ title: preset.title ?? "", clientId: preset.clientId ?? clients[0]?.id ?? "", dueOn: today, assigneeId: b.viewer.memberId, note: "" });
  const loc = preset.locationId ?? clients.find((c) => c.id === f.clientId)?.locationId;
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add a follow-up"
      description="It shows as a reminder on the dashboard on the day, and stays there until it's ticked off."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const r = await run(() => createFollowUpAction(b.id, { title: f.title, clientId: f.clientId || undefined, inquiryId: preset.inquiryId, dueOn: f.dueOn, assigneeId: f.assigneeId, note: f.note || undefined }, key), { success: "Follow-up added" });
            if (r) onClose();
          }}
        >
          Add follow-up
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="fu-title" label="What to do" value={f.title} onChange={(title) => setF({ ...f, title })} error={errors.title} maxLength={120} placeholder="Call back about the quote" />
        {clients.length > 1 ? <SelectInput id="fu-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={clients.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} /> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput id="fu-due" label="When" value={f.dueOn} onChange={(dueOn) => setF({ ...f, dueOn })} error={errors.dueOn} />
          <SelectInput id="fu-who" label="Who" value={f.assigneeId} onChange={(assigneeId) => setF({ ...f, assigneeId })} options={staffOf(members, loc).map((m) => ({ value: m.id, label: m.id === b.viewer.memberId ? `${m.name} (you)` : m.name }))} error={errors.assigneeId} />
        </div>
        <TextArea id="fu-note" label="Note (optional)" value={f.note} onChange={(note) => setF({ ...f, note })} maxLength={500} />
      </div>
    </ResponsiveDialog>
  );
}

// ---- Appointments --------------------------------------------------------------------------------------------------------

export function AppointmentsScreen({ business: b, appointments, clients, members, today }: { business: Business; appointments: Appointment[]; clients: BusinessClient[]; members: BusinessMember[]; today: string }) {
  const manage = can(b, "clients.manage");
  const { run, pending } = useAdminWrite();
  const [when, setWhen] = useState("upcoming");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const nowIso = new Date().toISOString();
  const rows = appointments.filter((a) => (when === "upcoming" ? a.status === "scheduled" && a.end >= nowIso : when === "past" ? a.end < nowIso || a.status !== "scheduled" : true));
  const set = async (a: Appointment, s: "done" | "cancelled") => {
    setBusy(a.id + s);
    await run(() => setAppointmentStatusAction(b.id, a.id, s, a.version), { success: s === "done" ? "Marked as done" : "Appointment cancelled" });
    setBusy(null);
  };
  const columns: DataColumn<Appointment>[] = [
    { id: "when", header: "When", cell: (a) => <span className="flex flex-col"><DateText value={a.start} format="date" timeZone={b.timeZone} className="font-medium" /><DateText value={a.start} end={a.end} format="timeRange" timeZone={b.timeZone} className="text-sm text-muted-foreground" /></span> },
    { id: "client", header: "Client", cell: (a) => <Link href={`/business/${b.slug}/clients/${a.clientId}`} className="font-medium text-primary underline-offset-4 hover:underline">{a.clientName}</Link> },
    { id: "what", header: "What", cell: (a) => <span className="flex flex-col"><span>{a.title}</span><span className="text-sm text-muted-foreground">{appointmentKindLabel[a.kind]}</span></span> },
    { id: "who", header: "With", cell: (a) => a.staff?.name ?? <span className="text-muted-foreground">Nobody yet</span>, hideOnMobile: true },
    { id: "status", header: "Status", cell: (a) => <StatusBadge size="sm" {...appointmentBadge[a.status]} /> },
    ...(manage
      ? [
          {
            id: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "end" as const,
            cell: (a: Appointment) =>
              a.status === "scheduled" ? (
                <div className="flex justify-end gap-2">
                  <SubmitButton size="sm" variant="outline" pending={pending && busy === `${a.id}done`} disabled={pending} onClick={() => set(a, "done")}>
                    Done
                  </SubmitButton>
                  <SubmitButton size="sm" variant="ghost" pending={pending && busy === `${a.id}cancelled`} disabled={pending} onClick={() => set(a, "cancelled")}>
                    Cancel
                  </SubmitButton>
                </div>
              ) : null,
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="When" value={when} onChange={setWhen} options={[{ value: "upcoming", label: "Upcoming" }, { value: "past", label: "Past and closed" }, { value: "all", label: "All" }]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setOpen(true)} disabled={!clients.length}>
            <CalendarClockIcon aria-hidden />
            Book appointment
          </Button>
        ) : null}
      </Toolbar>
      <p className="text-sm text-muted-foreground">Meetings with clients, like site surveys and reviews. Paid work is booked as a job under Bookings.</p>
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(a) => a.id}
        caption="Appointments"
        empty={<EmptyState icon={ContactIcon} title={appointments.length ? "No appointments here" : "No appointments yet"} description={appointments.length ? "Try past or all." : "Book a site survey or a review with a client."} />}
      />
      {open ? <AppointmentDialog business={b} clients={clients} members={members} today={today} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function AppointmentDialog({ business: b, clients, members, preset, today, onClose }: { business: Business; clients: BusinessClient[]; members: BusinessMember[]; preset?: string; today: string; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const live = clients.filter((c) => c.status !== "inactive" && !b.locations.find((l) => l.id === c.locationId)?.paused);
  const [f, setF] = useState({ clientId: preset ?? live[0]?.id ?? "", title: "", kind: "site_survey", date: today, startTime: "10:00", durationMinutes: "60", staffId: b.viewer.memberId, note: "" });
  const loc = clients.find((c) => c.id === f.clientId)?.locationId;
  const staff = staffOf(members, loc);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Book an appointment"
      description="A meeting with the client. It shows in their history and on the bookings calendar."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const r = await run(() => createAppointmentAction(b.id, { ...f, durationMinutes: Number(f.durationMinutes), staffId: staff.some((m) => m.id === f.staffId) ? f.staffId : "", note: f.note || undefined }, key), { success: "Appointment booked" });
            if (r) onClose();
          }}
        >
          Book
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        {live.length > 1 ? <SelectInput id="ap-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={live.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} /> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="ap-title" label="What it's for" value={f.title} onChange={(title) => setF({ ...f, title })} error={errors.title} maxLength={120} />
          <SelectInput id="ap-kind" label="Type" value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={(Object.keys(appointmentKindLabel) as (keyof typeof appointmentKindLabel)[]).map((k) => ({ value: k, label: appointmentKindLabel[k] }))} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <DateInput id="ap-date" label="Date" value={f.date} onChange={(date) => setF({ ...f, date })} error={errors.date} />
          <SelectInput id="ap-time" label="Start" value={f.startTime} onChange={(startTime) => setF({ ...f, startTime })} options={TIMES} error={errors.startTime} />
          <SelectInput id="ap-len" label="Length" value={f.durationMinutes} onChange={(durationMinutes) => setF({ ...f, durationMinutes })} options={LENGTHS.slice(0, 7)} />
        </div>
        <SelectInput id="ap-staff" label="Who goes" value={staff.some((m) => m.id === f.staffId) ? f.staffId : ""} onChange={(staffId) => setF({ ...f, staffId })} options={[{ value: "", label: "Decide later" }, ...staff.map((m) => ({ value: m.id, label: m.name }))]} error={errors.staffId} />
        <TextArea id="ap-note" label="Note (optional)" value={f.note} onChange={(note) => setF({ ...f, note })} maxLength={500} />
      </div>
    </ResponsiveDialog>
  );
}
