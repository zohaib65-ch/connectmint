"use client";

// Documents and compliance: contracts, policies, licences and insurance with versions and an access level; staff
// certifications with expiry; and an overview of what has expired or expires soon, with reminders.

import { useMemo, useState } from "react";
import { BellIcon, FileBadgeIcon, FileTextIcon, HistoryIcon, ShieldAlertIcon, ShieldCheckIcon, UploadIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateInput, FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { FileDropzone } from "@/components/forms/FileDropzone";
import type { UploadedFile } from "@/components/forms/file-validation";
import { makeUploader } from "@/lib/uploads/upload";
import type { Business, BusinessDocument, BusinessMember, Certification, ComplianceItem, ComplianceOverview, DocumentAccess, DocumentKind } from "@/lib/api/domains/businesses/types";
import { complianceReminderAction, createCertificationAction, createDocumentAction, renewCertificationAction, updateDocumentAction } from "../actions";
import { bizDocKindLabel, can, daysLeftLabel, docAccessLabel, expiryBadge } from "../labels";
import { locationName } from "./BusinessBits";
import { AuditTrail } from "./SalesBits";
import { SignedFileLink } from "@/features/security/components/SecurityScreens";

export type ComplianceTab = "overview" | "documents" | "certifications";

const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

/** The picked file once uploaded and scanned; undefined when none was picked, null while it is still uploading or failed. */
async function uploadOne(_b: Business, files: UploadedFile[]) {
  const f = files[0];
  if (!f) return undefined;
  return f.status === "done" && f.uploadId ? { uploadId: f.uploadId, name: f.name } : null;
}

/** Shared FileDropzone: upload progress, then "Scanning for viruses…", before the form can be saved. */
function FileField({ b, id, label, value, onChange, error }: { b: Business; id: string; label: string; value: UploadedFile[]; onChange: (f: UploadedFile[]) => void; error?: string }) {
  const uploader = useMemo(() => makeUploader(`biz:${b.id}`, "document"), [b.id]);
  const f = value[0];
  const waiting = f && f.status !== "done";
  return (
    <div className="space-y-1">
      <FileDropzone id={id} label={label} description="PDF, Word or a photo, up to 25 MB." accept={DOC_TYPES} maxSizeBytes={25 * 1024 * 1024} maxFiles={1} value={value} onChange={onChange} uploader={uploader} invalid={Boolean(error)} />
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : waiting ? <p className="text-sm text-muted-foreground" role="status">{f.status === "failed" ? "Remove or retry the file before saving." : "Wait for the upload and scan to finish."}</p> : null}
    </div>
  );
}

export function ComplianceScreen({ business: b, data, tab, members }: { business: Business; data: ComplianceOverview; tab: ComplianceTab; members: BusinessMember[] }) {
  const base = `/business/${b.slug}/compliance`;
  const manage = can(b, "documents.manage");
  return (
    <div className="space-y-6">
      <NavTabs
        label="Compliance"
        active={tab}
        scroll
        tabs={[
          { id: "overview", label: "Overview", href: base, count: data.expired.length + data.expiring.length || undefined },
          { id: "documents", label: "Documents", href: `${base}?tab=documents`, count: data.documents.length },
          { id: "certifications", label: manage ? "Certifications" : "My certifications", href: `${base}?tab=certifications`, count: data.certifications.length },
        ]}
      />
      {tab === "documents" ? <Documents business={b} documents={data.documents} /> : tab === "certifications" ? <Certifications business={b} certifications={data.certifications} members={members} /> : <Overview business={b} data={data} />}
    </div>
  );
}

function Overview({ business: b, data }: { business: Business; data: ComplianceOverview }) {
  const base = `/business/${b.slug}/compliance`;
  const empty = !data.documents.length && !data.certifications.length;
  if (empty) return <EmptyState icon={ShieldCheckIcon} title="Nothing tracked yet" description="Upload licences, policies and contracts, and add staff certifications with their expiry dates." />;
  return (
    <div className="space-y-6">
      <StatGroup
        label="Compliance summary"
        stats={[
          { label: "Expired", value: data.counts.expired, hint: data.counts.expired ? "Renew these now" : "None", href: `${base}#expired` },
          { label: "Expiring soon", value: data.counts.expiring, hint: "Inside their reminder window", href: `${base}#expiring` },
          { label: "Up to date", value: data.counts.valid, hint: `${data.counts.documents} documents, ${data.counts.certifications} certifications`, href: `${base}?tab=documents` },
        ]}
      />
      {!data.expired.length && !data.expiring.length ? (
        <Alert>
          <ShieldCheckIcon aria-hidden />
          <AlertTitle>Everything is in date</AlertTitle>
          <AlertDescription>Nothing has expired and nothing expires inside its reminder window.</AlertDescription>
        </Alert>
      ) : null}
      {data.expired.length ? <ItemList business={b} id="expired" title="Expired" items={data.expired} /> : null}
      {data.expiring.length ? <ItemList business={b} id="expiring" title="Expiring soon" items={data.expiring} /> : null}
    </div>
  );
}

