"use client";

import { Building2Icon, LifeBuoyIcon, ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { FilterSelect, SearchBox, SelectInput, TextArea, Toolbar, problemText, useParamNav, DateInput } from "@/features/admin/components/kit";
import type { Paged, PlatformInvoice, PlatformOverview, PlatformPlan, SupportTicket, Tenant, TenantDetail, TenantStatus, TicketStatus } from "@/lib/api/domains/platform/types";
import { featureLabels } from "@/lib/entitlements/feature-labels";
import { planLabel, type FeatureKey } from "@/lib/entitlements/plans";
import { useOnline } from "@/hooks/use-online";
import { platformAction, type ActionResult } from "../actions";

const UTC = "UTC";
export const tenantStatus: Record<TenantStatus, { s: "pending" | "verified" | "overdue" | "late" | "revoked" | "cancelled"; l: string }> = {
  trialing: { s: "pending", l: "Trial" },
  active: { s: "verified", l: "Active" },
  past_due: { s: "overdue", l: "Payment failed" },
  grace: { s: "late", l: "Grace period" },
  suspended: { s: "revoked", l: "Suspended" },
  cancelled: { s: "cancelled", l: "Cancelled" },
};
const invStatus = { paid: { s: "paid", l: "Paid" }, open: { s: "pending", l: "Open" }, failed: { s: "overdue", l: "Failed" }, void: { s: "cancelled", l: "Void" } } as const;
const ticketStatus = { open: { s: "open", l: "Open" }, pending: { s: "pending", l: "Waiting on customer" }, resolved: { s: "resolved", l: "Resolved" } } as const;
const priority = { urgent: "Urgent", high: "High", normal: "Normal", low: "Low" } as const;

function useWrite() {
  const router = useRouter();
  const online = useOnline();
  const [pending, start] = useTransition();
  const run = <T,>(call: () => Promise<ActionResult<T>>, success?: string) =>
    new Promise<T | null>((resolve) => {
      if (!online) {
        toast.add({ title: "You're offline. Connect to make changes.", type: "error" });
        return resolve(null);
      }
      start(async () => {
        const r = await call();
        if (!r.ok) {
          toast.add({ title: r.problem.title ?? "That didn't work", description: problemText(r.problem), type: "error" });
          if (r.problem.status === 409) router.refresh();
          return resolve(null);
        }
        if (success) toast.add({ title: success, type: "success" });
        router.refresh();
        resolve(r.data);
      });
    });
  return { run, pending, online };
}

// ---------------------------------------------------------------- PLT-01

export function OverviewView({ data }: { data: PlatformOverview }) {
  return (
    <div className="space-y-6">
      <StatGroup
        label="Platform summary"
        stats={[
          { label: "Tenants", value: data.tenants, href: "/platform/tenants" },
          { label: "Monthly recurring revenue", value: new Intl.NumberFormat("en-US", { style: "currency", currency: data.mrr.currency, maximumFractionDigits: 0 }).format(data.mrr.amountMinor / 100), href: "/platform/invoices" },
          { label: "Failed payments", value: data.failedPayments, href: "/platform/invoices?status=failed" },
          { label: "Open tickets", value: data.openTickets, href: "/platform/support" },
          { label: "Trials", value: data.trialsEndingSoon, href: "/platform/tenants?status=trialing" },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Monthly recurring revenue" description="Last 6 months">
          <AppChart type="line" labels={data.mrrTrend.map((m) => m.month)} datasets={[{ label: "MRR", data: data.mrrTrend.map((m) => m.mrrMinor) }]} format={{ kind: "money", currency: data.mrr.currency }} ariaLabel="Monthly recurring revenue over the last 6 months" />
        </ChartCard>
        <ChartCard title="Tenants by plan">
          <AppChart type="doughnut" labels={Object.keys(data.byPlan).map((p) => planLabel[p as keyof typeof planLabel])} datasets={[{ label: "Tenants", data: Object.values(data.byPlan) }]} legend ariaLabel="Tenants by plan" />
        </ChartCard>
      </div>
      <SectionCard title="Needs attention">
        {data.attention.length ? (
          <ul className="divide-y">
            {data.attention.map((a) => (
              <li key={a.tenantId}>
                <Link href={`/platform/tenants/${a.tenantId}`} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:underline">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-muted-foreground">{a.reason}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Every tenant is in good standing.</p>
        )}
      </SectionCard>
    </div>
  );
}

// ---------------------------------------------------------------- PLT-02

export function TenantsView({ data, query }: { data: Paged<Tenant>; query: { q?: string; status?: string; plan?: string } }) {
  const router = useRouter();
  const nav = useParamNav("/platform/tenants", query);
  const cols: DataColumn<Tenant>[] = [
    { id: "name", header: "Tenant", cell: (t) => <span className="flex flex-col"><span className="font-medium">{t.name}{t.demo ? <Badge variant="outline" className="ml-2">Demo camp</Badge> : null}</span><span className="text-[13px] text-muted-foreground">{t.ownerName} · {t.country}</span></span> },
    { id: "plan", header: "Plan", cell: (t) => `${planLabel[t.plan]} (${t.interval})` },
    { id: "residents", header: "Residents", align: "end", hideOnMobile: true, cell: (t) => <span className="tabular">{t.residents}</span> },
    { id: "mrr", header: "MRR", align: "end", hideOnMobile: true, cell: (t) => <MoneyText value={t.mrr} /> },
    { id: "status", header: "Status", cell: (t) => <StatusBadge status={tenantStatus[t.status].s} label={tenantStatus[t.status].l} size="sm" /> },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <SearchBox label="Search tenant or owner" value={query.q ?? ""} onSearch={(q) => nav({ q })} />
        <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any status" }, ...Object.entries(tenantStatus).map(([value, s]) => ({ value, label: s.l }))]} />
        <FilterSelect label="Plan" value={query.plan ?? "all"} onChange={(v) => nav({ plan: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any plan" }, ...Object.entries(planLabel).map(([value, label]) => ({ value, label }))]} />
      </Toolbar>
      <DataTable
        caption="Tenants"
        columns={cols}
        rows={data.items}
        getRowId={(t) => t.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath="/platform/tenants"
        onRowClick={(t) => router.push(`/platform/tenants/${t.id}`)}
        mobileRow={(t) => (
          <Link href={`/platform/tenants/${t.id}`} className="flex items-start justify-between gap-3">
            <span>
              <span className="block font-medium">{t.name}</span>
              <span className="block text-[13px] text-muted-foreground">{planLabel[t.plan]} · {t.residents} residents</span>
            </span>
            <StatusBadge status={tenantStatus[t.status].s} label={tenantStatus[t.status].l} size="sm" />
          </Link>
        )}
        empty={<EmptyState icon={Building2Icon} title="No tenants match" description="Try another name, status or plan." />}
      />
    </div>
  );
}

// ---------------------------------------------------------------- PLT-03

export function TenantDetailView({ t }: { t: TenantDetail }) {
  const { run, pending, online } = useWrite();
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("7");
  const [adding, setAdding] = useState(false);
  const [ov, setOv] = useState({ feature: "" as FeatureKey | "", enabled: true, reason: "", expiresOn: "" });
  const status = (action: "suspend" | "restore" | "extend_grace", label: string) =>
    run(() => platformAction("setTenantStatus", t.id, { action, reason: reason.trim(), days: Number(days) }, t.version), label);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Account" action={<StatusBadge status={tenantStatus[t.status].s} label={tenantStatus[t.status].l} size="sm" />}>
          <MetaList
            items={[
              { label: "Plan", value: `${planLabel[t.plan]} (${t.interval})` },
              { label: "MRR", value: <MoneyText value={t.mrr} /> },
              { label: "Residents", value: t.residents },
              { label: "Owner", value: t.ownerName },
              { label: "Created", value: <DateText value={t.createdAt} format="dateLong" timeZone={UTC} /> },
              ...(t.graceEndsAt ? [{ label: "Grace ends", value: <DateText value={t.graceEndsAt} format="dateLong" timeZone={UTC} /> }] : []),
            ]}
          />
          <div className="mt-4 flex flex-wrap gap-2">
            {t.status !== "suspended" ? (
              <ConfirmDialog trigger={<Button variant="destructive" size="sm" disabled={!online || pending}>Suspend</Button>} title={`Suspend ${t.name}?`} description="The camp becomes read-only at once. Exports stay available." confirmLabel="Suspend" tone="destructive" requireText={t.slug} onConfirm={async () => (reason.trim() ? !!(await status("suspend", "Tenant suspended")) : false)}>
                <TextArea id="t-reason-s" label="Reason (audit log)" value={reason} onChange={setReason} />
              </ConfirmDialog>
            ) : (
              <ConfirmDialog trigger={<Button size="sm" disabled={!online || pending}>Restore</Button>} title={`Restore ${t.name}?`} description="Everything works again at once." confirmLabel="Restore" onConfirm={async () => (reason.trim() ? !!(await status("restore", "Tenant restored")) : false)}>
                <TextArea id="t-reason-r" label="Reason (audit log)" value={reason} onChange={setReason} />
              </ConfirmDialog>
            )}
            {t.status === "grace" || t.status === "past_due" ? (
              <ConfirmDialog trigger={<Button variant="outline" size="sm" disabled={!online || pending}>Extend grace period</Button>} title="Extend the grace period?" description="The tenant keeps every feature for longer." confirmLabel="Extend" onConfirm={async () => (reason.trim() ? !!(await status("extend_grace", "Grace period extended")) : false)}>
                <div className="space-y-3">
                  <SelectInput id="t-days" label="Extend by" value={days} onChange={setDays} options={["3", "7", "14", "30"].map((d) => ({ value: d, label: `${d} days` }))} />
                  <TextArea id="t-reason-g" label="Reason (audit log)" value={reason} onChange={setReason} />
                </div>
              </ConfirmDialog>
            ) : null}
          </div>
        </SectionCard>
        <SectionCard title="Entitlement overrides" action={<Button size="sm" variant="outline" disabled={!online} onClick={() => setAdding(true)}>Add override</Button>}>
          {t.overrides.length ? (
            <ul className="divide-y">
              {t.overrides.map((o) => (
                <li key={o.feature} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    <span className="font-medium">{o.label}</span> {o.enabled ? "added" : "removed"}
                    <span className="block text-[13px] text-muted-foreground">
                      {o.reason}
                      {o.expiresAt ? <> · until <DateText value={o.expiresAt} format="dateLong" timeZone={UTC} /></> : ""}
                    </span>
                  </span>
                  <Button size="sm" variant="ghost" disabled={!online || pending} onClick={() => run(() => platformAction("setEntitlementOverride", t.id, o.feature, null), "Override removed")}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">The plan’s features apply as they are.</p>
          )}
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {t.features.filter((f) => f.effective).map((f) => (
              <li key={f.key}>
                <Badge variant={f.inPlan ? "secondary" : "outline"}>{f.label}</Badge>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Recent invoices">
          {t.invoices.length ? (
            <ul className="divide-y text-sm">
              {t.invoices.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                  <span>{i.number} · <DateText value={i.issuedOn} format="dateLong" timeZone={UTC} /></span>
                  <span className="flex items-center gap-2"><MoneyText value={i.amount} /><StatusBadge status={invStatus[i.status].s} label={invStatus[i.status].l} size="sm" /></span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No invoices.</p>
          )}
        </SectionCard>
        <SectionCard title="Support tickets">
          {t.tickets.length ? (
            <ul className="divide-y text-sm">
              {t.tickets.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2 py-2">
                  <Link className="hover:underline" href={`/platform/support?ticket=${k.id}`}>{k.subject}</Link>
                  <StatusBadge status={ticketStatus[k.status].s} label={ticketStatus[k.status].l} size="sm" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No tickets.</p>
          )}
        </SectionCard>
      </div>
      <SectionCard title="History">
        {t.history.length ? (
          <ul className="space-y-2 text-sm">
            {t.history.map((h) => (
              <li key={h.id}>
                <span className="font-medium">{h.action}</span> · {h.actor} · <DateText value={h.at} format="relative" timeZone={UTC} />
                {h.reason ? <span className="block text-muted-foreground">{h.reason}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No platform changes yet.</p>
        )}
      </SectionCard>

      <ResponsiveDialog
        open={adding}
        onOpenChange={(o) => !pending && setAdding(o)}
        title="Add entitlement override"
        description="Turns a feature on or off for this tenant regardless of plan. Logged."
        footer={
          <>
            <Button variant="outline" onClick={() => setAdding(false)} disabled={pending}>Cancel</Button>
            <Button
              disabled={pending || !online || !ov.feature || !ov.reason.trim()}
              onClick={async () => {
                if (!ov.feature) return;
                if (await run(() => platformAction("setEntitlementOverride", t.id, ov.feature as FeatureKey, { enabled: ov.enabled, reason: ov.reason.trim(), expiresOn: ov.expiresOn || undefined }), "Override saved")) setAdding(false);
              }}
            >
              Save override
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <SelectInput id="ov-f" label="Feature" value={ov.feature} onChange={(v) => setOv({ ...ov, feature: v as FeatureKey })} options={(Object.keys(featureLabels) as FeatureKey[]).map((k) => ({ value: k, label: featureLabels[k] }))} />
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="ov-on">Turn the feature on (off removes it)</Label>
            <Switch id="ov-on" checked={ov.enabled} onCheckedChange={(v) => setOv({ ...ov, enabled: v })} />
          </div>
          <DateInput id="ov-exp" label="Ends (optional)" value={ov.expiresOn} onChange={(v) => setOv({ ...ov, expiresOn: v })} />
          <TextArea id="ov-reason" label="Reason" value={ov.reason} onChange={(v) => setOv({ ...ov, reason: v })} />
        </div>
      </ResponsiveDialog>
    </div>
  );
}

// ---------------------------------------------------------------- PLT-04

export function PlansView({ plans }: { plans: PlatformPlan[] }) {
  const cols: DataColumn<PlatformPlan>[] = [
    { id: "plan", header: "Plan", cell: (p) => <span className="font-medium">{planLabel[p.key]}</span> },
    { id: "monthly", header: "Monthly", align: "end", cell: (p) => <MoneyText value={p.monthly} /> },
    { id: "annual", header: "Annual", align: "end", cell: (p) => <MoneyText value={p.annual} /> },
    { id: "tenants", header: "Tenants", align: "end", cell: (p) => <span className="tabular">{p.tenants}</span> },
    { id: "limits", header: "Limits", hideOnMobile: true, cell: (p) => `${p.residentsLimit ? `${p.residentsLimit} residents` : "Unlimited residents"} · ${p.storageGb} GB` },
    { id: "features", header: "Features", hideOnMobile: true, cell: (p) => p.features.length },
  ];
  return (
    <div className="space-y-4">
      <DataTable caption="Plans" columns={cols} rows={plans} getRowId={(p) => p.key} mobileRow={(p) => <div><p className="font-medium">{planLabel[p.key]}</p><p className="text-[13px] text-muted-foreground"><MoneyText value={p.monthly} /> a month · {p.tenants} tenants</p></div>} />
      <p className="text-[13px] text-muted-foreground">Prices and plan contents are read-only here until the client confirms how plan changes should roll out to existing tenants.</p>
    </div>
  );
}

// ---------------------------------------------------------------- PLT-05

export function InvoicesView({ data, query }: { data: Paged<PlatformInvoice>; query: { q?: string; status?: string } }) {
  const nav = useParamNav("/platform/invoices", query);
  const cols: DataColumn<PlatformInvoice>[] = [
    { id: "number", header: "Invoice", cell: (i) => <span className="font-medium">{i.number}</span> },
    { id: "tenant", header: "Tenant", cell: (i) => <Link className="hover:underline" href={`/platform/tenants/${i.tenantId}`}>{i.tenantName}</Link> },
    { id: "date", header: "Date", hideOnMobile: true, cell: (i) => <DateText value={i.issuedOn} format="dateLong" timeZone={UTC} /> },
    { id: "amount", header: "Amount", align: "end", cell: (i) => <MoneyText value={i.amount} /> },
    { id: "status", header: "Status", cell: (i) => <StatusBadge status={invStatus[i.status].s} label={invStatus[i.status].l} size="sm" /> },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <SearchBox label="Search invoice or tenant" value={query.q ?? ""} onSearch={(q) => nav({ q })} />
        <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any status" }, ...Object.entries(invStatus).map(([value, s]) => ({ value, label: s.l }))]} />
      </Toolbar>
      <DataTable
        caption="All invoices"
        columns={cols}
        rows={data.items}
        getRowId={(i) => i.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath="/platform/invoices"
        mobileRow={(i) => (
          <div className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-medium">{i.number}</span>
              <span className="block text-[13px] text-muted-foreground">{i.tenantName} · <MoneyText value={i.amount} /></span>
            </span>
            <StatusBadge status={invStatus[i.status].s} label={invStatus[i.status].l} size="sm" />
          </div>
        )}
        empty={<EmptyState icon={ReceiptIcon} title="No invoices match" description="Try another search or status." />}
      />
    </div>
  );
}

// ---------------------------------------------------------------- PLT-06

export function SupportView({ data, query, openId }: { data: Paged<SupportTicket>; query: { q?: string; status?: string }; openId?: string }) {
  const nav = useParamNav("/platform/support", query);
  const { run, pending, online } = useWrite();
  const [open, setOpen] = useState<SupportTicket | null>(data.items.find((t) => t.id === openId) ?? null);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const update = async (input: { status?: TicketStatus; assignToMe?: boolean; reply?: string; internal?: boolean }, success: string) => {
    if (!open) return;
    const t = await run(() => platformAction("updateSupportTicket", open.id, input), success);
    if (t) {
      setOpen(t);
      setReply("");
    }
  };
  const cols: DataColumn<SupportTicket>[] = [
    { id: "subject", header: "Ticket", cell: (t) => <span className="flex flex-col"><span className="font-medium">{t.subject}</span><span className="text-[13px] text-muted-foreground">{t.tenantName} · {t.requester}</span></span> },
    { id: "priority", header: "Priority", cell: (t) => <Badge variant={t.priority === "urgent" || t.priority === "high" ? "destructive" : "secondary"}>{priority[t.priority]}</Badge> },
    { id: "opened", header: "Opened", hideOnMobile: true, cell: (t) => <DateText value={t.openedAt} format="relative" timeZone={UTC} /> },
    { id: "assignee", header: "Assignee", hideOnMobile: true, cell: (t) => t.assignee ?? "—" },
    { id: "status", header: "Status", cell: (t) => <StatusBadge status={ticketStatus[t.status].s} label={ticketStatus[t.status].l} size="sm" /> },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <SearchBox label="Search tickets" value={query.q ?? ""} onSearch={(q) => nav({ q })} />
        <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any status" }, ...Object.entries(ticketStatus).map(([value, s]) => ({ value, label: s.l }))]} />
      </Toolbar>
      <DataTable
        caption="Support tickets"
        columns={cols}
        rows={data.items}
        getRowId={(t) => t.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath="/platform/support"
        onRowClick={setOpen}
        mobileRow={(t) => (
          <Button type="button" variant="ghost" className="h-auto justify-start whitespace-normal p-0 font-normal hover:bg-transparent w-full text-left" onClick={() => setOpen(t)}>
            <span className="block font-medium">{t.subject}</span>
            <span className="block text-[13px] text-muted-foreground">{t.tenantName} · {priority[t.priority]}</span>
            <StatusBadge status={ticketStatus[t.status].s} label={ticketStatus[t.status].l} size="sm" className="mt-1" />
          </Button>
        )}
        empty={<EmptyState icon={LifeBuoyIcon} title="No tickets match" description="Try another search or status." />}
      />
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>{open.subject}</SheetTitle>
                <SheetDescription>
                  <Link className="underline" href={`/platform/tenants/${open.tenantId}`}>{open.tenantName}</Link> · {open.requester} · {priority[open.priority]}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6">
                <ol className="space-y-3">
                  {open.messages.map((m, i) => (
                    <li key={i} className={`rounded-card border p-3 text-sm ${m.internal ? "border-dashed bg-muted" : "bg-card"}`}>
                      <p className="text-[13px] text-muted-foreground">
                        {m.by} · <DateText value={m.at} format="relative" timeZone={UTC} />
                        {m.internal ? " · Internal note" : ""}
                      </p>
                      <p className="mt-1 whitespace-pre-line">{m.body}</p>
                    </li>
                  ))}
                </ol>
                {open.status !== "resolved" ? (
                  <div className="space-y-3">
                    <TextArea id="tk-reply" label={internal ? "Internal note" : "Reply to the customer"} value={reply} onChange={setReply} rows={4} />
                    <div className="flex items-center gap-2">
                      <Switch id="tk-internal" checked={internal} onCheckedChange={setInternal} />
                      <Label htmlFor="tk-internal">Internal note (customer doesn’t see it)</Label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button disabled={!online || pending || !reply.trim()} onClick={() => update({ reply: reply.trim(), internal, status: internal ? undefined : "pending" }, internal ? "Note added" : "Reply sent")}>
                        {internal ? "Add note" : "Send reply"}
                      </Button>
                      {!open.assignee ? <Button variant="outline" disabled={!online || pending} onClick={() => update({ assignToMe: true }, "Assigned to you")}>Assign to me</Button> : null}
                      <Button variant="outline" disabled={!online || pending} onClick={() => update({ status: "resolved" }, "Ticket resolved")}>Resolve</Button>
                    </div>
                  </div>
                ) : (
                  <Button variant="outline" disabled={!online || pending} onClick={() => update({ status: "open" }, "Ticket reopened")}>Reopen</Button>
                )}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------- audit
