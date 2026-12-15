"use client";

// M3 Batch 4 staff marketplace and hiring (staff.manage, full HomeConnect). Staff Directory: filter, view, contact;
// listings come from authorized providers only. A hiring record (private to this household) follows Search → View
// profile → Contact request → Candidate consent → Interview → Reference/Qualification checks → Offer → Household
// assignment; each step has its own state and history, and each move is a person's explicit action. The worker's
// public listing is always shown apart from this household's hiring and verification.

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BadgeCheckIcon, BriefcaseIcon, CalendarClockIcon, CheckIcon, LockIcon, MessageSquarePlusIcon, SearchIcon, ShieldCheckIcon, StickyNoteIcon, UserCheckIcon, UserPlusIcon, XIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TimeSelect } from "@/components/forms/fields-advanced";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { DateInput, FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { employmentTypeLabel, fmtDate, fmtMoney, jobRoleLabel } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import type { EmploymentType, JobRole } from "@/lib/api/domains/home-connect/types";
import type { Application, ApplicationSummary, Directory, HiringCheck, WorkerListing } from "@/lib/api/domains/staff-hiring/types";
import {
  addHiringNoteAction,
  assignCandidateAction,
  closeApplicationAction,
  recordCheckAction,
  recordConsentAction,
  recordInterviewAction,
  recordOfferAnswerAction,
  requestContactAction,
  scheduleInterviewAction,
  sendOfferAction,
} from "../actions";
import { applicationBadge, availabilityLabel, checkBadge, closeReasonLabel, HIRING_STEPS, hiringStageLabel, interviewModeLabel, NO_AI_HIRING, providerKindLabel, toMinor } from "../labels";

type Ctx = { householdId: string; base: string; currency: string; today: string };

/** SectionCard with a short explanation under its title. */
function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <SectionCard title={title}>
      {description ? <p className="mb-3 text-sm text-muted-foreground">{description}</p> : null}
      {children}
    </SectionCard>
  );
}

const ROLES: JobRole[] = ["housekeeper", "cook", "driver", "gardener", "nanny", "caregiver", "other"];
const AVAIL = Object.keys(availabilityLabel) as (keyof typeof availabilityLabel)[];

// ---- Directory ----------------------------------------------------------------------------------------------------