function ItemList({ business: b, id, title, items }: { business: Business; id: string; title: string; items: ComplianceItem[] }) {
  const { run, pending } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <section id={id}>
      <SectionCard title={title}>
        <ul className="divide-y">
          {items.map((c) => (
            <li key={`${c.kind}-${c.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-medium">
                  {c.kind === "certification" ? <FileBadgeIcon aria-hidden className="size-4 text-muted-foreground" /> : <FileTextIcon aria-hidden className="size-4 text-muted-foreground" />}
                  {c.title}
                  {c.who ? <span className="font-normal text-muted-foreground">· {c.who}</span> : null}
                </span>
                <span className={c.status === "expired" ? "block text-sm text-destructive" : "block text-sm text-muted-foreground"}>
                  {c.status === "expired" ? "Expired" : "Expires"} {daysLeftLabel(c.daysLeft)} ({fmtDate(c.expiresOn, "long")})
                  {c.lastReminder ? ` · reminder sent ${fmtDate(c.lastReminder, "dayMonth")}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <StatusBadge size="sm" {...expiryBadge[c.status]} />
                {can(b, "documents.manage") ? (
                  <SubmitButton
                    size="sm"
                    variant="outline"
                    disabled={pending || c.lastReminder === new Date().toISOString().slice(0, 10)}
                    pending={pending && busy === c.id}
                    onClick={async () => {
                      setBusy(c.id);
                      await run(() => complianceReminderAction(b.id, c.kind, c.id), { success: c.kind === "certification" ? `Reminder sent to ${c.who}` : "Reminder sent to the owner" });
                      setBusy(null);
                    }}
                  >
                    <BellIcon aria-hidden />
                    Remind
                  </SubmitButton>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </SectionCard>
    </section>
  );
}

// ---- Documents --------------------------------------------------------------------------------------------------------

function Documents({ business: b, documents }: { business: Business; documents: BusinessDocument[] }) {
  const manage = can(b, "documents.manage");
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState<BusinessDocument | null>(null);
  const [creating, setCreating] = useState(false);
  const rows = documents.filter((d) => (kind === "all" || d.kind === kind) && (status === "all" || d.status === status));
  const columns: DataColumn<BusinessDocument>[] = [
    { id: "title", header: "Document", sortable: true, sortValue: (d) => d.title, cell: (d) => <span className="flex flex-col items-start"><Button variant="link" className="h-auto min-h-11 p-0 sm:min-h-0" onClick={() => setOpen(d)}>{d.title}</Button><span className="text-sm text-muted-foreground">{bizDocKindLabel[d.kind]}{d.reference ? ` · ${d.reference}` : ""}</span></span> },
    { id: "ver", header: "Version", cell: (d) => <span className="flex flex-col text-sm"><span>v{d.current.number}</span><span className="text-muted-foreground">{fmtDate(d.current.uploadedOn, "dayMonth")}</span></span>, hideOnMobile: true },
    { id: "access", header: "Who can see it", cell: (d) => <span className="text-sm">{docAccessLabel[d.access]}{d.locationId ? ` · ${locationName(b, d.locationId)}` : ""}</span>, hideOnMobile: true },
    { id: "expires", header: "Expires", sortable: true, sortValue: (d) => d.expiresOn ?? "9999", cell: (d) => (d.expiresOn ? <span className="flex flex-col"><span>{fmtDate(d.expiresOn, "dayMonth")}</span><span className="text-xs text-muted-foreground">{daysLeftLabel(d.daysLeft!)}</span></span> : "—") },
    { id: "status", header: "Status", cell: (d) => <StatusBadge size="sm" {...expiryBadge[d.status]} /> },
  ];
  return (
    <div className="space-y-6">
      <Toolbar>
        <FilterSelect label="Kind" value={kind} onChange={setKind} options={[{ value: "all", label: "Every kind" }, ...(Object.keys(bizDocKindLabel) as DocumentKind[]).map((k) => ({ value: k, label: bizDocKindLabel[k] }))]} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, ...(Object.keys(expiryBadge) as (keyof typeof expiryBadge)[]).map((k) => ({ value: k, label: expiryBadge[k].label }))]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setCreating(true)}>
            <UploadIcon aria-hidden />
            Upload document
          </Button>
        ) : null}
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(d) => d.id} sortMode="client" caption="Business documents" empty={<EmptyState icon={FileTextIcon} title={documents.length ? "No documents match" : "No documents yet"} description={documents.length ? "Try another kind or status." : "Contracts, policies and licences you can see show here."} />} />
      {open ? <DocumentDialog business={b} doc={documents.find((d) => d.id === open.id) ?? open} onClose={() => setOpen(null)} /> : null}
      {creating ? <NewDocumentDialog business={b} onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

function DocumentDialog({ business: b, doc: d, onClose }: { business: Business; doc: BusinessDocument; onClose: () => void }) {
  const manage = can(b, "documents.manage");
  const { run, pending, errors } = useAdminWrite();
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ access: d.access, expiresOn: d.expiresOn ?? "", reminderDays: String(d.reminderDays), note: "" });
  const [file, setFile] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={d.title}
      description={`${bizDocKindLabel[d.kind]}${d.issuer ? ` from ${d.issuer}` : ""}${d.reference ? ` · ${d.reference}` : ""}`}
      footer={
        manage ? (
          editing ? (
            <SubmitButton
              pending={pending || uploading}
              onClick={async () => {
                setUploading(true);
                const up = await uploadOne(b, file);
                setUploading(false);
                if (up === null) return;
                const r = await run(() => updateDocumentAction(b.id, d.id, { access: f.access, expiresOn: f.expiresOn, reminderDays: Number(f.reminderDays) || 0, file: up, note: f.note || undefined }, d.version), { success: up ? `Version ${d.current.number + 1} uploaded` : "Document saved" });
                if (r) setEditing(false);
              }}
            >
              Save
            </SubmitButton>
          ) : (
            <Button onClick={() => setEditing(true)}>
              <UploadIcon aria-hidden />
              New version or details
            </Button>
          )
        ) : undefined
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge {...expiryBadge[d.status]} />
          {d.expiresOn ? <span className="text-sm text-muted-foreground">Expires {fmtDate(d.expiresOn, "long")} ({daysLeftLabel(d.daysLeft!)}) · reminder {d.reminderDays} days before</span> : null}
        </div>
        <p className="text-sm">
          <span className="text-muted-foreground">Who can see it: </span>
          {docAccessLabel[d.access]}
          {d.locationId ? ` at ${locationName(b, d.locationId)}` : ""}
        </p>
        {editing ? (
          <div className="grid gap-4 rounded-control border p-3 sm:grid-cols-2">
            <SelectInput id="dd-access" label="Who can see it" value={f.access} onChange={(v) => setF({ ...f, access: v as DocumentAccess })} options={(Object.keys(docAccessLabel) as DocumentAccess[]).map((k) => ({ value: k, label: docAccessLabel[k] }))} error={errors.access} />
            <DateInput id="dd-exp" label="Expires (optional)" value={f.expiresOn} onChange={(expiresOn) => setF({ ...f, expiresOn })} error={errors.expiresOn} />
            <TextInput id="dd-rem" label="Remind this many days before" type="number" value={f.reminderDays} onChange={(reminderDays) => setF({ ...f, reminderDays })} error={errors.reminderDays} />
            <div className="sm:col-span-2">
              <FileField b={b} id="dd-file" value={file} label="New version (optional)" onChange={setFile} error={errors.file} />
            </div>
            <div className="sm:col-span-2">
              <TextArea id="dd-note" label="What changed (optional)" value={f.note} onChange={(note) => setF({ ...f, note })} maxLength={300} />
            </div>
          </div>
        ) : null}
        <SectionCard title="Versions">
          <ul className="divide-y">
            {d.versions.map((v) => (
              <li key={v.number} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-medium">v{v.number}</span> · {v.name}
                  <span className="block text-muted-foreground">
                    {fmtDate(v.uploadedOn, "long")} by {v.by}
                    {v.note ? ` · ${v.note}` : ""}
                  </span>
                </span>
                <SignedFileLink url={v.url} name={`version ${v.number}`} label="Open" />
              </li>
            ))}
          </ul>
        </SectionCard>
        <AuditTrail business={b} entries={d.history} />
      </div>
    </ResponsiveDialog>
  );
}

function NewDocumentDialog({ business: b, onClose }: { business: Business; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ title: "", kind: "policy" as DocumentKind, access: "everyone" as DocumentAccess, locationId: "", issuer: "", reference: "", expiresOn: "", reminderDays: "30", note: "" });
  const [file, setFile] = useState<UploadedFile[]>([]);
  const [fileError, setFileError] = useState<string>();
  const [uploading, setUploading] = useState(false);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Upload a document"
      footer={
        <SubmitButton
          pending={pending || uploading}
          onClick={async () => {
            if (!file.length) return setFileError("Choose the file to upload.");
            setFileError(undefined);
            setUploading(true);
            const up = await uploadOne(b, file);
            setUploading(false);
            if (!up) return;
            const r = await run(() => createDocumentAction(b.id, { ...f, reminderDays: Number(f.reminderDays) || 0, file: up }, key), { success: "Document uploaded" });
            if (r) onClose();
          }}
        >
          Upload
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextInput id="nd-title" label="Title" value={f.title} onChange={(title) => setF({ ...f, title })} error={errors.title} maxLength={120} />
        </div>
        <SelectInput id="nd-kind" label="Kind" value={f.kind} onChange={(v) => setF({ ...f, kind: v as DocumentKind })} options={(Object.keys(bizDocKindLabel) as DocumentKind[]).map((k) => ({ value: k, label: bizDocKindLabel[k] }))} />
        <SelectInput id="nd-access" label="Who can see it" value={f.access} onChange={(v) => setF({ ...f, access: v as DocumentAccess })} options={(Object.keys(docAccessLabel) as DocumentAccess[]).map((k) => ({ value: k, label: docAccessLabel[k] }))} error={errors.access} />
        {b.locations.length > 1 ? <SelectInput id="nd-loc" label="Location" value={f.locationId || "all"} onChange={(v) => setF({ ...f, locationId: v === "all" ? "" : v })} options={[{ value: "all", label: "Whole business" }, ...b.locations.map((l) => ({ value: l.id, label: l.name }))]} error={errors.locationId} /> : null}
        <TextInput id="nd-issuer" label="Issued by (optional)" value={f.issuer} onChange={(issuer) => setF({ ...f, issuer })} maxLength={120} />
        <TextInput id="nd-ref" label="Reference (optional)" value={f.reference} onChange={(reference) => setF({ ...f, reference })} maxLength={60} />
        <DateInput id="nd-exp" label="Expires (optional)" value={f.expiresOn} onChange={(expiresOn) => setF({ ...f, expiresOn })} error={errors.expiresOn} />
        <TextInput id="nd-rem" label="Remind this many days before" type="number" value={f.reminderDays} onChange={(reminderDays) => setF({ ...f, reminderDays })} error={errors.reminderDays} />
        <div className="sm:col-span-2">
          <FileField b={b} id="nd-file" value={file} label="File" onChange={setFile} error={fileError ?? errors.file} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Certifications -------------------------------------------------------------------------------------------------

function Certifications({ business: b, certifications, members }: { business: Business; certifications: Certification[]; members: BusinessMember[] }) {
  const manage = can(b, "documents.manage");
  const [status, setStatus] = useState("all");
  const [creating, setCreating] = useState(false);
  const [renewing, setRenewing] = useState<Certification | null>(null);
  const rows = certifications.filter((c) => status === "all" || c.status === status);
  const columns: DataColumn<Certification>[] = [
    { id: "name", header: "Certification", sortable: true, sortValue: (c) => c.name, cell: (c) => <span className="flex flex-col"><span className="font-medium">{c.name}</span><span className="text-sm text-muted-foreground">{[c.issuer, c.number].filter(Boolean).join(" · ")}</span></span> },
    ...(manage ? [{ id: "who", header: "Person", sortable: true, sortValue: (c: Certification) => c.memberName, cell: (c: Certification) => c.memberName }] : []),
    { id: "expires", header: "Expires", sortable: true, sortValue: (c) => c.expiresOn ?? "9999", cell: (c) => (c.expiresOn ? <span className="flex flex-col"><span>{fmtDate(c.expiresOn, "dayMonth")}</span><span className={c.status === "expired" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{daysLeftLabel(c.daysLeft!)}</span></span> : "Never") },
    { id: "status", header: "Status", cell: (c) => <StatusBadge size="sm" {...expiryBadge[c.status]} /> },
    { id: "file", header: "Copy", cell: (c) => (c.file ? <SignedFileLink url={c.file.url} name={c.name} label="Open" /> : "—"), hideOnMobile: true },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: (c) => (manage || c.memberId === b.viewer.memberId ? <Button size="sm" variant="outline" onClick={() => setRenewing(c)}><HistoryIcon aria-hidden />Renew</Button> : null) },
  ];
  return (
    <div className="space-y-6">
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, ...(Object.keys(expiryBadge) as (keyof typeof expiryBadge)[]).map((k) => ({ value: k, label: expiryBadge[k].label }))]} />
        <Button className="sm:ml-auto" onClick={() => setCreating(true)}>
          <FileBadgeIcon aria-hidden />
          Add certification
        </Button>
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(c) => c.id} sortMode="client" caption="Certifications" empty={<EmptyState icon={ShieldAlertIcon} title={certifications.length ? "None match" : "No certifications yet"} description={certifications.length ? "Try another status." : "Add first aid, safety and trade certificates with their expiry dates. You get a reminder 30 days before."} />} />
      {creating ? <CertDialog business={b} members={members} onClose={() => setCreating(false)} /> : null}
      {renewing ? <CertDialog business={b} members={members} cert={renewing} onClose={() => setRenewing(null)} /> : null}
    </div>
  );
}

