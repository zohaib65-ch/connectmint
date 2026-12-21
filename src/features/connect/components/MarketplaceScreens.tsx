"use client";

// Connect Marketplace (M4 Batch 5): one marketplace for CampConnect and HomeConnect, built on the Batch 4 directory
// card. Browse and filter, open a provider (profile, photos, reviews), send a request after a consent step that lists
// exactly what is shared, and follow it from quote to review. The same request screen serves the provider side in
// BusinessConnect: each side sees only what the request and its grant allow.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheckIcon, CalendarIcon, FlagIcon, ImageIcon, InboxIcon, LockIcon, MailIcon, PhoneIcon, SearchIcon, ShieldCheckIcon, StarIcon, StoreIcon } from "lucide-react";
import { TimeSelect } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DateInput, FilterSelect, SearchBox, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite, useParamNav } from "@/features/admin/components/kit";
import { DirectoryCard } from "@/features/businesses/components/DirectoryScreens";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { NEVER_SHARED, REQUEST_SCOPES } from "@/lib/api/domains/connect/rules";
import type { AssignOptions, ConnectSide, MarketplaceResults, Provider, ProviderDetail, RequestAction, RequestKind, RequestSummary, ServiceRequest } from "@/lib/api/domains/connect/types";
import { formatMoney } from "@/lib/format/money";
import { connectStepAction, createConnectRequestAction, reportProviderAction } from "../actions";
import { actionDanger, actionLabel, actionNeedsForm, kindLabel, providerKindLabel, requestBadge, scopeLabel } from "../labels";

/** Where the screens live for this side, and which kinds of request the viewer may send. */
export type ConnectCtx = { side: ConnectSide; base: string; kinds: RequestKind[]; today: string };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Stars({ value, count }: { value: number; count?: number }) {
  if (count === 0) return <span className="text-xs text-muted-foreground">No reviews yet</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm" aria-label={`${value} out of 5${count !== undefined ? `, ${count} reviews` : ""}`}>
      <StarIcon aria-hidden className="size-4 fill-primary text-primary" />
      <span className="font-medium">{value.toFixed(1)}</span>
      {count !== undefined ? <span className="text-muted-foreground">({count})</span> : null}
    </span>
  );
}

function ProviderBadges({ p }: { p: Provider }) {
  return (
    <>
      {p.verified ? (
        <Badge className="gap-1">
          <BadgeCheckIcon aria-hidden className="size-3.5" />
          Verified
        </Badge>
      ) : null}
      {p.categories.map((c) => (
        <Badge key={c} variant="outline">{c}</Badge>
      ))}
      {!p.onCollabMint ? <Badge variant="secondary">Contact only</Badge> : null}
    </>
  );
}

// ---- Browse ---------------------------------------------------------------------------------------------------------------

