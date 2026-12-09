"use client";

import { FileSpreadsheetIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StepperHeader } from "@/components/shared/data/StepperHeader";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ImportJob, ImportMode, ImportRow, ImportRowKind, Page } from "@/lib/api/domains/admin/types";
import { makeUploader } from "@/lib/uploads/upload";
import { adminAction } from "../actions";
import { useAdminWrite } from "./kit";

const steps = [
  { id: "upload", label: "Upload" },
  { id: "preview", label: "Check the preview" },
  { id: "done", label: "Import" },
];
const jobStatus: Record<ImportJob["status"], { s: "pending" | "in_progress" | "completed" | "rejected" | "cancelled" | "expired" | "approved"; l: string }> = {
  validating: { s: "in_progress", l: "Checking" },
  ready: { s: "pending", l: "Ready to import" },
  failed: { s: "rejected", l: "Failed" },
  committing: { s: "in_progress", l: "Importing" },
  committed: { s: "completed", l: "Imported" },
  cancelled: { s: "cancelled", l: "Cancelled" },
  expired: { s: "expired", l: "Expired" },
};
const kindBadge = { ok: { s: "approved", l: "Ready" }, warning: { s: "pending", l: "Warning" }, error: { s: "rejected", l: "Error" }, duplicate: { s: "closed", l: "Duplicate" } } as const;

