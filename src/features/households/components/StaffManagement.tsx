"use client";

// M3 full staff management: the staff list (DataTable, filters in the URL), invite, and the staff profile with
// Edit role, Schedule, Message, employment details, documents and status (active, on leave, ended).

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarClockIcon, FileTextIcon, KeyRoundIcon, MessageSquareIcon, PencilIcon, SendIcon, Trash2Icon, UploadIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { makeUploader } from "@/lib/uploads/upload";
import { standaloneScope } from "@/lib/api/scope";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/forms/fields-advanced";
import { DateInput, FilterSelect, SelectInput, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { WEEKDAYS, addDays, employmentTypeLabel, fmtDate, jobRoleLabel, weekdayLong } from "@/features/home-connect/labels";
import type { EmploymentType, JobRole, ScheduleDay, Weekday } from "@/lib/api/domains/home-connect/types";
import type { SalaryRecord } from "@/lib/api/domains/household-ops/types";
import type { Household, HouseholdStaff, HouseholdStaffStatus, Property, StaffMessage } from "@/lib/api/domains/households/types";
import { addStaffDocumentAction, inviteStaffAction, inviteStaffLoginAction, removeStaffDocumentAction, sendStaffMessageAction, updateStaffAction } from "../actions";
import { can, docKindLabel, hasFeature, payCadenceLabel, staffStatusBadge } from "../labels";

const JOB_ROLES = Object.keys(jobRoleLabel) as JobRole[];
const EMPLOYMENT = Object.keys(employmentTypeLabel) as EmploymentType[];
const opts = <K extends string>(keys: K[], label: Record<K, string>) => keys.map((k) => ({ value: k, label: label[k] }));

type Ctx = Pick<Household, "id" | "slug" | "currency" | "features" | "viewer" | "subscription">;

function PropertyChecks({ properties, value, onChange, multi, error }: { properties: Property[]; value: string[]; onChange: (v: string[]) => void; multi: boolean; error?: string }) {
  return (
    <fieldset className="space-y-2" aria-invalid={!!error}>
      <legend className="text-sm font-medium">Properties</legend>
      {properties.map((p) => {
        const id = `prop-${p.id}`;
        const on = value.includes(p.id);
        return (
          <Field key={p.id} orientation="horizontal">
            <Checkbox
              id={id}
              checked={on}
              disabled={!multi && !on && value.length >= 1}
              onCheckedChange={(c) => onChange(c ? (multi ? [...value, p.id] : [p.id]) : value.filter((x) => x !== p.id))}
            />
            <FieldLabel htmlFor={id} className="font-normal">
              {p.name}
            </FieldLabel>
          </Field>
        );
      })}
      {!multi && properties.length > 1 ? <p className="text-xs text-muted-foreground">Your plan includes one property per staff member.</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </fieldset>
  );
}

export function InviteStaffDialog({ household, properties, open, onOpenChange }: { household: Ctx; properties: Property[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ name: "", jobRole: "housekeeper" as JobRole, employmentType: "full_time" as EmploymentType, email: "", phone: "", propertyIds: properties.filter((p) => p.primary).map((p) => p.id) });
  const submit = async () => {
    const r = await run(() => inviteStaffAction(household.id, { ...f, email: f.email || undefined, phone: f.phone || undefined, key }), { success: "Invitation sent" });
    if (r) onOpenChange(false);
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Invite staff"
      description="They get an invitation by email or text message. Pay and documents can be added after they join."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Send invitation
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="inv-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput id="inv-role" label="Job role" value={f.jobRole} onChange={(v) => setF({ ...f, jobRole: v as JobRole })} options={opts(JOB_ROLES, jobRoleLabel)} />
          <SelectInput id="inv-type" label="Employment" value={f.employmentType} onChange={(v) => setF({ ...f, employmentType: v as EmploymentType })} options={opts(EMPLOYMENT, employmentTypeLabel)} />
        </div>
        <TextInput id="inv-email" type="email" label="Email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} description="Or a phone number below." />
        <TextInput id="inv-phone" label="Phone" value={f.phone} onChange={(phone) => setF({ ...f, phone })} error={errors.phone} />
        {properties.length > 1 ? <PropertyChecks properties={properties} value={f.propertyIds} onChange={(propertyIds) => setF({ ...f, propertyIds })} multi={hasFeature(household, "hc.multi_property")} error={errors.propertyIds} /> : null}
      </div>
    </ResponsiveDialog>
  );
}

export function StaffList({ household, staff, properties, query }: { household: Ctx; staff: HouseholdStaff[]; properties: Property[]; query: { status?: string; property?: string } }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [inviting, setInviting] = useState(sp.get("invite") === "1");
  const base = `/homeconnect/${household.slug}`;
  const manage = can(household, "staff.manage") && household.subscription.plan !== "lite";
  const propName = (id: string) => properties.find((p) => p.id === id)?.name ?? "";
  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v === "all") p.delete(k);
    else p.set(k, v);
    p.delete("invite");
    router.replace(`${base}/staff${p.size ? `?${p}` : ""}`, { scroll: false });
  };
  const rows = useMemo(
    () => staff.filter((s) => (query.status ? s.status === query.status : s.status !== "ended") && (!query.property || s.propertyIds.includes(query.property))),
    [staff, query.status, query.property],
  );
  const columns: DataColumn<HouseholdStaff>[] = [
    {
      id: "name",
      header: "Name",
      sortable: true,
      sortValue: (s) => s.name,
      cell: (s) => (
        <Link href={`${base}/staff/${s.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
          {s.name}
        </Link>
      ),
    },
    { id: "role", header: "Role", sortable: true, sortValue: (s) => s.jobTitle ?? jobRoleLabel[s.jobRole], cell: (s) => s.jobTitle ?? jobRoleLabel[s.jobRole] },
    { id: "status", header: "Status", sortable: true, sortValue: (s) => s.status, cell: (s) => <StatusBadge size="sm" {...staffStatusBadge[s.status]} /> },
    { id: "properties", header: "Properties", cell: (s) => s.propertyIds.map(propName).join(", ") || "—", hideOnMobile: properties.length < 2 },
    { id: "start", header: "Started", sortable: true, sortValue: (s) => s.startDate, cell: (s) => fmtDate(s.startDate), hideOnMobile: true },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect
          label="Status"
          value={query.status ?? "all"}
          onChange={(v) => setParam("status", v)}
          options={[{ value: "all", label: "Current staff" }, ...(["active", "on_leave", "invited", "ended"] as HouseholdStaffStatus[]).map((s) => ({ value: s, label: staffStatusBadge[s].label }))]}
        />
        {properties.length > 1 ? <FilterSelect label="Property" value={query.property ?? "all"} onChange={(v) => setParam("property", v)} options={[{ value: "all", label: "All properties" }, ...properties.map((p) => ({ value: p.id, label: p.name }))]} /> : null}
        {manage ? (
          <Button onClick={() => setInviting(true)} className="ml-auto">
            <UserPlusIcon aria-hidden />
            Invite staff
          </Button>
        ) : null}
      </Toolbar>
      {household.subscription.plan === "lite" ? (
        <Alert>
          <AlertDescription>
            These are your HomeConnect Lite staff. Manage them in your camp, or <Link href={`${base}/upgrade`} className="text-primary underline underline-offset-4">upgrade</Link> for documents, roles and more than one property.
          </AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(s) => s.id}
        sortMode="client"
        sort="name"
        caption="Household staff"
        empty={
          <EmptyState
            icon={UsersIcon}
            title={staff.length ? "No staff match these filters" : "No staff yet"}
            description={staff.length ? "Change the status or property filter to see more." : "Invite the people who work for your household. They get their own checklist, tasks and calendar."}
            action={manage && !staff.length ? <Button onClick={() => setInviting(true)}>Invite staff</Button> : undefined}
          />
        }
      />
      {manage && inviting ? <InviteStaffDialog household={household} properties={properties} open={inviting} onOpenChange={setInviting} /> : null}
    </div>
  );
}

// ---- Profile ----------------------------------------------------------------------------------------------------

type Tab = "employment" | "schedule" | "documents" | "messages";

function EditRoleDialog({ household, s, properties, open, onOpenChange }: { household: Ctx; s: HouseholdStaff; properties: Property[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState({ jobRole: s.jobRole, jobTitle: s.jobTitle ?? "", employmentType: s.employmentType, propertyIds: s.propertyIds });
  const submit = async () => {
    const r = await run(() => updateStaffAction(household.id, s.id, f, s.version), { success: "Role saved" });
    if (r) onOpenChange(false);
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={`Edit role: ${s.name}`} footer={<SubmitButton pending={pending} onClick={submit}>Save role</SubmitButton>}>
      <div className="space-y-4">
        <SelectInput id="er-role" label="Job role" value={f.jobRole} onChange={(v) => setF({ ...f, jobRole: v as JobRole })} options={opts(JOB_ROLES, jobRoleLabel)} />
        <TextInput id="er-title" label="Job title (optional)" value={f.jobTitle} onChange={(jobTitle) => setF({ ...f, jobTitle })} maxLength={60} placeholder="For example, Family chef" />
        <SelectInput id="er-type" label="Employment" value={f.employmentType} onChange={(v) => setF({ ...f, employmentType: v as EmploymentType })} options={opts(EMPLOYMENT, employmentTypeLabel)} />
        {properties.length > 1 ? <PropertyChecks properties={properties} value={f.propertyIds} onChange={(propertyIds) => setF({ ...f, propertyIds })} multi={hasFeature(household, "hc.multi_property")} error={errors.propertyIds} /> : null}
      </div>
    </ResponsiveDialog>
  );
}

function ScheduleDialog({ household, s, open, onOpenChange }: { household: Ctx; s: HouseholdStaff; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [days, setDays] = useState<Partial<Record<Weekday, ScheduleDay>>>(Object.fromEntries(s.schedule.map((d) => [d.weekday, d])));
  const submit = async () => {
    const schedule = WEEKDAYS.flatMap((w) => (days[w] ? [days[w]!] : []));
    const r = await run(() => updateStaffAction(household.id, s.id, { schedule }, s.version), { success: "Schedule saved" });
    if (r) onOpenChange(false);
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={`Schedule: ${s.name}`} description="Working days and hours. Tasks outside these hours ask for confirmation." footer={<SubmitButton pending={pending} onClick={submit}>Save schedule</SubmitButton>}>
      <div className="space-y-3">
        {WEEKDAYS.map((w) => {
          const d = days[w];
          return (
            <div key={w} className="grid grid-cols-[7rem_1fr_1fr] items-center gap-2">
              <Field orientation="horizontal">
                <Checkbox id={`sch-${w}`} checked={!!d} onCheckedChange={(c) => setDays({ ...days, [w]: c ? { weekday: w, start: "09:00", end: "17:00" } : undefined })} />
                <FieldLabel htmlFor={`sch-${w}`} className="font-normal">
                  {weekdayLong[w]}
                </FieldLabel>
              </Field>
              <TimeSelect id={`sch-${w}-start`} value={d?.start} onChange={(v) => d && setDays({ ...days, [w]: { ...d, start: v } })} />
              <TimeSelect id={`sch-${w}-end`} value={d?.end} onChange={(v) => d && setDays({ ...days, [w]: { ...d, end: v } })} />
            </div>
          );
        })}
        {errors.schedule ? <p className="text-sm text-destructive">{errors.schedule}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

function StatusDialog({ household, s, today, open, onOpenChange }: { household: Ctx; s: HouseholdStaff; today: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [status, setStatus] = useState<HouseholdStaffStatus>(s.status === "invited" ? "active" : s.status);
  const [leaveUntil, setLeaveUntil] = useState(s.leaveUntil ?? "");
  const [endReason, setEndReason] = useState("");
  const submit = async () => {
    const r = await run(() => updateStaffAction(household.id, s.id, { status, leaveUntil: status === "on_leave" ? leaveUntil || undefined : undefined, endReason: status === "ended" ? endReason : undefined }, s.version), {
      success: status === "ended" ? "Employment ended" : status === "on_leave" ? "Marked on leave" : "Marked active",
    });
    if (r) onOpenChange(false);
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Status: ${s.name}`}
      footer={
        <SubmitButton pending={pending} variant={status === "ended" ? "destructive" : "default"} onClick={submit}>
          {status === "ended" ? "End employment" : "Save status"}
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <SelectInput id="st-status" label="Status" value={status} onChange={(v) => setStatus(v as HouseholdStaffStatus)} options={(["active", "on_leave", "ended"] as HouseholdStaffStatus[]).map((x) => ({ value: x, label: staffStatusBadge[x].label }))} />
        {status === "on_leave" ? <DateInput id="st-until" label="Back on" value={leaveUntil} onChange={setLeaveUntil} error={errors.leaveUntil} description={`From today, ${fmtDate(today)}.`} /> : null}
        {status === "ended" ? (
          <>
            <TextInput id="st-reason" label="Reason (optional)" value={endReason} onChange={setEndReason} maxLength={200} />
            <Alert>
              <AlertDescription>Their access ends today. Their history, documents and messages are kept.</AlertDescription>
            </Alert>
          </>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

const loginBadge = {
  not_invited: { status: "draft", label: "No login" },
  invited: { status: "invited", label: "Login invited" },
  active: { status: "active", label: "Has login" },
} as const;

/** Invite a staff member to log in. They'll see assigned work and messages in the Staff workspace (Batch 4). */
function LoginInviteDialog({ household, s, open, onOpenChange }: { household: Ctx; s: HouseholdStaff; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [via, setVia] = useState<"email" | "phone">(s.login.via ?? (s.email || !s.phone ? "email" : "phone"));
  const [email, setEmail] = useState(s.email ?? "");
  const [phone, setPhone] = useState(s.phone ?? "");
  const resend = s.login.state === "invited";
  const submit = async () => {
    const r = await run(() => inviteStaffLoginAction(household.id, s.id, { via, email: via === "email" ? email : undefined, phone: via === "phone" ? phone : undefined }, key), { success: resend ? "Invitation sent again" : "Invitation sent" });
    if (r) onOpenChange(false);
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={resend ? `Resend ${s.name.split(" ")[0]}’s login invite` : `Invite ${s.name.split(" ")[0]} to log in`}
      description="With a login they can see the work you assign, submit updates and message the family members you allow. You can still manage them without one."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          {resend ? "Resend invitation" : "Send invitation"}
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <SelectInput id="li-via" label="Send by" value={via} onChange={(v) => setVia(v as "email" | "phone")} options={[{ value: "email", label: "Email" }, { value: "phone", label: "Text message" }]} error={errors.via} />
        {via === "email" ? (
          <TextInput id="li-email" label="Email" type="email" value={email} onChange={setEmail} maxLength={120} error={errors.email} />
        ) : (
          <TextInput id="li-phone" label="Mobile number" value={phone} onChange={setPhone} maxLength={30} error={errors.phone} description="Include the country code." />
        )}
      </div>
    </ResponsiveDialog>
  );
}

const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

/** Upload a contract, ID or certificate: the file uploads first, then it's attached to this staff member. */
function DocumentDialog({ household, s, today, open, onOpenChange }: { household: Ctx; s: HouseholdStaff; today: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [kind, setKind] = useState<"contract" | "id" | "certificate" | "other">("contract");
  const [expiresOn, setExpiresOn] = useState("");
  const [key] = useState(newKey);
  const [local, setLocal] = useState<string | null>(null);
  const uploader = useMemo(() => makeUploader(standaloneScope(household.id), "document"), [household.id]);
  const file = files[0];
  const submit = async () => {
    if (!file || file.status !== "done" || !file.uploadId) {
      setLocal(file?.status === "uploading" ? "Wait for the upload to finish." : "Choose a file to upload.");
      return;
    }
    if (expiresOn && expiresOn < today) {
      setLocal("The expiry date is in the past.");
      return;
    }
    const r = await run(() => addStaffDocumentAction(household.id, s.id, { uploadId: file.uploadId!, name: file.name, kind, sizeBytes: file.size, contentType: file.type, expiresOn: expiresOn || undefined }, key), { success: "Document uploaded" });
    if (r) onOpenChange(false);
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Upload a document for ${s.name}`}
      description="A PDF, Word document or photo, up to 10 MB."
      footer={
        <SubmitButton pending={pending} onClick={submit} disabled={file?.status === "uploading"}>
          Save document
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <FileDropzone
          id="doc-file"
          label="Choose a file"
          accept={DOC_TYPES}
          maxSizeBytes={10 * 1024 * 1024}
          maxFiles={1}
          value={files}
          onChange={(f) => {
            setFiles(f);
            setLocal(null);
          }}
          uploader={uploader}
          invalid={Boolean(local || errors.file || errors.name)}
        />
        {local || errors.file || errors.name ? <p className="text-sm text-destructive">{local ?? errors.file ?? errors.name}</p> : null}
        <SelectInput id="doc-kind" label="Kind of document" value={kind} onChange={(v) => setKind(v as typeof kind)} options={(["contract", "id", "certificate", "other"] as const).map((k) => ({ value: k, label: docKindLabel[k] }))} error={errors.kind} />
        <DateInput id="doc-expires" label="Expires on (optional)" value={expiresOn} onChange={setExpiresOn} error={errors.expiresOn} description="We’ll flag it 60 days before." />
      </div>
    </ResponsiveDialog>
  );
}

function Messages({ household, s, messages }: { household: Ctx; s: HouseholdStaff; messages: StaffMessage[] }) {
  const { run, pending } = useAdminWrite();
  const [body, setBody] = useState("");
  const [key, setKey] = useState(newKey);
  const closed = s.status === "ended";
  const send = async () => {
    const r = await run(() => sendStaffMessageAction(household.id, s.id, body, key));
    if (r) {
      setBody("");
      setKey(newKey());
    }
  };
  return (
    <SectionCard title={`Messages with ${s.name}`}>
      {messages.length === 0 ? (
        <EmptyState icon={MessageSquareIcon} title="No messages yet" description={`Send ${s.name} a note about today’s work. They see it in their staff workspace.`} />
      ) : (
        <ol className="space-y-3" aria-label="Messages">
          {messages.map((m) => (
            <li key={m.id} className={m.mine ? "ml-auto max-w-[85%] rounded-card bg-secondary p-3" : "max-w-[85%] rounded-card border bg-card p-3"}>
              <p className="text-xs text-muted-foreground">
                {m.from.name} · {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(m.at))}
              </p>
              <p className="whitespace-pre-wrap">{m.body}</p>
            </li>
          ))}
        </ol>
      )}
      {closed ? (
        <p className="mt-4 text-sm text-muted-foreground">{s.name}’s employment has ended, so messages are closed.</p>
      ) : (
        <div className="mt-4 space-y-2">
          <Textarea aria-label={`Message ${s.name}`} value={body} maxLength={2000} rows={3} onChange={(e) => setBody(e.target.value)} placeholder={`Write to ${s.name}`} />
          <SubmitButton pending={pending} disabled={!body.trim()} onClick={send}>
            <SendIcon aria-hidden />
            Send
          </SubmitButton>
        </div>
      )}
    </SectionCard>
  );
}

export function StaffProfile({
  household,
  s,
  properties,
  messages,
  salary,
  tab,
  today,
}: {
  household: Ctx;
  s: HouseholdStaff;
  properties: Property[];
  messages: StaffMessage[] | null;
  /** From Payroll: undefined = not shown (role or plan), null = no salary set yet. */
  salary?: SalaryRecord | null;
  tab: Tab;
  today: string;
}) {
  const [dialog, setDialog] = useState<"role" | "schedule" | "status" | "document" | "login" | null>(null);
  const docs = useAdminWrite();
  const base = `/homeconnect/${household.slug}/staff/${s.id}`;
  const lite = household.subscription.plan === "lite";
  const manage = can(household, "staff.manage") && !lite;
  const message = can(household, "staff.message");
  const tabs = [
    { id: "employment", label: "Employment", href: base },
    { id: "schedule", label: "Schedule", href: `${base}?tab=schedule` },
    ...(s.documents ? [{ id: "documents", label: "Documents", href: `${base}?tab=documents`, count: s.documents.length }] : []),
    ...(message ? [{ id: "messages", label: "Messages", href: `${base}?tab=messages` }] : []),
  ];
  const active = tabs.some((t) => t.id === tab) ? tab : "employment";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge {...staffStatusBadge[s.status]} />
        {s.source === "lite" ? <Badge variant="outline">From HomeConnect Lite</Badge> : null}
        {s.status !== "ended" ? <StatusBadge size="sm" {...loginBadge[s.login.state]} /> : null}
        <div className="ml-auto flex flex-wrap gap-2">
          {manage && s.status !== "ended" && s.login.state !== "active" ? (
            <Button variant="outline" onClick={() => setDialog("login")}>
              <KeyRoundIcon aria-hidden />
              {s.login.state === "invited" ? "Resend login invite" : "Invite to log in"}
            </Button>
          ) : null}
          {manage ? (
            <>
              <Button variant="outline" onClick={() => setDialog("role")} disabled={s.status === "ended"}>
                <PencilIcon aria-hidden />
                Edit role
              </Button>
              <Button variant="outline" onClick={() => setDialog("schedule")} disabled={s.status === "ended"}>
                <CalendarClockIcon aria-hidden />
                Schedule
              </Button>
            </>
          ) : null}
          {message ? (
            <ButtonLink href={`${base}?tab=messages`} variant={manage ? "outline" : "default"}>
              <MessageSquareIcon aria-hidden />
              Message
            </ButtonLink>
          ) : null}
          {manage && s.status !== "ended" ? <Button onClick={() => setDialog("status")}>Change status</Button> : null}
        </div>
      </div>
      <NavTabs label="Staff profile" tabs={tabs} active={active} />

      {active === "employment" ? (
        <SectionCard title="Employment">
          <MetaList
            items={[
              { label: "Role", value: s.jobTitle ? `${s.jobTitle} (${jobRoleLabel[s.jobRole]})` : jobRoleLabel[s.jobRole] },
              { label: "Employment", value: employmentTypeLabel[s.employmentType] },
              { label: "Started", value: fmtDate(s.startDate, "long") },
              ...(s.endDate ? [{ label: "Ended", value: `${fmtDate(s.endDate, "long")}${s.endReason ? `. ${s.endReason}` : ""}` }] : []),
              ...(s.leaveUntil ? [{ label: "On leave until", value: fmtDate(s.leaveUntil, "long") }] : []),
              { label: "Properties", value: s.propertyIds.map((id) => properties.find((p) => p.id === id)?.name).filter(Boolean).join(", ") || "—" },
              ...(salary !== undefined
                ? [
                    {
                      label: "Pay",
                      value: (
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          {salary ? (
                            <span>
                              <MoneyText value={salary.rate} /> {salary.basis === "hourly" ? "an hour" : salary.period === "monthly" ? "a month" : "a week"}, paid {payCadenceLabel[salary.period].toLowerCase()}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">No pay record yet.</span>
                          )}
                          <Link href={`/homeconnect/${household.slug}/payroll?tab=records`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                            {salary ? "Change in Payroll" : "Set pay in Payroll"}
                          </Link>
                        </span>
                      ),
                    },
                  ]
                : []),
              ...(s.email ? [{ label: "Email", value: s.email }] : []),
              ...(s.phone ? [{ label: "Phone", value: s.phone }] : []),
              {
                label: "Staff login",
                value:
                  s.login.state === "active"
                    ? `Signed in${s.login.lastSignInAt ? `, last on ${fmtDate(s.login.lastSignInAt.slice(0, 10), "long")}` : ""}`
                    : s.login.state === "invited"
                      ? `Invitation sent${s.login.invitedAt ? ` on ${fmtDate(s.login.invitedAt.slice(0, 10), "long")}` : ""}${s.login.via ? ` by ${s.login.via}` : ""}`
                      : "No login yet. Tracked by their staff record.",
              },
            ]}
          />
        </SectionCard>
      ) : null}

      {active === "schedule" ? (
        <SectionCard title="Working schedule" action={manage && s.status !== "ended" ? <Button size="sm" variant="outline" onClick={() => setDialog("schedule")}>Edit schedule</Button> : null}>
          {s.schedule.length === 0 ? (
            <EmptyState icon={CalendarClockIcon} title="No working days set" description="Set their usual days and hours so tasks land when they’re working." />
          ) : (
            <ItemGroup>
              {s.schedule.map((d) => (
                <Item key={d.weekday} size="sm" className="px-0">
                  <ItemContent>
                    <ItemTitle>{weekdayLong[d.weekday]}</ItemTitle>
                  </ItemContent>
                  <ItemActions className="tabular">
                    {d.start}–{d.end}
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </SectionCard>
      ) : null}

      {active === "documents" && s.documents ? (
        <SectionCard
          title="Documents"
          action={
            manage ? (
              <Button size="sm" variant="outline" onClick={() => setDialog("document")}>
                <UploadIcon aria-hidden />
                Upload document
              </Button>
            ) : null
          }
        >
          {s.documents.length === 0 ? (
            <EmptyState
              icon={FileTextIcon}
              title="No documents yet"
              description="Contracts, IDs and certificates you keep for this staff member show here."
              action={manage ? <Button onClick={() => setDialog("document")}>Upload document</Button> : undefined}
            />
          ) : (
            <ItemGroup>
              {s.documents.map((d) => {
                const soon = d.expiresOn && d.expiresOn <= addDays(today, 60);
                return (
                  <Item key={d.id} size="sm" className="px-0">
                    <ItemContent>
                      <ItemTitle>{d.name}</ItemTitle>
                      <ItemDescription>
                        {docKindLabel[d.kind]} · added {fmtDate(d.uploadedOn)}
                        {d.expiresOn ? ` · expires ${fmtDate(d.expiresOn, "long")}` : ""}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      {soon ? <StatusBadge size="sm" status="pending" label="Expires soon" /> : null}
                      {manage ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-11"
                          aria-label={`Remove ${d.name}`}
                          disabled={docs.pending}
                          onClick={() => void docs.run(() => removeStaffDocumentAction(household.id, s.id, d.id, s.version), { success: `${d.name} removed` })}
                        >
                          <Trash2Icon aria-hidden />
                        </Button>
                      ) : null}
                    </ItemActions>
                  </Item>
                );
              })}
            </ItemGroup>
          )}
        </SectionCard>
      ) : null}

      {active === "messages" && messages ? <Messages household={household} s={s} messages={messages} /> : null}

      {dialog === "role" ? <EditRoleDialog household={household} s={s} properties={properties} open onOpenChange={(o) => !o && setDialog(null)} /> : null}
      {dialog === "schedule" ? <ScheduleDialog household={household} s={s} open onOpenChange={(o) => !o && setDialog(null)} /> : null}
      {dialog === "document" ? <DocumentDialog household={household} s={s} today={today} open onOpenChange={(o) => !o && setDialog(null)} /> : null}
      {dialog === "login" ? <LoginInviteDialog household={household} s={s} open onOpenChange={(o) => !o && setDialog(null)} /> : null}
      {dialog === "status" ? <StatusDialog household={household} s={s} today={today} open onOpenChange={(o) => !o && setDialog(null)} /> : null}
    </div>
  );
}