function CertDialog({ business: b, members, cert, onClose }: { business: Business; members: BusinessMember[]; cert?: Certification; onClose: () => void }) {
  const manage = can(b, "documents.manage");
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const people = manage ? members.filter((m) => m.role !== "customer" && (m.status === "active" || m.status === "on_leave")) : members.filter((m) => m.id === b.viewer.memberId);
  const [f, setF] = useState({ memberId: cert?.memberId ?? (manage ? (people[0]?.id ?? "") : b.viewer.memberId), name: cert?.name ?? "", issuer: cert?.issuer ?? "", number: cert?.number ?? "", issuedOn: "", expiresOn: "" });
  const [file, setFile] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={cert ? `Renew ${cert.name}` : "Add a certification"}
      description={cert ? `For ${cert.memberName}. Enter the new dates; the old copy is replaced if you upload one.` : manage ? undefined : "Add your own certificate. Your manager sees it."}
      footer={
        <SubmitButton
          pending={pending || uploading}
          onClick={async () => {
            setUploading(true);
            const up = await uploadOne(b, file);
            setUploading(false);
            if (up === null) return;
            const r = cert
              ? await run(() => renewCertificationAction(b.id, cert.id, { issuedOn: f.issuedOn, expiresOn: f.expiresOn, number: f.number || undefined, file: up }, cert.version), { success: "Certification renewed" })
              : await run(() => createCertificationAction(b.id, { ...f, issuer: f.issuer || undefined, number: f.number || undefined, file: up }, key), { success: "Certification added" });
            if (r) onClose();
          }}
        >
          Save
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {cert ? null : manage ? <SelectInput id="ce-who" label="Person" value={f.memberId} onChange={(memberId) => setF({ ...f, memberId })} options={people.map((m) => ({ value: m.id, label: m.name }))} error={errors.memberId} /> : null}
        {cert ? null : <TextInput id="ce-name" label="Certification" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={120} placeholder="First aid at work" />}
        {cert ? null : <TextInput id="ce-issuer" label="Issued by (optional)" value={f.issuer} onChange={(issuer) => setF({ ...f, issuer })} maxLength={120} />}
        <TextInput id="ce-num" label="Certificate number (optional)" value={f.number} onChange={(number) => setF({ ...f, number })} maxLength={60} />
        <DateInput id="ce-issued" label="Issued on (optional)" value={f.issuedOn} onChange={(issuedOn) => setF({ ...f, issuedOn })} error={errors.issuedOn} />
        <DateInput id="ce-exp" label={cert ? "New expiry date" : "Expires (leave empty if it doesn't)"} value={f.expiresOn} onChange={(expiresOn) => setF({ ...f, expiresOn })} error={errors.expiresOn} />
        <div className="sm:col-span-2">
          <FileField b={b} id="ce-file" value={file} label="Copy of the certificate (optional)" onChange={setFile} error={errors.file} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}