export function ImportScreen({ campId, base, timeZone, history, job: initialJob, rows: initialRows, filter }: { campId: string; base: string; timeZone: string; history: ImportJob[]; job: ImportJob | null; rows: Page<ImportRow> | null; filter: ImportRowKind | "all" }) {
  const router = useRouter();
  const path = `${base}/admin/residents/import`;
  const { run, pending, online } = useAdminWrite();
  const [uploader] = useState(() => makeUploader(campId, "resident_import"));
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [mode, setMode] = useState<ImportMode>("add_only");
  const [job, setJob] = useState(initialJob);
  const [skipErrors, setSkipErrors] = useState(true);
  const [sendInvites, setSendInvites] = useState(false);
  const busy = job?.status === "validating" || job?.status === "committing";

  const [seen, setSeen] = useState(initialJob);
  if (seen !== initialJob) {
    setSeen(initialJob);
    setJob(initialJob);
  }
  // Poll while the server checks or imports the file, then reload the rows.
  useEffect(() => {
    if (!busy || !job) return;
    const t = setInterval(async () => {
      const r = await adminAction("residentImport", campId, job.id);
      if (r.ok) {
        setJob(r.data);
        if (r.data.status !== job.status) router.refresh();
      }
    }, 1500);
    return () => clearInterval(t);
  }, [busy, job, campId, router]);

  const start = async () => {
    const f = files.find((x) => x.status === "done");
    if (!f?.uploadId) return;
    const j = await run(() => adminAction("startResidentImport", campId, { uploadId: f.uploadId!, fileName: f.name, mode }), { refresh: false });
    if (j) router.push(`${path}?job=${j.id}`);
  };

  const step = !job ? 0 : job.status === "committed" ? 2 : 1;
  const rowCols: DataColumn<ImportRow>[] = [
    { id: "row", header: "Row", align: "end", cell: (r) => <span className="tabular">{r.row}</span> },
    { id: "house", header: "House", cell: (r) => r.house || "—" },
    { id: "name", header: "Name", cell: (r) => r.name || "—" },
    { id: "email", header: "Email", hideOnMobile: true, cell: (r) => r.email || "—" },
    { id: "action", header: "Action", hideOnMobile: true, cell: (r) => ({ create: "Add", update: "Update", skip: "Skip" })[r.action] },
    { id: "kind", header: "Check", cell: (r) => <StatusBadge status={kindBadge[r.kind].s} label={kindBadge[r.kind].l} size="sm" /> },
    { id: "issues", header: "Issues", cell: (r) => (r.issues.length ? r.issues.map((i) => `${i.column}: ${i.message}`).join(" ") : "—") },
  ];

  return (
    <div className="space-y-6">
      <StepperHeader steps={steps} current={step} />

      {!job ? (
        <SectionCard title="Upload a CSV">
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              One row per adult: house, first name, last name, email, phone. Children aren’t imported.{" "}
              <a className="font-medium underline" href="/mock/admin/residents-template.csv" download>
                Download the template
              </a>{" "}
              or a{" "}
              <a className="font-medium underline" href="/mock/admin/residents-sample.csv" download>
                sample file
              </a>
              .
            </p>
            <FileDropzone accept={[".csv", "text/csv"]} maxSizeBytes={5 * 1024 * 1024} maxFiles={1} value={files} onChange={setFiles} uploader={uploader} label="Residents CSV" description="CSV, up to 5 MB." />
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Existing residents</legend>
              <RadioGroup value={mode} onValueChange={(v) => setMode(v as ImportMode)}>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="mode-add" value="add_only" />
                  <Label htmlFor="mode-add" className="font-normal">Only add new people (skip anyone already here)</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="mode-update" value="add_update" />
                  <Label htmlFor="mode-update" className="font-normal">Add new people and update existing details</Label>
                </div>
              </RadioGroup>
            </fieldset>
            <Button onClick={start} disabled={!online || pending || !files.some((f) => f.status === "done")} aria-busy={pending}>
              Check the file
            </Button>
          </div>
        </SectionCard>
      ) : (
        <SectionCard title={job.fileName} action={<StatusBadge status={jobStatus[job.status].s} label={jobStatus[job.status].l} size="sm" />}>
          <div className="space-y-4">
            {busy ? (
              <div className="space-y-2" aria-live="polite">
                <p className="text-sm">{job.status === "validating" ? "Checking every row…" : "Importing…"}</p>
                <Progress value={job.progress} aria-label="Progress" />
              </div>
            ) : null}
            {job.status === "failed" ? (
              <Alert variant="destructive">
                <AlertTitle>We couldn’t read this file</AlertTitle>
                <AlertDescription>Check it’s a CSV with the template’s columns, then upload it again.</AlertDescription>
              </Alert>
            ) : null}
            {job.status === "expired" ? (
              <Alert>
                <AlertTitle>This preview expired</AlertTitle>
                <AlertDescription>Previews last 24 hours. Upload the file again to check it.</AlertDescription>
              </Alert>
            ) : null}
            {job.status !== "failed" ? (
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Rows", job.counts.rows],
                  ["Ready", job.counts.ready],
                  ["Warnings", job.counts.warnings],
                  ["Errors", job.counts.errors],
                  ["Duplicates", job.counts.duplicates],
                  ["New households", job.counts.newHouseholds],
                  ["New residents", job.counts.newResidents],
                  ["Updates", job.counts.updates],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-card border bg-card p-3">
                    <dt className="text-[13px] text-muted-foreground">{l}</dt>
                    <dd className="font-heading text-xl font-semibold tabular">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {job.status === "committed" && job.result ? (
              <Alert>
                <AlertTitle>Import finished</AlertTitle>
                <AlertDescription>
                  Added {job.result.households} households and {job.result.residents} residents, updated {job.result.updated}, skipped {job.result.skipped}. The headcount is up to date.
                </AlertDescription>
              </Alert>
            ) : null}
            {job.status === "ready" ? (
              <div className="space-y-3 rounded-card border p-3">
                {job.counts.errors ? (
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="skip-err">Skip the {job.counts.errors} rows with errors</Label>
                    <Switch id="skip-err" checked={skipErrors} onCheckedChange={setSkipErrors} />
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="send-inv">Send invitations to new residents</Label>
                  <Switch id="send-inv" checked={sendInvites} onCheckedChange={setSendInvites} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <ConfirmDialog
                    trigger={<Button disabled={!online || pending || (!!job.counts.errors && !skipErrors)}>Import {job.counts.ready + job.counts.warnings} rows</Button>}
                    title="Import these residents?"
                    description={`${job.counts.newResidents} new residents and ${job.counts.newHouseholds} new households.${sendInvites ? " They'll get an invitation." : ""} This can't be undone in one step.`}
                    confirmLabel="Import"
                    onConfirm={async () => {
                      const r = await run(() => adminAction("commitResidentImport", campId, job.id, { skipErrors, sendInvites }, job.version), { refresh: false });
                      if (r) setJob(r);
                      return !!r;
                    }}
                  />
                  <Button variant="outline" disabled={!online || pending} onClick={async () => { if (await run(() => adminAction("cancelResidentImport", campId, job.id), { success: "Import cancelled", refresh: false })) router.push(path); }}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : null}
            {!busy && job.status !== "ready" ? (
              <ButtonLink href={path} variant="outline">
                Start another import
              </ButtonLink>
            ) : null}
          </div>
        </SectionCard>
      )}

      {job && initialRows && job.status !== "failed" ? (
        <section className="space-y-3">
          <h2 className="text-base">Rows</h2>
          <Tabs value={filter} onValueChange={(v) => router.push(`${path}?job=${job.id}${v === "all" ? "" : `&filter=${v}`}`)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="error">Errors</TabsTrigger>
              <TabsTrigger value="warning">Warnings</TabsTrigger>
              <TabsTrigger value="duplicate">Duplicates</TabsTrigger>
            </TabsList>
          </Tabs>
          <DataTable
            caption="Import rows"
            columns={rowCols}
            rows={initialRows.items}
            getRowId={(r) => String(r.row)}
            page={initialRows.page}
            pageSize={initialRows.pageSize}
            total={initialRows.total}
            basePath={path}
            mobileRow={(r) => (
              <div className="space-y-1">
                <p className="font-medium">
                  Row {r.row}: {r.name || "No name"}
                </p>
                <StatusBadge status={kindBadge[r.kind].s} label={kindBadge[r.kind].l} size="sm" />
                {r.issues.length ? <p className="text-[13px] text-muted-foreground">{r.issues.map((i) => i.message).join(" ")}</p> : null}
              </div>
            )}
            empty={<EmptyState icon={FileSpreadsheetIcon} title="No rows here" description="Nothing in this file matches this filter." />}
          />
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-base">Earlier imports</h2>
        {history.length ? (
          <ul className="divide-y rounded-card border bg-card">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium">{h.fileName}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    <DateText value={h.createdAt} format="datetime" timeZone={timeZone} /> · {h.counts.rows} rows
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={jobStatus[h.status].s} label={jobStatus[h.status].l} size="sm" />
                  {h.status === "ready" || h.status === "validating" || h.status === "committing" ? (
                    <ButtonLink href={`${path}?job=${h.id}`} size="sm" variant="outline">
                      Open
                    </ButtonLink>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No imports yet.</p>
        )}
      </section>
    </div>
  );
}