export function HiringDirectory({ ctx, data, filters }: { ctx: Ctx; data: Directory; filters: { q: string; role: string; availability: string; provider: string } }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const [q, setQ] = useState(filters.q);
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v && v !== "all") p.set(k, v);
    else p.delete(k);
    router.replace(`${path}${p.toString() ? `?${p}` : ""}`, { scroll: false });
  };
  const filtered = Boolean(filters.q || filters.role || filters.availability || filters.provider);
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing listings as they were when you last loaded them." /> : null}
      <Alert>
        <ShieldCheckIcon aria-hidden />
        <AlertTitle>Authorized providers only</AlertTitle>
        <AlertDescription>
          Every listing comes from an agency or independent worker verified by CollabMint. You see their public listing; your hiring notes and checks stay private to your household. {NO_AI_HIRING}
        </AlertDescription>
      </Alert>
      <Toolbar>
        <form
          role="search"
          noValidate
          className="flex w-full gap-2 sm:w-auto"
          onSubmit={(e) => {
            e.preventDefault();
            set("q", q.trim());
          }}
        >
          <Input aria-label="Search listings" placeholder="Name, skill or language" value={q} onChange={(e) => setQ(e.target.value)} className="min-h-11 sm:w-64" />
          <Button type="submit" variant="outline" className="min-h-11">
            <SearchIcon aria-hidden /> Search
          </Button>
        </form>
        <FilterSelect label="Role" value={filters.role || "all"} onChange={(v) => set("role", v)} options={[{ value: "all", label: "Every role" }, ...ROLES.map((r) => ({ value: r, label: jobRoleLabel[r] }))]} />
        <FilterSelect label="Availability" value={filters.availability || "all"} onChange={(v) => set("availability", v)} options={[{ value: "all", label: "Any availability" }, ...AVAIL.map((a) => ({ value: a, label: availabilityLabel[a] }))]} />
        <FilterSelect label="Provider" value={filters.provider || "all"} onChange={(v) => set("provider", v)} options={[{ value: "all", label: "Every provider" }, ...data.providers.map((p) => ({ value: p.id, label: p.name }))]} />
      </Toolbar>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {data.items.length} of {data.total} listings
      </p>
      {data.items.length === 0 ? (
        <EmptyState
          icon={SearchIcon}
          title={filtered ? "No listings match" : "No listings yet"}
          description={filtered ? "Try another role, availability or provider." : "Authorized providers haven’t listed anyone near you yet."}
          action={filtered ? <ButtonLink href={path} variant="outline">Clear filters</ButtonLink> : undefined}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((l) => (
            <li key={l.id}>
              <ListingCard ctx={ctx} l={l} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ListingCard({ ctx, l }: { ctx: Ctx; l: WorkerListing }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {l.name}
          {l.application ? <StatusBadge size="sm" status={l.application.status === "open" ? "in_progress" : applicationBadge[l.application.status].status} label={l.application.status === "open" ? hiringStageLabel[l.application.stage] : applicationBadge[l.application.status].label} /> : null}
        </CardTitle>
        <CardDescription>{l.headline}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {l.jobRoles.map((r) => (
            <Badge key={r} variant="secondary">
              {jobRoleLabel[r]}
            </Badge>
          ))}
          <Badge variant="outline">{availabilityLabel[l.availability]}</Badge>
        </div>
        <p className="text-muted-foreground">
          {l.city} · {l.yearsExperience} years · from {fmtMoney(l.rateFrom)} an hour
        </p>
        <p className="flex items-center gap-1.5 text-muted-foreground">
          <BadgeCheckIcon aria-hidden className="size-4 text-brand" />
          {l.provider.name}
        </p>
      </CardContent>
      <CardFooter>
        <ButtonLink href={`${ctx.base}/hiring/listings/${l.id}`} variant="outline" className="min-h-11 w-full">
          View profile
        </ButtonLink>
      </CardFooter>
    </Card>
  );
}

// ---- Public listing and contact request -------------------------------------------------------------------------

export function ListingProfile({ ctx, listing: l }: { ctx: Ctx; listing: WorkerListing }) {
  const online = useOnline();
  const [contacting, setContacting] = useState(false);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <Section title="Public listing" description="What every household sees. Contact details and references are shared only after the candidate agrees.">
        <div className="grid gap-4">
          <p className="max-w-prose">{l.about}</p>
          <MetaList
            items={[
              { label: "Roles", value: l.jobRoles.map((r) => jobRoleLabel[r]).join(", ") },
              { label: "Availability", value: availabilityLabel[l.availability] },
              { label: "Area", value: l.city },
              { label: "Experience", value: `${l.yearsExperience} years` },
              { label: "Languages", value: l.languages.join(", ") },
              { label: "Rate", value: `From ${fmtMoney(l.rateFrom)} an hour` },
              { label: "Skills", value: l.skills.join(", ") || "—" },
              { label: "Qualifications", value: l.qualifications.join(", ") || "None listed" },
              { label: "References", value: l.referenceCount ? `${l.referenceCount} available after consent` : "None listed" },
              { label: "Listed", value: fmtDate(l.listedOn, "long") },
            ]}
          />
          <Item variant="muted" size="sm">
            <ItemContent>
              <ItemTitle>
                <BadgeCheckIcon aria-hidden className="size-4 text-brand" />
                {l.provider.name}
              </ItemTitle>
              <ItemDescription>
                {providerKindLabel[l.provider.kind]} · {l.provider.city} · authorized since {fmtDate(l.provider.verifiedOn, "long")}
              </ItemDescription>
            </ItemContent>
          </Item>
        </div>
      </Section>
      <Section title="Your hiring" description="Private to your household. Other employers never see it, and you never see theirs.">
        {l.application && l.application.status === "open" ? (
          <div className="grid gap-3">
            <StatusBadge status="in_progress" label={hiringStageLabel[l.application.stage]} />
            <ButtonLink href={`${ctx.base}/hiring/applications/${l.application.id}`} className="min-h-11">
              Open hiring record
            </ButtonLink>
          </div>
        ) : (
          <div className="grid gap-3">
            {l.application ? <StatusBadge {...applicationBadge[l.application.status]} /> : null}
            <p className="text-sm text-muted-foreground">Send a contact request through {l.provider.name}. They ask {l.name.split(" ")[0]} whether to share their details with you.</p>
            <Button className="min-h-11" disabled={!online} onClick={() => setContacting(true)}>
              <MessageSquarePlusIcon aria-hidden /> Request contact
            </Button>
            {l.application ? (
              <Link href={`${ctx.base}/hiring/applications/${l.application.id}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                See the earlier hiring record
              </Link>
            ) : null}
          </div>
        )}
      </Section>
      {contacting ? <ContactDialog ctx={ctx} listing={l} onClose={() => setContacting(false)} /> : null}
    </div>
  );
}

function ContactDialog({ ctx, listing, onClose }: { ctx: Ctx; listing: WorkerListing; onClose: () => void }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [message, setMessage] = useState("");
  const submit = async () => {
    const r = await run(() => requestContactAction(ctx.householdId, listing.id, message, key), { success: "Contact request sent", refresh: false });
    if (r) router.push(`${ctx.base}/hiring/applications/${r.id}`);
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Contact ${listing.name}`}
      description={`Sent through ${listing.provider.name}. Nothing about your household is shared beyond this message until ${listing.name.split(" ")[0]} agrees.`}
      footer={
        <SubmitButton pending={pending} onClick={submit} disabled={message.trim().length < 10}>
          Send request
        </SubmitButton>
      }
    >
      <TextArea id="ct-msg" label="What’s the work?" value={message} onChange={setMessage} rows={4} maxLength={1000} error={errors.message} description="Days, hours and what you need help with. At least 10 characters." />
    </ResponsiveDialog>
  );
}

// ---- Applications -------------------------------------------------------------------------------------------------

export function ApplicationsTable({ ctx, rows }: { ctx: Ctx; rows: ApplicationSummary[] }) {
  return (
    <div className="grid gap-4">
      <p className="max-w-prose text-sm text-muted-foreground">{NO_AI_HIRING}</p>
      <DataTable
        rows={rows}
        getRowId={(a) => a.id}
        caption="Hiring records"
        empty={<EmptyState icon={BriefcaseIcon} title="You’re not hiring anyone yet" description="Find someone in the staff directory and send a contact request." action={<ButtonLink href={`${ctx.base}/hiring`}>Open the staff directory</ButtonLink>} className="border-0" />}
        columns={[
          {
            id: "name",
            header: "Candidate",
            cell: (a) => (
              <Link href={`${ctx.base}/hiring/applications/${a.id}`} className="grid font-medium text-brand underline-offset-4 hover:underline">
                {a.listing.name}
                <span className="text-xs font-normal text-muted-foreground">{a.listing.jobRoles.map((r) => jobRoleLabel[r]).join(", ")}</span>
              </Link>
            ),
          },
          { id: "step", header: "Step", cell: (a) => (a.status === "open" ? hiringStageLabel[a.stage] : a.closeReason ? closeReasonLabel[a.closeReason] : "—") },
          { id: "checks", header: "Checks", hideOnMobile: true, align: "end", cell: (a) => <span className="tabular">{a.checksTotal ? `${a.checksDone} of ${a.checksTotal}` : "—"}</span> },
          { id: "provider", header: "Provider", hideOnMobile: true, cell: (a) => a.listing.provider.name },
          { id: "since", header: "Started", hideOnMobile: true, cell: (a) => fmtDate(a.requestedOn) },
          { id: "status", header: "Status", cell: (a) => <StatusBadge size="sm" {...applicationBadge[a.status]} /> },
        ]}
      />
    </div>
  );
}

/** Index of the current step in HIRING_STEPS (Search and View profile are always done). */
function stepIndex(a: Application) {
  if (a.status === "hired") return HIRING_STEPS.length;
  return { consent: 3, interview: 4, checks: 5, offer: 6, assignment: 7 }[a.stage];
}

export function ApplicationDetail({ ctx, app: a, properties }: { ctx: Ctx; app: Application; properties: { id: string; name: string }[] }) {
  const online = useOnline();
  const write = useAdminWrite();
  const [dialog, setDialog] = useState<"interview" | "result" | "offer" | null>(null);
  const [check, setCheck] = useState<HiringCheck | null>(null);
  const [assignKey] = useState(newKey);
  const current = stepIndex(a);
  const open = a.status === "open";
  const act = (call: () => Promise<{ ok: boolean } & object>, success: string) => write.run(call as never, { success }).then((r) => r !== null);
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Each step needs a connection." /> : null}
      <Section title="Hiring steps">
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Hiring steps">
          {HIRING_STEPS.map((s, i) => {
            const done = i < current;
            const now = i === current && open;
            return (
              <li key={s.id} aria-current={now ? "step" : undefined} className={`flex items-center gap-2 rounded-lg border p-2 text-sm ${now ? "border-brand bg-brand/5 font-medium" : done ? "text-foreground" : "text-muted-foreground"}`}>
                <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs ${done ? "bg-brand text-brand-foreground" : now ? "border-2 border-brand" : "border"}`}>{done ? <CheckIcon aria-hidden className="size-3.5" /> : i + 1}</span>
                {s.label}
                <span className="sr-only">{done ? " (done)" : now ? " (current)" : ""}</span>
              </li>
            );
          })}
        </ol>
      </Section>

      {a.status !== "open" ? (
        <Alert>
          {a.status === "hired" ? <UserCheckIcon aria-hidden /> : <XIcon aria-hidden />}
          <AlertTitle>{a.status === "hired" ? `${a.listing.name} joined your household` : "This hiring record is closed"}</AlertTitle>
          <AlertDescription>
            {a.status === "hired" ? (
              <span>
                They’re now household staff with a login invitation. Set their pay in Payroll and their schedule on their profile.{" "}
                {a.assignedStaffId ? (
                  <Link href={`${ctx.base}/staff/${a.assignedStaffId}`} className="font-medium text-brand underline-offset-4 hover:underline">
                    Open their staff profile
                  </Link>
                ) : null}
              </span>
            ) : (
              (a.closeReason && closeReasonLabel[a.closeReason]) + "."
            )}
          </AlertDescription>
        </Alert>
      ) : (
        <Section title={`Next: ${HIRING_STEPS[current]?.label ?? ""}`} description={NO_AI_HIRING}>
          {a.stage === "consent" ? (
            <div className="grid gap-3">
              <p className="text-sm">
                Your request went to {a.listing.provider.name} on {fmtDate(a.requestedOn, "long")}. When they tell you {a.listing.name.split(" ")[0]}’s answer, record it here. Contact details and references appear only if they agree.
              </p>
              <div className="flex flex-wrap gap-2">
                <ConfirmDialog
                  trigger={<Button disabled={!online}><CheckIcon aria-hidden /> They agreed</Button>}
                  title="Record that they agreed?"
                  description={`${a.listing.provider.name} confirmed ${a.listing.name} agrees to share their contact details and references with your household.`}
                  confirmLabel="Record consent"
                  onConfirm={() => act(() => recordConsentAction(ctx.householdId, a.id, "granted", a.version), "Consent recorded")}
                />
                <ConfirmDialog
                  trigger={<Button variant="outline" disabled={!online}>They declined</Button>}
                  title="Record that they declined?"
                  description="The hiring record closes. Their listing stays in the directory."
                  confirmLabel="Record and close"
                  tone="destructive"
                  onConfirm={() => act(() => recordConsentAction(ctx.householdId, a.id, "declined", a.version), "Hiring record closed")}
                />
              </div>
            </div>
          ) : null}
          {a.stage === "interview" ? (
            <div className="grid gap-3">
              {a.interview ? (
                <p className="text-sm">
                  {interviewModeLabel[a.interview.mode]} on {fmtDate(a.interview.date, "long")} at {a.interview.time}
                  {a.interview.location ? `, ${a.interview.location}` : ""}.
                </p>
              ) : (
                <p className="text-sm">Agree a time with {a.listing.name.split(" ")[0]} and add it here.</p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant={a.interview ? "outline" : "default"} disabled={!online} onClick={() => setDialog("interview")}>
                  <CalendarClockIcon aria-hidden /> {a.interview ? "Move interview" : "Schedule interview"}
                </Button>
                {a.interview ? (
                  <Button disabled={!online || a.interview.date > ctx.today} onClick={() => setDialog("result")}>
                    Record result
                  </Button>
                ) : null}
              </div>
              {a.interview && a.interview.date > ctx.today ? <p className="text-xs text-muted-foreground">You can record the result after the interview.</p> : null}
            </div>
          ) : null}
          {a.stage === "checks" ? <p className="text-sm">Verify each reference and qualification below. You can make an offer once every check is verified.</p> : null}
          {a.stage === "offer" ? (
            a.offer?.status === "sent" ? (
              <div className="grid gap-3">
                <p className="text-sm">
                  Offer sent on {fmtDate(a.offer.sentOn, "long")}: {jobRoleLabel[a.offer.jobRole]}, {employmentTypeLabel[a.offer.employmentType].toLowerCase()}, {fmtMoney(a.offer.pay)} {a.offer.payPer === "hour" ? "an hour" : "a month"}, starting {fmtDate(a.offer.startDate, "long")}.
                </p>
                <div className="flex flex-wrap gap-2">
                  <ConfirmDialog
                    trigger={<Button disabled={!online}><CheckIcon aria-hidden /> They accepted</Button>}
                    title="Record that they accepted?"
                    description="Next you assign them to your household."
                    confirmLabel="Record acceptance"
                    onConfirm={() => act(() => recordOfferAnswerAction(ctx.householdId, a.id, "accepted", a.version), "Offer accepted")}
                  />
                  <ConfirmDialog
                    trigger={<Button variant="outline" disabled={!online}>They declined</Button>}
                    title="Record that they declined?"
                    description="The hiring record closes."
                    confirmLabel="Record and close"
                    tone="destructive"
                    onConfirm={() => act(() => recordOfferAnswerAction(ctx.householdId, a.id, "declined", a.version), "Hiring record closed")}
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-3">
                <p className="text-sm">Every check is done. Write the offer: role, start date, pay and where they’ll work.</p>
                <Button className="w-fit" disabled={!online} onClick={() => setDialog("offer")}>
                  Make an offer
                </Button>
              </div>
            )
          ) : null}
          {a.stage === "assignment" ? (
            <div className="grid gap-3">
              <p className="text-sm">
                {a.listing.name} accepted. Assigning adds them to your staff with the offer’s role and properties, and sends them a login invitation for the Staff workspace.
              </p>
              <ConfirmDialog
                trigger={<Button className="w-fit" disabled={!online}><UserPlusIcon aria-hidden /> Assign to household</Button>}
                title={`Add ${a.listing.name} to your staff?`}
                description="They become household staff today. Their pay is set in Payroll, from the offer you agreed."
                confirmLabel="Assign"
                onConfirm={() => act(() => assignCandidateAction(ctx.householdId, a.id, a.version, assignKey), "Added to your staff")}
              />
            </div>
          ) : null}
        </Section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Candidate" description="From their public listing, plus what they agreed to share.">
          <MetaList
            items={[
              { label: "Listing", value: <Link href={`${ctx.base}/hiring/listings/${a.listing.id}`} className="text-brand underline-offset-4 hover:underline">{a.listing.headline}</Link> },
              { label: "Provider", value: a.listing.provider.name },
              { label: "Consent", value: a.consent.status === "granted" ? `Agreed on ${fmtDate(a.consent.on!, "long")}` : a.consent.status === "declined" ? "Declined" : "Waiting" },
              { label: "Email", value: a.contact?.email ?? <span className="text-muted-foreground">Shared after consent</span> },
              { label: "Phone", value: a.contact?.phone ?? <span className="text-muted-foreground">Shared after consent</span> },
              ...(a.interview ? [{ label: "Interview", value: `${interviewModeLabel[a.interview.mode]}, ${fmtDate(a.interview.date)} ${a.interview.time}${a.interview.outcome ? ` · ${a.interview.outcome === "passed" ? "passed" : "not passed"}` : ""}` }] : []),
              ...(a.interview?.notes ? [{ label: "Interview notes", value: a.interview.notes }] : []),
            ]}
          />
        </Section>
        <Section title="Reference and qualification checks" description="Recorded by your household. Never shown on their listing or to other employers.">
          {a.checks.length ? (
            <ItemGroup className="gap-2">
              {a.checks.map((c) => (
                <Item key={c.id} variant="outline" size="sm" className="flex-wrap">
                  <ItemContent>
                    <ItemTitle>{c.label}</ItemTitle>
                    <ItemDescription>
                      {c.kind === "reference" ? "Reference" : "Qualification"}
                      {c.detail ? ` · ${c.detail}` : ""}
                      {c.checkedBy ? ` · ${c.checkedBy}, ${fmtDate(c.checkedOn!)}` : ""}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <StatusBadge size="sm" {...checkBadge[c.status]} />
                    {open && a.stage === "checks" && c.status === "pending" ? (
                      <Button size="sm" variant="outline" disabled={!online} onClick={() => setCheck(c)}>
                        Record
                      </Button>
                    ) : null}
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <p className="text-sm text-muted-foreground">Checks are added after a passed interview, from the references and qualifications they share.</p>
          )}
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <NotesCard ctx={ctx} a={a} />
        <Section title="History">
          <ol className="grid gap-3">
            {a.history.map((h) => (
              <li key={h.id} className="grid gap-0.5 text-sm">
                <span className="font-medium">{h.action}</span>
                <span className="text-muted-foreground">
                  {h.actor} · {fmtDate(h.at.slice(0, 10))}
                  {h.detail ? ` · ${h.detail}` : ""}
                </span>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      {open ? (
        <div className="flex justify-end">
          <ConfirmDialog
            trigger={<Button variant="ghost" disabled={!online}>Stop hiring</Button>}
            title={`Stop hiring ${a.listing.name}?`}
            description="The record closes and their provider is told. Your notes stay here, private to your household."
            confirmLabel="Stop hiring"
            tone="destructive"
            onConfirm={() => act(() => closeApplicationAction(ctx.householdId, a.id, a.version), "Hiring stopped")}
          />
        </div>
      ) : null}

      {dialog === "interview" ? <InterviewDialog ctx={ctx} a={a} onClose={() => setDialog(null)} /> : null}
      {dialog === "result" ? <ResultDialog ctx={ctx} a={a} onClose={() => setDialog(null)} /> : null}
      {dialog === "offer" ? <OfferDialog ctx={ctx} a={a} properties={properties} onClose={() => setDialog(null)} /> : null}
      {check ? <CheckDialog ctx={ctx} a={a} check={check} onClose={() => setCheck(null)} /> : null}
    </div>
  );
}

function NotesCard({ ctx, a }: { ctx: Ctx; a: Application }) {
  const online = useOnline();
  const { run, pending, errors } = useAdminWrite();
  const [body, setBody] = useState("");
  const [key, setKey] = useState(newKey);
  const add = async () => {
    const r = await run(() => addHiringNoteAction(ctx.householdId, a.id, body, key), { success: "Note added" });
    if (r) {
      setBody("");
      setKey(newKey());
    }
  };
  return (
    <Section title="Private notes" description="Only your household sees these.">
      <div className="grid gap-3">
        <TextArea id="hn-body" label="Add a note" value={body} onChange={setBody} maxLength={1000} error={errors.body} />
        <SubmitButton pending={pending} onClick={add} disabled={!online || !body.trim()} className="w-fit">
          <StickyNoteIcon aria-hidden /> Add note
        </SubmitButton>
        {a.notes.length ? (
          <ItemGroup className="gap-2">
            {a.notes.map((n) => (
              <Item key={n.id} variant="muted" size="sm">
                <ItemContent>
                  <ItemDescription className="text-foreground">{n.body}</ItemDescription>
                  <ItemDescription>
                    <LockIcon aria-hidden className="inline size-3" /> {n.by} · {fmtDate(n.at.slice(0, 10))}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        )}
      </div>
    </Section>
  );
}

function InterviewDialog({ ctx, a, onClose }: { ctx: Ctx; a: Application; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [date, setDate] = useState(a.interview?.date ?? ctx.today);
  const [time, setTime] = useState(a.interview?.time ?? "10:00");
  const [mode, setMode] = useState<string>(a.interview?.mode ?? "in_person");
  const [location, setLocation] = useState(a.interview?.location ?? "");
  const submit = async () => {
    const r = await run(() => scheduleInterviewAction(ctx.householdId, a.id, { date, time, mode: mode as "in_person", location: location || undefined }, a.version), { success: "Interview saved" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={a.interview ? "Move the interview" : "Schedule the interview"} description="Agree the time with the candidate first." footer={<SubmitButton pending={pending} onClick={submit}>Save</SubmitButton>}>
      <div className="grid gap-4">
        <DateInput id="iv-date" label="Date" value={date} onChange={setDate} error={errors.date} />
        <Field data-invalid={!!errors.time}>
          <FieldLabel htmlFor="iv-time">Time</FieldLabel>
          <TimeSelect id="iv-time" value={time} onChange={setTime} invalid={!!errors.time} />
          {errors.time ? <FieldError>{errors.time}</FieldError> : null}
        </Field>
        <SelectInput id="iv-mode" label="How" value={mode} onChange={setMode} options={Object.entries(interviewModeLabel).map(([value, label]) => ({ value, label }))} error={errors.mode} />
        <TextInput id="iv-loc" label="Where (optional)" value={location} onChange={setLocation} error={errors.location} placeholder="Main house, or a video link" />
      </div>
    </ResponsiveDialog>
  );
}

function ResultDialog({ ctx, a, onClose }: { ctx: Ctx; a: Application; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [outcome, setOutcome] = useState("passed");
  const [notes, setNotes] = useState("");
  const submit = async () => {
    const r = await run(() => recordInterviewAction(ctx.householdId, a.id, { outcome, notes: notes || undefined }, a.version), { success: outcome === "passed" ? "Interview passed. Checks are ready." : "Hiring record closed" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title="Interview result" description="Passing adds their references and qualifications to check." footer={<SubmitButton pending={pending} onClick={submit}>Save result</SubmitButton>}>
      <div className="grid gap-4">
        <SelectInput id="ir-out" label="Result" value={outcome} onChange={setOutcome} options={[{ value: "passed", label: "Passed: go on to checks" }, { value: "not_passed", label: "Not selected: close the record" }]} error={errors.outcome} />
        <TextArea id="ir-notes" label="Notes (private)" value={notes} onChange={setNotes} maxLength={1000} error={errors.notes} />
      </div>
    </ResponsiveDialog>
  );
}

function CheckDialog({ ctx, a, check, onClose }: { ctx: Ctx; a: Application; check: HiringCheck; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [status, setStatus] = useState("verified");
  const [detail, setDetail] = useState("");
  const submit = async () => {
    const r = await run(() => recordCheckAction(ctx.householdId, a.id, check.id, { status, detail }, a.version), { success: status === "verified" ? "Check verified" : "Check recorded" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={check.label} description={check.kind === "reference" ? "Who did you speak to, and what did they say?" : "Which document did you see, and is it valid?"} footer={<SubmitButton pending={pending} onClick={submit} disabled={detail.trim().length < 3}>Save</SubmitButton>}>
      <div className="grid gap-4">
        <SelectInput id="ck-st" label="Result" value={status} onChange={setStatus} options={[{ value: "verified", label: "Verified" }, { value: "failed", label: "Didn’t pass" }]} error={errors.status} />
        <TextArea id="ck-detail" label="What you checked" value={detail} onChange={setDetail} maxLength={500} error={errors.detail} description="Private to your household." />
      </div>
    </ResponsiveDialog>
  );
}

function OfferDialog({ ctx, a, properties, onClose }: { ctx: Ctx; a: Application; properties: { id: string; name: string }[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [jobRole, setJobRole] = useState<string>(a.listing.jobRoles[0] ?? "other");
  const [employmentType, setEmploymentType] = useState<string>(a.listing.availability === "occasional" ? "occasional" : a.listing.availability);
  const [startDate, setStartDate] = useState(ctx.today);
  const [pay, setPay] = useState(String(a.listing.rateFrom.amountMinor / 100));
  const [payPer, setPayPer] = useState<string>("hour");
  const [props, setProps] = useState<string[]>(properties[0] ? [properties[0].id] : []);
  const minor = toMinor(pay);
  const submit = async () => {
    if (minor === null) return;
    const r = await run(() => sendOfferAction(ctx.householdId, a.id, { jobRole: jobRole as JobRole, employmentType: employmentType as EmploymentType, startDate, payMinor: minor, payPer: payPer as "hour", propertyIds: props }, a.version), { success: "Offer sent" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={`Offer for ${a.listing.name}`} description="Sent through their provider. Nothing changes in your household until they accept and you assign them." footer={<SubmitButton pending={pending} onClick={submit} disabled={minor === null || !props.length}>Send offer</SubmitButton>}>
      <div className="grid gap-4">
        <SelectInput id="of-role" label="Role" value={jobRole} onChange={setJobRole} options={ROLES.map((r) => ({ value: r, label: jobRoleLabel[r] }))} error={errors.jobRole} />
        <SelectInput id="of-type" label="Employment" value={employmentType} onChange={setEmploymentType} options={(Object.keys(employmentTypeLabel) as EmploymentType[]).map((t) => ({ value: t, label: employmentTypeLabel[t] }))} error={errors.employmentType} />
        <DateInput id="of-start" label="Start date" value={startDate} onChange={setStartDate} error={errors.startDate} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="of-pay" label={`Pay (${ctx.currency})`} value={pay} onChange={setPay} error={minor === null && pay ? "Enter an amount like 35 or 35.50." : errors.payMinor} />
          <SelectInput id="of-per" label="Per" value={payPer} onChange={setPayPer} options={[{ value: "hour", label: "Hour" }, { value: "month", label: "Month" }]} />
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Where they’ll work</legend>
          {properties.map((p) => (
            <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
              <Checkbox checked={props.includes(p.id)} onCheckedChange={(v) => setProps((x) => (v ? [...x, p.id] : x.filter((y) => y !== p.id)))} />
              {p.name}
            </label>
          ))}
          {errors.propertyIds ? <p className="text-sm text-destructive">{errors.propertyIds}</p> : null}
        </fieldset>
      </div>
    </ResponsiveDialog>
  );
}