export function MarketplaceBrowse({ ctx, data, query }: { ctx: ConnectCtx; data: MarketplaceResults; query: { q?: string; category?: string; area?: string; verified?: string } }) {
  const nav = useParamNav(ctx.base, query);
  const filtered = Boolean(query.q || query.category || query.area || query.verified);
  return (
    <div className="space-y-6">
      <Toolbar>
        <SearchBox label="Search providers" value={query.q ?? ""} onSearch={(q) => nav({ q: q || undefined })} />
        <FilterSelect label="Category" value={query.category ?? "all"} onChange={(v) => nav({ category: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any category" }, ...data.categories.map((c) => ({ value: c, label: c }))]} />
        <FilterSelect label="Area" value={query.area ?? "all"} onChange={(v) => nav({ area: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any area" }, ...data.areas.map((a) => ({ value: a, label: a }))]} />
        <FilterSelect label="Verification" value={query.verified ? "1" : "all"} onChange={(v) => nav({ verified: v === "1" ? "1" : undefined })} options={[{ value: "all", label: "Any provider" }, { value: "1", label: "Verified only" }]} />
      </Toolbar>
      <p className="text-sm text-muted-foreground" role="status">
        {data.providers.length === data.total ? `${data.total} providers` : `${data.providers.length} of ${data.total} providers`}
      </p>
      {data.providers.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.providers.map((p) => (
            <DirectoryCard
              key={p.slug}
              listing={p}
              href={`${ctx.base}/providers/${p.slug}`}
              badges={<ProviderBadges p={p} />}
              footer={<Stars value={p.rating.average} count={p.rating.count} />}
            />
          ))}
        </ul>
      ) : filtered ? (
        <EmptyState icon={SearchIcon} title="No providers match" description="Try a different word, category or area." action={<ButtonLink href={ctx.base} variant="outline">Clear filters</ButtonLink>} />
      ) : (
        <EmptyState icon={StoreIcon} title="No providers yet" description="Approved providers appear here once businesses list their services for your community." />
      )}
    </div>
  );
}

// ---- Provider profile ---------------------------------------------------------------------------------------------------

export function ProviderView({ ctx, provider: p }: { ctx: ConnectCtx; provider: ProviderDetail }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <ProviderBadges p={p} />
          <Badge variant="secondary">{providerKindLabel[p.kind]}</Badge>
          <Stars value={p.rating.average} count={p.rating.count} />
        </div>
        <p className="text-lg">{p.summary}</p>
        {p.photos.length ? (
          <ul aria-label="Photos" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {p.photos.map((ph) => (
              <li key={ph} className="flex aspect-video flex-col items-center justify-center gap-2 rounded-card border bg-primary/5 p-3 text-center text-xs text-muted-foreground">
                <ImageIcon aria-hidden className="size-6 text-primary" />
                {ph}
              </li>
            ))}
          </ul>
        ) : null}
        <SectionCard title="Services">
          <ul className="flex flex-wrap gap-2">
            {p.services.map((s) => (
              <li key={s}>
                <Badge variant="secondary">{s}</Badge>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">Areas: {p.areas.join(", ")}</p>
        </SectionCard>
        <SectionCard title={`Reviews (${p.reviews.length})`}>
          {p.reviews.length ? (
            <ul className="space-y-4">
              {p.reviews.map((r) => (
                <li key={r.id} className="space-y-1 border-b pb-3 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars value={r.rating} />
                    <span className="text-sm font-medium">{r.author}</span>
                    <span className="text-xs text-muted-foreground">{fmtDate(r.at.slice(0, 10))}</span>
                  </div>
                  {r.text ? <p className="text-sm">{r.text}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No reviews yet. Reviews come from completed requests only.</p>
          )}
        </SectionCard>
      </div>
      <div className="space-y-6">
        <SectionCard title="Request a service">
          {p.canRequest.ok ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Send a request and {p.name} replies with a quote. You approve before anything is booked.</p>
              <RequestDialog ctx={ctx} provider={p} />
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{p.canRequest.reason}</p>
              <ul className="space-y-2 text-sm">
                {p.email ? (
                  <li className="flex items-center gap-2">
                    <MailIcon aria-hidden className="size-4 text-muted-foreground" />
                    <a href={`mailto:${p.email}`} className="text-primary underline-offset-4 hover:underline">{p.email}</a>
                  </li>
                ) : null}
                {p.phone ? (
                  <li className="flex items-center gap-2">
                    <PhoneIcon aria-hidden className="size-4 text-muted-foreground" />
                    <a href={`tel:${p.phone.replace(/\s/g, "")}`} className="text-primary underline-offset-4 hover:underline">{p.phone}</a>
                  </li>
                ) : null}
              </ul>
            </div>
          )}
        </SectionCard>
        {p.myRequests.length ? (
          <SectionCard title="Your requests">
            <ul className="space-y-2">
              {p.myRequests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`${ctx.base}/requests/${r.id}`} className="text-sm text-primary underline-offset-4 hover:underline">{r.number} · {r.title}</Link>
                  <StatusBadge status={requestBadge[r.status].status} label={requestBadge[r.status].label} size="sm" />
                </li>
              ))}
            </ul>
          </SectionCard>
        ) : null}
        <ReportDialog ctx={ctx} provider={p} />
      </div>
    </div>
  );
}

function ReportDialog({ ctx, provider: p }: { ctx: ConnectCtx; provider: ProviderDetail }) {
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (p.reported) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><FlagIcon aria-hidden className="size-4" />You reported this listing. A moderator will look at it.</p>;
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} className="min-h-11">
        <FlagIcon aria-hidden />
        Report this listing
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Report this listing"
        description="Moderators for your community see the reason. The provider doesn't see who reported it."
        footer={
          <SubmitButton pending={pending} onClick={() => run(() => reportProviderAction({ side: ctx.side, slug: p.slug, reason }), { success: "Listing reported", onDone: () => setOpen(false) })}>
            Send report
          </SubmitButton>
        }
      >
        <TextArea id="rp-reason" label="What's wrong?" value={reason} onChange={setReason} error={errors.reason} maxLength={300} />
      </ResponsiveDialog>
    </>
  );
}

// ---- New request with consent -----------------------------------------------------------------------------------------

function RequestDialog({ ctx, provider: p }: { ctx: ConnectCtx; provider: ProviderDetail }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"details" | "consent">("details");
  const [key] = useState(newKey);
  const [f, setF] = useState({
    kind: ctx.kinds[0]!,
    title: "",
    category: p.categories[0] ?? "",
    details: "",
    scope: "",
    preferredDate: ctx.today,
    recurring: "none",
    address: "",
    eventTitle: "",
    eventBudget: "",
    consent: false,
  });
  const suite = ctx.side.suite === "homeconnect" ? "homeconnect" : "campconnect";
  const scopes = REQUEST_SCOPES[f.kind];
  const submit = () =>
    run(
      () =>
        createConnectRequestAction({
          side: ctx.side,
          key,
          providerSlug: p.slug,
          kind: f.kind,
          title: f.title,
          category: f.category,
          details: f.details,
          scope: f.scope.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
          preferredDate: f.preferredDate,
          recurring: f.kind === "household" && f.recurring !== "none" ? f.recurring : null,
          address: f.kind === "household" ? f.address : undefined,
          event: f.kind === "event_vendor" ? { title: f.eventTitle, date: f.preferredDate, budgetMinor: Math.round(Number(f.eventBudget || 0) * 100) } : undefined,
          consent: f.consent,
        }),
      {
        success: "Request sent",
        onDone: (r) => {
          setOpen(false);
          router.push(`${ctx.base}/requests/${r.id}`);
        },
        onProblem: (pr) => {
          if (pr.status === 422 && pr.errors?.some((e) => e.field !== "consent")) setStep("details");
        },
      },
    );
  return (
    <>
      <Button onClick={() => { setStep("details"); setOpen(true); }} className="min-h-11 w-full">
        Request a quote
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={step === "details" ? `Request from ${p.name}` : "Check what you're sharing"}
        description={step === "details" ? "Describe what you need. Next you'll see exactly what is shared." : `Only this goes to ${p.name}, and only for this request. You can revoke it any time from Integrations.`}
        footer={
          step === "details" ? (
            <Button onClick={() => setStep("consent")} className="min-h-11">Next: what&rsquo;s shared</Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setStep("details")} className="min-h-11">Back</Button>
              <SubmitButton pending={pending} disabledReason={f.consent ? undefined : "Tick the box to confirm."} onClick={submit}>
                Send request
              </SubmitButton>
            </div>
          )
        }
      >
        {step === "details" ? (
          <div className="space-y-4">
            {ctx.kinds.length > 1 ? (
              <SelectInput id="rq-kind" label="Request for" value={f.kind} onChange={(v) => setF({ ...f, kind: v as RequestKind })} options={ctx.kinds.map((k) => ({ value: k, label: k === "event_vendor" ? "A committee event (vendor)" : "Myself (resident)" }))} />
            ) : null}
            <TextInput id="rq-title" label="Title" value={f.title} onChange={(title) => setF({ ...f, title })} error={errors.title} maxLength={100} />
            {p.categories.length > 1 ? <SelectInput id="rq-cat" label="Category" value={f.category} onChange={(category) => setF({ ...f, category })} options={p.categories.map((c) => ({ value: c, label: c }))} /> : null}
            <TextArea id="rq-details" label="What do you need?" value={f.details} onChange={(details) => setF({ ...f, details })} error={errors.details} maxLength={1000} />
            <TextArea id="rq-scope" label="Agreed scope" description="One item per line or separated by commas. The provider sees only this scope." value={f.scope} onChange={(scope) => setF({ ...f, scope })} error={errors.scope} rows={2} />
            <DateInput id="rq-date" label={f.kind === "event_vendor" ? "Event date" : "Preferred date"} value={f.preferredDate} onChange={(preferredDate) => setF({ ...f, preferredDate })} error={errors.preferredDate} />
            {f.kind === "household" ? (
              <>
                <TextInput id="rq-address" label="Service address" value={f.address} onChange={(address) => setF({ ...f, address })} error={errors.address} maxLength={200} />
                <SelectInput id="rq-rec" label="How often" value={f.recurring} onChange={(recurring) => setF({ ...f, recurring })} options={[{ value: "none", label: "Once" }, { value: "weekly", label: "Weekly contract" }, { value: "fortnightly", label: "Every two weeks" }, { value: "monthly", label: "Monthly" }]} />
              </>
            ) : null}
            {f.kind === "event_vendor" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput id="rq-ev" label="Event" value={f.eventTitle} onChange={(eventTitle) => setF({ ...f, eventTitle })} error={errors.event} maxLength={100} />
                <TextInput id="rq-budget" label="Event budget" type="number" value={f.eventBudget} onChange={(eventBudget) => setF({ ...f, eventBudget })} />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheckIcon aria-hidden className="size-4 text-primary" />Shared with {p.name}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {scopes.map((s) => (
                  <li key={s}>{scopeLabel[s]}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold"><LockIcon aria-hidden className="size-4 text-muted-foreground" />Never shared</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {NEVER_SHARED[suite].map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="flex items-start gap-2">
              <Checkbox id="rq-consent" checked={f.consent} onCheckedChange={(c) => setF({ ...f, consent: c === true })} aria-invalid={Boolean(errors.consent)} />
              <Label htmlFor="rq-consent" className="leading-snug">I agree to share this with {p.name} for this request.</Label>
            </div>
            {errors.consent ? <p className="text-sm text-destructive" role="alert">{errors.consent}</p> : null}
          </div>
        )}
      </ResponsiveDialog>
    </>
  );
}

// ---- Request list -------------------------------------------------------------------------------------------------------

export function RequestsTable({ ctx, items, provider, filter }: { ctx: ConnectCtx; items: RequestSummary[]; provider: boolean; filter: string }) {
  const nav = useParamNav(ctx.base, { tab: "requests", status: filter === "open" ? undefined : filter });
  const href = (r: RequestSummary) => `${ctx.base}/requests/${r.id}`;
  const columns: DataColumn<RequestSummary>[] = [
    { id: "number", header: "Request", cell: (r) => <Link href={href(r)} className="font-medium text-primary underline-offset-4 hover:underline">{r.number}</Link>, sortable: true, sortValue: (r) => r.number },
    { id: "title", header: "What", cell: (r) => <span>{r.title}<span className="block text-xs text-muted-foreground">{kindLabel[r.kind]}</span></span> },
    { id: "who", header: provider ? "From" : "Provider", cell: (r) => (provider ? <span>{r.requester.name}<span className="block text-xs text-muted-foreground">{r.requester.tenant}</span></span> : r.provider.name), hideOnMobile: true },
    { id: "date", header: "Date", cell: (r) => fmtDate(r.preferredDate), sortable: true, sortValue: (r) => r.preferredDate, hideOnMobile: true },
    { id: "amount", header: "Amount", cell: (r) => (r.amount ? formatMoney(r.amount) : "—"), align: "end", hideOnMobile: true },
    { id: "status", header: "Status", cell: (r) => (r.exchangeStopped ? <StatusBadge status="revoked" label="Exchange stopped" size="sm" /> : <StatusBadge status={requestBadge[r.status].status} label={requestBadge[r.status].label} size="sm" />) },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect
          label="Show"
          value={filter}
          onChange={(v) => nav({ status: v === "open" ? undefined : v })}
          options={[{ value: "open", label: "Open requests" }, { value: "all", label: "All requests" }, ...(["requested", "quoted", "booked", "in_progress", "invoiced", "paid"] as const).map((s) => ({ value: s, label: requestBadge[s].label }))]}
        />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={items}
        getRowId={(r) => r.id}
        sortMode="client"
        caption="Service requests"
        mobileRow={(r) => (
          <Link href={href(r)} className="flex flex-col gap-1">
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium text-primary">{r.number} · {r.title}</span>
              <StatusBadge status={r.exchangeStopped ? "revoked" : requestBadge[r.status].status} label={r.exchangeStopped ? "Exchange stopped" : requestBadge[r.status].label} size="sm" />
            </span>
            <span className="text-sm text-muted-foreground">{provider ? `${r.requester.name}, ${r.requester.tenant}` : r.provider.name} · {fmtDate(r.preferredDate)}{r.amount ? ` · ${formatMoney(r.amount)}` : ""}</span>
          </Link>
        )}
        empty={<EmptyState icon={InboxIcon} title={filter === "open" ? "No open requests" : "No requests"} description={provider ? "Requests from camps and households appear here once they choose you in the marketplace." : "Find a provider in the marketplace and request a quote."} />}
      />
    </div>
  );
}

// ---- Request detail ------------------------------------------------------------------------------------------------------

export function RequestDetail({ ctx, request: r, assign }: { ctx: ConnectCtx; request: ServiceRequest; assign: AssignOptions | null }) {
  const provider = r.role === "provider";
  const stopped = r.exchangeStopped;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={requestBadge[r.status].status} label={requestBadge[r.status].label} />
        <Badge variant="outline">{kindLabel[r.kind]}</Badge>
        {r.recurring ? <Badge variant="secondary">Recurring: {r.recurring}</Badge> : null}
        <span className="text-sm text-muted-foreground">{provider ? `From ${r.requester.name}, ${r.requester.tenant}` : `With ${r.provider.name}`}</span>
      </div>
      {stopped ? (
        <Alert>
          <LockIcon aria-hidden />
          <AlertTitle>Future exchange has stopped</AlertTitle>
          <AlertDescription>The integration grant for this request {r.grant?.status === "expired" ? "expired" : "was revoked"}. Nothing new is shared either way; the history below stays visible.</AlertDescription>
        </Alert>
      ) : null}
      <StepBar ctx={ctx} r={r} assign={assign} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <SectionCard title="Request">
            <p className="text-sm whitespace-pre-line">{r.details}</p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Preferred date</dt><dd>{fmtDate(r.preferredDate, "long")}</dd></div>
              <div><dt className="text-muted-foreground">Category</dt><dd>{r.category}</dd></div>
              {r.address ? <div><dt className="text-muted-foreground">Service address</dt><dd>{r.address}</dd></div> : provider && r.kind === "household" ? <div><dt className="text-muted-foreground">Service address</dt><dd className="text-muted-foreground">Not shared{stopped ? " (grant ended)" : ""}</dd></div> : null}
            </dl>
            <h3 className="mt-4 text-sm font-semibold">Agreed scope</h3>
            <ul className="mt-1 flex flex-wrap gap-1">
              {r.scope.map((s) => (
                <li key={s}><Badge variant="secondary">{s}</Badge></li>
              ))}
            </ul>
          </SectionCard>
          {r.booking ? (
            <SectionCard title="Schedule">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">{r.recurring ? "Next visits" : "Date"}</dt><dd>{r.booking.visits.map((d) => fmtDate(d)).join(", ")}</dd></div>
                <div><dt className="text-muted-foreground">Time</dt><dd>{r.booking.start}–{r.booking.end}</dd></div>
                <div><dt className="text-muted-foreground">{provider ? "Assigned staff" : "Who's coming"}</dt><dd>{r.booking.staff.length ? r.booking.staff.join(", ") : "Not assigned yet"}</dd></div>
                {provider && r.booking.resources.length ? <div><dt className="text-muted-foreground">Resources</dt><dd>{r.booking.resources.join(", ")}</dd></div> : null}
              </dl>
            </SectionCard>
          ) : null}
          <SectionCard title="Updates">
            {r.updates.length ? (
              <ol className="space-y-3">
                {[...r.updates].reverse().map((u) => (
                  <li key={u.id} className="rounded-control border p-3">
                    <p className="text-sm">{u.text}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {u.by} · {when(u.at)}
                      {provider && !u.shared ? <Badge variant="outline">Internal note</Badge> : null}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">{provider ? "No updates yet. Shared updates go to the customer; internal notes stay with your team." : "No updates yet. The provider's updates show here."}</p>
            )}
          </SectionCard>
          <SectionCard title="History">
            <ol className="space-y-3 border-l pl-4">
              {r.history.map((h, i) => (
                <li key={i} className="relative text-sm">
                  <span aria-hidden className="absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full bg-primary" />
                  <span className="font-medium">{h.action}</span>
                  <span className="block text-xs text-muted-foreground">{h.actor} · {when(h.at)}</span>
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>
        <div className="space-y-6">
          {r.event ? (
            <SectionCard title="Event budget">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-2"><dt>{r.event.title}</dt><dd>{fmtDate(r.event.date)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Budget</dt><dd>{formatMoney(r.event.budget)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Committed</dt><dd>{formatMoney(r.event.committed)}</dd></div>
                {r.approvalLimit ? <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Your approval limit</dt><dd>{formatMoney(r.approvalLimit)}</dd></div> : null}
              </dl>
              {r.event.closed ? <p className="mt-3"><StatusBadge status="closed" label="Budget closed" size="sm" /></p> : null}
            </SectionCard>
          ) : null}
          <SectionCard title="Quote">
            {r.quote ? (
              <div className="space-y-1 text-sm">
                <p className="font-heading text-2xl font-semibold">{formatMoney(r.quote.amount)}</p>
                {r.quote.note ? <p>{r.quote.note}</p> : null}
                <p className="text-muted-foreground">Valid until {fmtDate(r.quote.validUntil)}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{provider ? "Send a quote to move this request forward." : "Waiting for the provider's quote."}</p>
            )}
          </SectionCard>
          {r.invoice ? (
            <SectionCard title="Invoice">
              <div className="space-y-1 text-sm">
                <p className="flex items-center justify-between gap-2"><span className="font-medium">{r.invoice.number}</span><StatusBadge status={r.invoice.status} size="sm" /></p>
                <p className="font-heading text-xl font-semibold">{formatMoney(r.invoice.amount)}</p>
                <p className="text-muted-foreground">Issued {fmtDate(r.invoice.issuedOn)}{r.invoice.paidOn ? ` · paid ${fmtDate(r.invoice.paidOn)} (${r.invoice.method})` : ""}</p>
              </div>
            </SectionCard>
          ) : null}
          {r.review ? (
            <SectionCard title="Review">
              <Stars value={r.review.rating} />
              {r.review.text ? <p className="mt-2 text-sm">{r.review.text}</p> : null}
              <p className="mt-1 text-xs text-muted-foreground">{r.review.author}</p>
            </SectionCard>
          ) : null}
          <SectionCard title="Shared under the grant">
            {r.grant ? (
              <div className="space-y-2 text-sm">
                <StatusBadge status={r.grant.status === "active" ? "active" : r.grant.status} size="sm" />
                <ul className="list-disc space-y-1 pl-5">
                  {r.grant.scopes.map((s) => (
                    <li key={s}>{scopeLabel[s]}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No grant.</p>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

function TimeField({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <TimeSelect id={id} value={value} onChange={onChange} invalid={Boolean(error)} />
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
    </div>
  );
}

/** The next steps for this side (data-driven); blocked steps show why. */
function StepBar({ ctx, r, assign }: { ctx: ConnectCtx; r: ServiceRequest; assign: AssignOptions | null }) {
  const [open, setOpen] = useState<RequestAction | null>(null);
  if (!r.next.length)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarIcon aria-hidden className="size-4" />
        {r.status === "paid" || r.status === "declined" || r.status === "cancelled" ? "Nothing more to do on this request." : r.role === "provider" ? "Waiting for the customer." : "Waiting for the provider."}
      </p>
    );
  return (
    <div className="space-y-2 rounded-card border bg-card p-4">
      <div className="flex flex-wrap gap-2">
        {r.next.map((n) => (
          <Button key={n.action} variant={actionDanger.includes(n.action) ? "outline" : n === r.next.find((x) => !x.blockedBy && !actionDanger.includes(x.action)) ? "default" : "secondary"} disabled={Boolean(n.blockedBy)} onClick={() => setOpen(n.action)} className="min-h-11">
            {actionLabel[n.action]}
          </Button>
        ))}
      </div>
      {r.next.filter((n) => n.blockedBy).map((n) => (
        <p key={n.action} className="text-sm text-muted-foreground">
          <span className="font-medium">{actionLabel[n.action]}:</span> {n.blockedBy}
        </p>
      ))}
      {open ? <StepDialog ctx={ctx} r={r} action={open} assign={assign} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function StepDialog({ ctx, r, action, assign, onClose }: { ctx: ConnectCtx; r: ServiceRequest; action: RequestAction; assign: AssignOptions | null; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({
    amount: r.quote ? String(r.quote.amount.amountMinor / 100) : r.invoice ? String(r.invoice.amount.amountMinor / 100) : "",
    note: r.quote?.note ?? "",
    validDays: "14",
    date: r.booking?.date ?? (r.preferredDate < ctx.today ? ctx.today : r.preferredDate),
    start: r.booking?.start ?? "09:00",
    end: r.booking?.end ?? "12:00",
    staffIds: [] as string[],
    resourceIds: [] as string[],
    text: "",
    shared: true,
    rating: "5",
    method: "Bank transfer",
  });
  const form = actionNeedsForm.includes(action);
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const submit = () =>
    run(
      () =>
        connectStepAction({
          side: ctx.side,
          requestId: r.id,
          action,
          version: r.version,
          key,
          ...(action === "submit_quote" ? { amountMinor: Math.round(Number(f.amount || 0) * 100), note: f.note, validDays: Number(f.validDays) } : {}),
          ...(action === "send_invoice" ? { amountMinor: Math.round(Number(f.amount || 0) * 100) } : {}),
          ...(action === "assign" ? { date: f.date, start: f.start, end: f.end, staffIds: f.staffIds, resourceIds: f.resourceIds } : {}),
          ...(action === "post_update" ? { text: f.text, shared: f.shared } : {}),
          ...(action === "review" ? { rating: Number(f.rating), text: f.text } : {}),
          ...(action === "record_payment" ? { method: f.method } : {}),
        }),
      { success: `${actionLabel[action]}: done`, onDone: onClose },
    );
  const confirmText: Partial<Record<RequestAction, string>> = {
    approve_quote: r.quote ? `Approve ${formatMoney(r.quote.amount)} from ${r.provider.name}?${r.approvalLimit ? ` This is within your delegated limit of ${formatMoney(r.approvalLimit)}, so no Camp Admin step is needed.` : ""}` : "",
    decline_quote: "Decline this quote? The request closes.",
    decline: "Decline this request? The customer is told and the request closes.",
    cancel: "Cancel this request? The provider is told.",
    start: "Mark the work as started? The customer sees it.",
    complete: "Mark the work complete? The customer is asked to verify it.",
    verify: "Confirm the work was completed as agreed? The provider can then invoice.",
    close_budget: r.event ? `Close the ${r.event.title} budget? No more spending can be added to it.` : "",
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={actionLabel[action]}
      description={form ? undefined : confirmText[action]}
      footer={
        <SubmitButton pending={pending} onClick={submit} variant={actionDanger.includes(action) ? "destructive" : "default"}>
          {actionLabel[action]}
        </SubmitButton>
      }
    >
      {action === "submit_quote" ? (
        <div className="space-y-4">
          <TextInput id="st-amount" label={`Amount (${r.quote?.amount.currency ?? "AED"})`} type="number" value={f.amount} onChange={(amount) => setF({ ...f, amount })} error={errors.amount} />
          <TextArea id="st-note" label="What's included" value={f.note} onChange={(note) => setF({ ...f, note })} maxLength={500} />
          <TextInput id="st-valid" label="Valid for (days)" type="number" value={f.validDays} onChange={(validDays) => setF({ ...f, validDays })} error={errors.validDays} />
        </div>
      ) : null}
      {action === "send_invoice" ? <TextInput id="st-inv" label="Invoice amount" type="number" value={f.amount} onChange={(amount) => setF({ ...f, amount })} error={errors.amount} description="Defaults to the approved quote." /> : null}
      {action === "assign" && assign ? (
        <div className="space-y-4">
          <DateInput id="st-date" label="Date" value={f.date} onChange={(date) => setF({ ...f, date })} error={errors.date} />
          <div className="grid grid-cols-2 gap-4">
            <TimeField id="st-start" label="Start" value={f.start} onChange={(start) => setF({ ...f, start })} />
            <TimeField id="st-end" label="End" value={f.end} onChange={(end) => setF({ ...f, end })} error={errors.end} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Staff</legend>
            {assign.staff.map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                <Checkbox id={`st-s-${s.id}`} checked={f.staffIds.includes(s.id)} onCheckedChange={() => setF({ ...f, staffIds: toggle(f.staffIds, s.id) })} />
                <Label htmlFor={`st-s-${s.id}`}>{s.name} <span className="text-muted-foreground">· {s.title}</span></Label>
              </div>
            ))}
            {errors.staffIds ? <p className="text-sm text-destructive" role="alert">{errors.staffIds}</p> : null}
          </fieldset>
          {assign.resources.length ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Vehicles and equipment</legend>
              {assign.resources.map((s) => (
                <div key={s.id} className="flex items-center gap-2">
                  <Checkbox id={`st-r-${s.id}`} checked={f.resourceIds.includes(s.id)} onCheckedChange={() => setF({ ...f, resourceIds: toggle(f.resourceIds, s.id) })} />
                  <Label htmlFor={`st-r-${s.id}`}>{s.name}</Label>
                </div>
              ))}
            </fieldset>
          ) : null}
          <p className="text-sm text-muted-foreground">The customer sees first names only, never equipment or vehicles.</p>
        </div>
      ) : null}
      {action === "post_update" ? (
        <div className="space-y-4">
          <TextArea id="st-text" label="Update" value={f.text} onChange={(text) => setF({ ...f, text })} error={errors.text} maxLength={500} />
          {r.role === "provider" ? (
            <div className="flex items-center gap-2">
              <Switch id="st-shared" checked={f.shared} onCheckedChange={(shared) => setF({ ...f, shared })} />
              <Label htmlFor="st-shared">Share with the customer (off: internal note)</Label>
            </div>
          ) : null}
        </div>
      ) : null}
      {action === "review" ? (
        <div className="space-y-4">
          <SelectInput id="st-rating" label="Rating" value={f.rating} onChange={(rating) => setF({ ...f, rating })} options={["5", "4", "3", "2", "1"].map((x) => ({ value: x, label: `${x} star${x === "1" ? "" : "s"}` }))} error={errors.rating} />
          <TextArea id="st-rtext" label="Your review (optional)" value={f.text} onChange={(text) => setF({ ...f, text })} maxLength={500} description="Shown on the provider's profile with your first name and initial." />
        </div>
      ) : null}
      {action === "record_payment" ? (
        <SelectInput id="st-method" label="Paid by" value={f.method} onChange={(method) => setF({ ...f, method })} options={["Bank transfer", "Card", "Cash", "Committee account"].map((x) => ({ value: x, label: x }))} />
      ) : null}
    </ResponsiveDialog>
  );
}
