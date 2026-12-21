"use client";

// Staff profile (M4 module 2): profile and role assignment, onboarding, training, documents, leave and performance.
// Colleagues see the profile card only; the member themselves and people with "Manage profiles" see the rest.

import { PageHeader } from "@/components/layout/PageHeader";
import { useMemo, useState } from "react";
import { FileTextIcon, GraduationCapIcon, ListChecksIcon, PencilIcon, PlaneIcon, StarIcon, TargetIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { FileDropzone } from "@/components/forms/FileDropzone";
import type { UploadedFile } from "@/components/forms/file-validation";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { DateInput, SelectInput, TextArea, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import type { Business, BusinessMember, LeaveRequest, MemberDocument, TrainingRecord } from "@/lib/api/domains/businesses/types";
import { makeUploader } from "@/lib/uploads/upload";
import {
  addDocumentAction,
  addGoalAction,
  addReviewAction,
  assignTrainingAction,
  completeTrainingAction,
  removeDocumentAction,
  requestLeaveAction,
  setOnboardingAction,
  updateMemberAction,
} from "../actions";
import { ASSIGNABLE_ROLES, can, docKindLabel, employmentLabel, leaveBadge, leaveKindLabel, memberStatusBadge, roleDescription, roleLabel, trainingBadge } from "../labels";
import { RoleBadge } from "./BusinessBits";
import { LeaveDecisionButtons } from "./TeamScreens";
import { SignedFileLink } from "@/features/security/components/SecurityScreens";

export type ProfileTab = "profile" | "onboarding" | "training" | "documents" | "leave" | "performance";
const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

function EditDialog({ business: b, m, onClose }: { business: Business; m: BusinessMember; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const roleEditable = can(b, "members.manage") && !m.isSelf && m.role !== "owner" && m.role !== "customer";
  const profileEditable = can(b, "team.manage");
  const [f, setF] = useState({ role: m.role as string, jobTitle: m.jobTitle, employment: m.employment as string, locationIds: m.locationIds });
  const submit = async () => {
    const patch = {
      ...(roleEditable && f.role !== m.role ? { role: f.role } : {}),
      ...(profileEditable ? { jobTitle: f.jobTitle, employment: f.employment, locationIds: f.locationIds } : {}),
    };
    const r = await run(() => updateMemberAction(b.id, m.id, patch, m.version), { success: `${m.name}’s profile saved` });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={`Edit ${m.name}`} description="Changes apply straight away, on every device they use." footer={<SubmitButton pending={pending} onClick={submit}>Save</SubmitButton>}>
      <div className="space-y-4">
        {roleEditable ? (
          <SelectInput id="e-role" label="Role" value={f.role} onChange={(role) => setF({ ...f, role })} options={ASSIGNABLE_ROLES.filter((r) => r !== "customer").map((r) => ({ value: r, label: roleLabel[r] }))} error={errors.role} description={roleDescription[f.role as keyof typeof roleDescription]} />
        ) : null}
        {profileEditable ? (
          <>
            <TextInput id="e-title" label="Job title" value={f.jobTitle} onChange={(jobTitle) => setF({ ...f, jobTitle })} error={errors.jobTitle} maxLength={80} />
            {m.employment !== "client" ? (
              <SelectInput id="e-emp" label="Employment" value={f.employment} onChange={(employment) => setF({ ...f, employment })} options={(["full_time", "part_time", "contract"] as const).map((e) => ({ value: e, label: employmentLabel[e] }))} error={errors.employment} />
            ) : null}
            <FieldSet>
              <FieldLegend variant="label">Locations</FieldLegend>
              {b.locations.map((l) => (
                <Field key={l.id} orientation="horizontal">
                  <Checkbox id={`e-loc-${l.id}`} checked={f.locationIds.includes(l.id)} onCheckedChange={(c) => setF({ ...f, locationIds: c ? [...f.locationIds, l.id] : f.locationIds.filter((x) => x !== l.id) })} />
                  <FieldLabel htmlFor={`e-loc-${l.id}`} className="font-normal">
                    {l.name}
                  </FieldLabel>
                </Field>
              ))}
              {errors.locationIds ? <FieldError>{errors.locationIds}</FieldError> : null}
            </FieldSet>
          </>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

function ProfileCard({ business: b, m }: { business: Business; m: BusinessMember }) {
  const [editing, setEditing] = useState(false);
  const { run } = useAdminWrite();
  const canEdit = (can(b, "team.manage") || (can(b, "members.manage") && !m.isSelf)) && m.role !== "owner" && m.status !== "ended";
  const canEnd = can(b, "team.manage") && !m.isSelf && m.role !== "owner" && m.status !== "ended";
  const locs = m.locationIds.map((id) => b.locations.find((l) => l.id === id)?.name).filter(Boolean);
  return (
    <SectionCard
      title="Profile"
      action={
        canEdit ? (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <PencilIcon aria-hidden />
            Edit
          </Button>
        ) : null
      }
    >
      <MetaList
        items={[
          { label: "Role", value: <RoleBadge role={m.role} /> },
          { label: "Job title", value: m.jobTitle },
          { label: "Locations", value: locs.length ? locs.join(", ") : "Another location" },
          { label: "Employment", value: employmentLabel[m.employment] },
          { label: m.status === "invited" ? "Starts" : "Started", value: fmtDate(m.startDate, "long") },
          { label: "Email", value: <a href={`mailto:${m.email}`} className="link-text">{m.email}</a> },
          ...(m.phone ? [{ label: "Phone", value: <a href={`tel:${m.phone}`} className="link-text">{m.phone}</a> }] : []),
          ...(m.detail?.emergencyContact ? [{ label: "Emergency contact", value: m.detail.emergencyContact }] : []),
        ]}
      />
      <p className="mt-3 text-sm text-muted-foreground">{roleDescription[m.role]}</p>
      {canEnd ? (
        <div className="mt-4 border-t pt-4">
          <ConfirmDialog
            trigger={
              <Button variant="ghost" className="text-destructive">
                End {m.name.split(" ")[0]}’s membership
              </Button>
            }
            title={`End ${m.name}’s membership?`}
            description="They lose access straight away. Their profile, documents, leave and reviews are kept for your records."
            confirmLabel="End membership"
            tone="destructive"
            onConfirm={async () => (await run(() => updateMemberAction(b.id, m.id, { status: "ended" }, m.version), { success: `${m.name} has left the team` })) !== null}
          />
        </div>
      ) : null}
      {editing ? <EditDialog business={b} m={m} onClose={() => setEditing(false)} /> : null}
    </SectionCard>
  );
}

function Onboarding({ business: b, m }: { business: Business; m: BusinessMember }) {
  const { run, pending } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  const items = m.detail!.onboarding;
  const done = items.filter((i) => i.done).length;
  const manage = can(b, "team.manage") && !m.isSelf;
  if (!items.length) return <EmptyState icon={ListChecksIcon} title="No onboarding checklist" description="Customer Portal accounts and owners don’t have one." />;
  return (
    <SectionCard title="Onboarding checklist">
      <div className="mb-4 space-y-1">
        <p className="text-sm text-muted-foreground">
          {done} of {items.length} done{manage ? "" : m.isSelf ? ". Your manager ticks these off with you." : ""}
        </p>
        <Progress value={Math.round((done / items.length) * 100)} aria-label="Onboarding progress" />
      </div>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.id}>
            <Field orientation="horizontal" className="min-h-11 rounded-control border px-3 py-2">
              <Checkbox
                id={i.id}
                checked={i.done}
                disabled={!manage || (pending && busy === i.id)}
                onCheckedChange={async (c) => {
                  setBusy(i.id);
                  await run(() => setOnboardingAction(b.id, m.id, i.id, !!c));
                  setBusy(null);
                }}
              />
              <FieldLabel htmlFor={i.id} className="flex-1 font-normal">
                {i.label}
              </FieldLabel>
              {i.done && i.doneOn ? <span className="text-xs text-muted-foreground">{fmtDate(i.doneOn, "dayMonth")}</span> : null}
            </Field>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function Training({ business: b, m }: { business: Business; m: BusinessMember }) {
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(newKey);
  const [f, setF] = useState({ course: "", dueOn: "" });
  const manage = can(b, "team.manage") && !m.isSelf;
  const columns: DataColumn<TrainingRecord>[] = [
    { id: "course", header: "Course", cell: (t) => <span className="font-medium">{t.course}</span> },
    { id: "due", header: "Due", cell: (t) => (t.completedOn ? `Completed ${fmtDate(t.completedOn, "dayMonth")}` : t.dueOn ? fmtDate(t.dueOn, "long") : "No due date") },
    { id: "status", header: "Status", cell: (t) => <StatusBadge size="sm" {...trainingBadge[t.status]} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (t) =>
        t.status !== "completed" && (manage || m.isSelf) ? (
          <SubmitButton size="sm" variant="outline" pending={pending} onClick={() => run(() => completeTrainingAction(b.id, m.id, t.id), { success: `${t.course} marked complete` })}>
            Mark complete
          </SubmitButton>
        ) : null,
    },
  ];
  return (
    <SectionCard
      title="Training"
      action={
        manage ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <GraduationCapIcon aria-hidden />
            Assign a course
          </Button>
        ) : null
      }
    >
      <DataTable bare columns={columns} rows={m.detail!.training} getRowId={(t) => t.id} caption="Training" empty={<EmptyState icon={GraduationCapIcon} title="No training yet" description={manage ? "Assign courses like health and safety or customer service." : "Courses assigned to you show here."} />} />
      {open ? (
        <ResponsiveDialog
          open
          onOpenChange={setOpen}
          title={`Assign a course to ${m.name}`}
          description="They see it on their dashboard with the due date."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => assignTrainingAction(b.id, m.id, f, key), { success: "Course assigned" });
                if (r) {
                  setOpen(false);
                  setF({ course: "", dueOn: "" });
                  setKey(newKey());
                }
              }}
            >
              Assign
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <TextInput id="t-course" label="Course" value={f.course} onChange={(course) => setF({ ...f, course })} error={errors.course} maxLength={80} placeholder="For example: Chemical handling (COSHH)" />
            <DateInput id="t-due" label="Due by (optional)" value={f.dueOn} onChange={(dueOn) => setF({ ...f, dueOn })} error={errors.dueOn} />
          </div>
        </ResponsiveDialog>
      ) : null}
    </SectionCard>
  );
}

function Documents({ business: b, m, today }: { business: Business; m: BusinessMember; today: string }) {
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [kind, setKind] = useState<MemberDocument["kind"]>("contract");
  const [expiresOn, setExpiresOn] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const [key, setKey] = useState(newKey);
  const uploader = useMemo(() => makeUploader(`biz:${b.id}`, "document"), [b.id]);
  const manage = can(b, "team.manage") && !m.isSelf;
  const soon = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
  const file = files[0];
  const save = async () => {
    if (!file || file.status !== "done" || !file.uploadId) return setLocal(file?.status === "uploading" ? "Wait for the upload to finish." : "Choose a file to upload.");
    const r = await run(() => addDocumentAction(b.id, m.id, { uploadId: file.uploadId!, name: file.name, kind, expiresOn: expiresOn || undefined }, key), { success: "Document uploaded" });
    if (r) {
      setOpen(false);
      setFiles([]);
      setExpiresOn("");
      setKey(newKey());
    }
  };
  const columns: DataColumn<MemberDocument>[] = [
    { id: "name", header: "Document", cell: (d) => (d.url ? <SignedFileLink url={d.url} name={d.name} /> : <span className="font-medium">{d.name}</span>) },
    { id: "kind", header: "Kind", cell: (d) => docKindLabel[d.kind] },
    { id: "uploaded", header: "Uploaded", cell: (d) => fmtDate(d.uploadedOn, "dayMonth"), hideOnMobile: true },
    {
      id: "expires",
      header: "Expires",
      cell: (d) =>
        d.expiresOn ? (
          d.expiresOn < today ? <StatusBadge size="sm" status="expired" label={`Expired ${fmtDate(d.expiresOn, "dayMonth")}`} /> : d.expiresOn <= soon ? <StatusBadge size="sm" status="pending" label={`Expires ${fmtDate(d.expiresOn, "dayMonth")}`} /> : fmtDate(d.expiresOn, "long")
        ) : (
          "No expiry"
        ),
    },
    ...(manage
      ? [
          {
            id: "remove",
            header: <span className="sr-only">Remove</span>,
            align: "end" as const,
            cell: (d: MemberDocument) => (
              <ConfirmDialog
                trigger={
                  <Button size="icon" variant="ghost" aria-label={`Remove ${d.name}`} className="size-11">
                    <Trash2Icon aria-hidden />
                  </Button>
                }
                title={`Remove ${d.name}?`}
                description="It’s removed from this profile. Upload it again if you need it back."
                confirmLabel="Remove"
                tone="destructive"
                onConfirm={async () => (await run(() => removeDocumentAction(b.id, m.id, d.id), { success: "Document removed" })) !== null}
              />
            ),
          },
        ]
      : []),
  ];
  return (
    <SectionCard
      title="Documents"
      action={
        manage || m.isSelf ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <UploadIcon aria-hidden />
            Upload
          </Button>
        ) : null
      }
    >
      <DataTable bare columns={columns} rows={m.detail!.documents} getRowId={(d) => d.id} caption="Documents" empty={<EmptyState icon={FileTextIcon} title="No documents yet" description="Contracts, IDs, visas and certificates, with expiry dates we flag 30 days ahead." />} />
      {open ? (
        <ResponsiveDialog open onOpenChange={setOpen} title={`Upload a document for ${m.isSelf ? "your profile" : m.name}`} description="A PDF, Word document or photo, up to 10 MB." footer={<SubmitButton pending={pending} disabled={file?.status === "uploading"} onClick={save}>Save document</SubmitButton>}>
          <div className="space-y-4">
            <FileDropzone id="d-file" label="Choose a file" accept={DOC_TYPES} maxSizeBytes={10 * 1024 * 1024} maxFiles={1} value={files} onChange={(f) => (setFiles(f), setLocal(null))} uploader={uploader} invalid={Boolean(local || errors.file)} />
            {local || errors.file ? <p className="text-sm text-destructive">{local ?? errors.file}</p> : null}
            <SelectInput id="d-kind" label="Kind of document" value={kind} onChange={(v) => setKind(v as MemberDocument["kind"])} options={Object.entries(docKindLabel).map(([value, label]) => ({ value, label }))} />
            <DateInput id="d-exp" label="Expires on (optional)" value={expiresOn} onChange={setExpiresOn} error={errors.expiresOn} description="We flag it on the dashboard 30 days before." />
          </div>
        </ResponsiveDialog>
      ) : null}
    </SectionCard>
  );
}

function Leave({ business: b, m }: { business: Business; m: BusinessMember }) {
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(newKey);
  const [f, setF] = useState({ kind: "annual", from: "", to: "", note: "" });
  const d = m.detail!;
  const canRequest = (m.isSelf || can(b, "team.manage")) && m.status !== "ended" && m.role !== "customer";
  const approver = can(b, "leave.approve") && !m.isSelf;
  const columns: DataColumn<LeaveRequest>[] = [
    { id: "kind", header: "Kind", cell: (l) => <span className="font-medium">{leaveKindLabel[l.kind]}</span> },
    { id: "dates", header: "Dates", cell: (l) => `${fmtDate(l.from, "dayMonth")}${l.to !== l.from ? ` to ${fmtDate(l.to, "dayMonth")}` : ""} · ${l.days} ${l.days === 1 ? "day" : "days"}` },
    { id: "note", header: "Note", cell: (l) => l.note ?? "—", hideOnMobile: true },
    { id: "status", header: "Status", cell: (l) => <StatusBadge size="sm" {...leaveBadge[l.status]} label={l.decidedBy && l.status !== "pending" ? `${leaveBadge[l.status].label} by ${l.decidedBy}` : undefined} /> },
    ...(approver ? [{ id: "decide", header: <span className="sr-only">Decide</span>, align: "end" as const, cell: (l: LeaveRequest) => (l.status === "pending" ? <LeaveDecisionButtons businessId={b.id} leave={l} /> : null) }] : []),
  ];
  return (
    <div className="space-y-4">
      {m.employment !== "client" ? (
        <SectionCard title="Balance this year">
          <MetaList
            items={[
              { label: "Annual leave", value: d.leaveBalance.annual ? `${d.leaveBalance.annual - d.leaveBalance.usedAnnual} of ${d.leaveBalance.annual} days left` : "Not included (contract)" },
              { label: "Sick leave", value: d.leaveBalance.sick ? `${d.leaveBalance.usedSick} of ${d.leaveBalance.sick} days used` : "Not included (contract)" },
            ]}
          />
        </SectionCard>
      ) : null}
      <SectionCard
        title="Leave"
        action={
          canRequest ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <PlaneIcon aria-hidden />
              {m.isSelf ? "Request leave" : "Record leave"}
            </Button>
          ) : null
        }
      >
        <DataTable bare columns={columns} rows={d.leave} getRowId={(l) => l.id} caption="Leave" empty={<EmptyState icon={PlaneIcon} title="No leave yet" description={m.isSelf ? "Ask for time off here; your manager approves it." : "Leave they ask for shows here."} />} />
      </SectionCard>
      {open ? (
        <ResponsiveDialog
          open
          onOpenChange={setOpen}
          title={m.isSelf ? "Request leave" : `Record leave for ${m.name}`}
          description={m.isSelf ? "Your manager gets the request. Shifts on approved days are removed." : "It waits for approval like any request."}
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => requestLeaveAction(b.id, m.id, { ...f, note: f.note || undefined }, key), { success: "Leave requested" });
                if (r) {
                  setOpen(false);
                  setF({ kind: "annual", from: "", to: "", note: "" });
                  setKey(newKey());
                }
              }}
            >
              Send request
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <SelectInput id="l-kind" label="Kind" value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={Object.entries(leaveKindLabel).map(([value, label]) => ({ value, label }))} error={errors.kind} />
            <div className="grid gap-4 sm:grid-cols-2">
              <DateInput id="l-from" label="First day" value={f.from} onChange={(from) => setF({ ...f, from, to: f.to || from })} error={errors.from} />
              <DateInput id="l-to" label="Last day" value={f.to} onChange={(to) => setF({ ...f, to })} error={errors.to} />
            </div>
            <TextArea id="l-note" label="Note (optional)" value={f.note} onChange={(note) => setF({ ...f, note })} maxLength={300} />
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

function Performance({ business: b, m }: { business: Business; m: BusinessMember }) {
  const { run, pending, errors } = useAdminWrite();
  const [dialog, setDialog] = useState<"review" | "goal" | null>(null);
  const [key, setKey] = useState(newKey);
  const [rv, setRv] = useState({ period: "", rating: "4", summary: "" });
  const [gl, setGl] = useState({ title: "", dueOn: "" });
  const manage = can(b, "performance.manage") && !m.isSelf;
  const d = m.detail!;
  const done = () => (setDialog(null), setKey(newKey()));
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <SectionCard title="Reviews" action={manage ? <Button size="sm" onClick={() => setDialog("review")}><StarIcon aria-hidden />Add review</Button> : null}>
        {d.reviews.length ? (
          <ul className="space-y-3">
            {d.reviews.map((r) => (
              <li key={r.id} className="rounded-card border p-3">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{r.period}</span>
                  <span aria-label={`Rated ${r.rating} out of 5`} className="flex text-primary">
                    {Array.from({ length: 5 }, (_, i) => (
                      <StarIcon key={i} aria-hidden className={i < r.rating ? "size-4 fill-current" : "size-4 text-muted-foreground"} />
                    ))}
                  </span>
                </p>
                <p className="mt-1">{r.summary}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.reviewer} · {fmtDate(r.on, "long")}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={StarIcon} title="No reviews yet" description={manage ? "Add a short review each quarter." : "Reviews from your manager show here."} />
        )}
      </SectionCard>
      <SectionCard title="Goals" action={manage ? <Button size="sm" onClick={() => setDialog("goal")}><TargetIcon aria-hidden />Add goal</Button> : null}>
        {d.goals.length ? (
          <ul className="space-y-4">
            {d.goals.map((g) => (
              <li key={g.id} className="space-y-1">
                <p className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{g.title}</span>
                  <span className="text-sm text-muted-foreground tabular">{g.progress}%</span>
                </p>
                <Progress value={g.progress} aria-label={`${g.title}: ${g.progress}%`} />
                {g.dueOn ? <p className="text-xs text-muted-foreground">By {fmtDate(g.dueOn, "long")}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={TargetIcon} title="No goals yet" description={manage ? "Agree one or two goals with them." : "Goals you agree with your manager show here."} />
        )}
      </SectionCard>
      {dialog === "review" ? (
        <ResponsiveDialog
          open
          onOpenChange={() => setDialog(null)}
          title={`Review ${m.name}`}
          description="They can read it on their profile."
          footer={<SubmitButton pending={pending} onClick={async () => (await run(() => addReviewAction(b.id, m.id, { ...rv, rating: Number(rv.rating) }, key), { success: "Review saved" })) && done()}>Save review</SubmitButton>}
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput id="r-period" label="Period" placeholder="For example: Q4" value={rv.period} onChange={(period) => setRv({ ...rv, period })} error={errors.period} maxLength={40} />
              <SelectInput id="r-rating" label="Rating" value={rv.rating} onChange={(rating) => setRv({ ...rv, rating })} options={["5", "4", "3", "2", "1"].map((v) => ({ value: v, label: `${v} of 5` }))} error={errors.rating} />
            </div>
            <TextArea id="r-summary" label="Summary" value={rv.summary} onChange={(summary) => setRv({ ...rv, summary })} error={errors.summary} maxLength={600} rows={4} />
          </div>
        </ResponsiveDialog>
      ) : dialog === "goal" ? (
        <ResponsiveDialog
          open
          onOpenChange={() => setDialog(null)}
          title={`Add a goal for ${m.name}`}
          description="Progress starts at 0%."
          footer={<SubmitButton pending={pending} onClick={async () => (await run(() => addGoalAction(b.id, m.id, gl, key), { success: "Goal added" })) && done()}>Add goal</SubmitButton>}
        >
          <div className="space-y-4">
            <TextInput id="g-title" label="Goal" value={gl.title} onChange={(title) => setGl({ ...gl, title })} error={errors.title} maxLength={120} />
            <DateInput id="g-due" label="By (optional)" value={gl.dueOn} onChange={(dueOn) => setGl({ ...gl, dueOn })} error={errors.dueOn} />
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

export function MemberProfile({ business: b, member: m, tab, today }: { business: Business; member: BusinessMember; tab: ProfileTab; today: string }) {
  const base = `/business/${b.slug}/team/${m.id}`;
  const d = m.detail;
  const tabs = [
    { id: "profile", label: "Profile", href: base },
    ...(d && m.role !== "customer"
      ? [
          { id: "onboarding", label: "Onboarding", href: `${base}?tab=onboarding`, count: d.onboarding.filter((i) => !i.done).length || undefined },
          { id: "training", label: "Training", href: `${base}?tab=training`, count: d.training.filter((t) => t.status !== "completed").length || undefined },
          { id: "documents", label: "Documents", href: `${base}?tab=documents`, count: d.documents.length },
          { id: "leave", label: "Leave", href: `${base}?tab=leave` },
          { id: "performance", label: "Performance", href: `${base}?tab=performance` },
        ]
      : []),
  ];
  const active = tabs.some((t) => t.id === tab) ? tab : "profile";
  return (
    <div className="space-y-4">
      <PageHeader title={m.name} description={m.jobTitle} breadcrumbs={[{ label: "Team", href: `/business/${b.slug}/team` }]} />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge {...memberStatusBadge[m.status]} />
        {m.isSelf ? <Badge variant="outline">You</Badge> : null}
      </div>
      <NavTabs label={`${m.name}’s profile`} active={active} tabs={tabs} />
      {active === "onboarding" && d ? (
        <Onboarding business={b} m={m} />
      ) : active === "training" && d ? (
        <Training business={b} m={m} />
      ) : active === "documents" && d ? (
        <Documents business={b} m={m} today={today} />
      ) : active === "leave" && d ? (
        <Leave business={b} m={m} />
      ) : active === "performance" && d ? (
        <Performance business={b} m={m} />
      ) : (
        <div className="space-y-4">
          <ProfileCard business={b} m={m} />
          {!d && !m.isSelf ? <p className="text-sm text-muted-foreground">Onboarding, training, documents, leave and reviews are private to {m.name.split(" ")[0]} and the people who manage them.</p> : null}
          {m.isSelf && can(b, "team.view") ? null : m.isSelf ? (
            <ButtonLink href={`/business/${b.slug}`} variant="outline">
              Back to my day
            </ButtonLink>
          ) : null}
        </div>
      )}
    </div>
  );
}
