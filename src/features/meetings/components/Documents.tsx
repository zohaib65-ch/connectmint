"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { FileIcon, FileTextIcon, FolderIcon, FolderLockIcon, FolderPlusIcon, MoreVerticalIcon, UploadIcon, WifiOffIcon } from "lucide-react";
import { TextField } from "@/components/forms/fields";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { formatBytes } from "@/components/forms/file-validation";
import { DateText } from "@/components/shared/display/DateText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import type { CommitteeDocuments, DocFile, DocFolder } from "@/lib/api/domains/meetings/types";
import { makeUploader } from "@/lib/uploads/upload";
import { useOnline } from "@/hooks/use-online";
import { createFolderAction, deleteDocumentAction, uploadDocumentAction } from "../actions";
import { folderSchema } from "../schemas";
import { DialogShell, Unmapped, useDialogForm } from "./common";

type Ctx = { campId: string; committeeId: string; timeZone: string; documentsHref: string; meetingsHref: string };

// The upload service accepts PDF and images up to 15 MB (POST /uploads rules).
const ACCEPT = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 15 * 1024 * 1024;

type Row = { kind: "folder"; folder: DocFolder } | { kind: "file"; file: DocFile };

/** COM-12 Committee documents: the committee's folder tree, with an "Approved minutes" folder linking to COM-09. */
export function Documents({ ctx, data }: { ctx: Ctx; data: CommitteeDocuments }) {
  const router = useRouter();
  const online = useOnline();
  const [dialog, setDialog] = useState<"upload" | "folder" | null>(null);
  const inMinutes = data.folder.id === data.minutesFolderId;
  const canWrite = data.canManage && !inMinutes;
  const rows: Row[] = [...data.folders.map((f) => ({ kind: "folder" as const, folder: f })), ...data.files.map((f) => ({ kind: "file" as const, file: f }))];
  const folderHref = (id: string) => (id === data.rootFolderId ? ctx.documentsHref : `${ctx.documentsHref}?folder=${encodeURIComponent(id)}`);
  const fileHref = (f: DocFile) => (f.meetingId ? `${ctx.meetingsHref}/${f.meetingId}?tab=minutes` : f.url);

  if (!online)
    return (
      <>
        <OfflineBanner />
        <EmptyState icon={WifiOffIcon} title="Documents need a connection" description="You're offline. Connect to open committee files." />
      </>
    );

  const remove = async (f: DocFile) => {
    const res = await deleteDocumentAction(ctx.campId, ctx.committeeId, f.id);
    if (res.ok) toast.add({ title: "File deleted", type: "success" });
    else toast.add({ title: "File not deleted", description: res.problem.detail, type: "error" });
    router.refresh();
  };

  const nameCell = (r: Row) =>
    r.kind === "folder" ? (
      <Link href={folderHref(r.folder.id)} className="flex min-h-11 items-center gap-2 font-medium hover:underline">
        {r.folder.readOnly ? <FolderLockIcon aria-hidden className="size-4 text-muted-foreground" /> : <FolderIcon aria-hidden className="size-4 text-muted-foreground" />}
        {r.folder.name}
      </Link>
    ) : (
      <a
        href={fileHref(r.file)}
        target={r.file.meetingId ? undefined : "_blank"}
        rel="noreferrer"
        className="flex min-h-11 items-center gap-2 font-medium hover:underline"
      >
        {r.file.meetingId ? <FileTextIcon aria-hidden className="size-4 text-muted-foreground" /> : <FileIcon aria-hidden className="size-4 text-muted-foreground" />}
        <span className="break-all">{r.file.name}</span>
      </a>
    );

  const menu = (f: DocFile) =>
    f.meetingId ? null : (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${f.name}`} />}>
          <MoreVerticalIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem render={<a href={f.url} target="_blank" rel="noreferrer" />}>View</DropdownMenuItem>
          <DropdownMenuItem render={<a href={f.url} download={f.name} />}>Download</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );

  const deleteButton = (f: DocFile) =>
    canWrite && !f.meetingId ? (
      <ConfirmDialog
        trigger={
          <Button variant="ghost" className="h-11 text-destructive">
            Delete
          </Button>
        }
        title={`Delete ${f.name}?`}
        description="It's removed from the committee library for everyone, including earlier versions."
        confirmLabel="Delete file"
        tone="destructive"
        onConfirm={() => remove(f)}
      />
    ) : null;

  return (
    <div className="flex flex-col gap-4">
      <OfflineBanner />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h2 className="font-heading text-xl">Documents</h2>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11" onClick={() => setDialog("folder")}>
              <FolderPlusIcon aria-hidden />
              New folder
            </Button>
            <Button className="h-11" onClick={() => setDialog("upload")}>
              <UploadIcon aria-hidden />
              Upload files
            </Button>
          </div>
        ) : null}
      </div>
      <Breadcrumb>
        <BreadcrumbList>
          {data.path.map((p, i) => (
            <BreadcrumbItem key={p.id}>
              {i < data.path.length - 1 ? (
                <>
                  <BreadcrumbLink render={<Link href={folderHref(p.id)} />}>{p.name}</BreadcrumbLink>
                  <BreadcrumbSeparator />
                </>
              ) : (
                <BreadcrumbPage>{p.name}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      {inMinutes ? <p className="text-sm text-muted-foreground">Approved minutes are added here automatically. Open one to see the meeting.</p> : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={FolderIcon}
          title={inMinutes ? "Approved minutes show here" : "Committee documents show here"}
          description={inMinutes ? "No minutes have been approved yet." : data.canManage ? "No files have been added yet." : "No files have been added yet. Ask the chair to share documents here."}
          action={
            canWrite ? (
              <Button className="h-11" onClick={() => setDialog("upload")}>
                <UploadIcon aria-hidden />
                Upload files
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="flex flex-col divide-y rounded-card border bg-card md:hidden shadow-card">
            {rows.map((r) => (
              <li key={r.kind === "folder" ? r.folder.id : r.file.id} className="flex items-center gap-2 px-3 py-1">
                <span className="min-w-0 flex-1">
                  {nameCell(r)}
                  <span className="block pb-2 text-xs text-muted-foreground">
                    Updated <DateText value={r.kind === "folder" ? r.folder.updatedAt : r.file.updatedAt} format="date" timeZone={ctx.timeZone} />
                  </span>
                </span>
                {r.kind === "file" ? (
                  <>
                    {deleteButton(r.file)}
                    {menu(r.file)}
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          <ScrollArea className="hidden rounded-card border bg-card md:block shadow-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Version</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead>Updated by</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.kind === "folder" ? r.folder.id : r.file.id}>
                    <TableCell>{nameCell(r)}</TableCell>
                    <TableCell className="text-right tabular">
                      {r.kind === "folder" ? `${r.folder.documentCount} items` : `v${r.file.currentVersion}${r.file.meetingId ? "" : `, ${formatBytes(r.file.size)}`}`}
                    </TableCell>
                    <TableCell>
                      <DateText value={r.kind === "folder" ? r.folder.updatedAt : r.file.updatedAt} format="date" timeZone={ctx.timeZone} />
                    </TableCell>
                    <TableCell>{r.kind === "file" ? r.file.updatedBy.name : ""}</TableCell>
                    <TableCell className="text-right">
                      {r.kind === "file" ? (
                        <span className="inline-flex items-center">
                          {deleteButton(r.file)}
                          {menu(r.file)}
                        </span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </>
      )}

      {dialog === "upload" ? <UploadDialog ctx={ctx} folder={data.folder} onClose={() => setDialog(null)} /> : null}
      {dialog === "folder" ? <FolderDialog ctx={ctx} parent={data.folder} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

function UploadDialog({ ctx, folder, onClose }: { ctx: Ctx; folder: DocFolder; onClose: () => void }) {
  const router = useRouter();
  const online = useOnline();
  const uploader = useMemo(() => makeUploader(ctx.campId, "document"), [ctx.campId]);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const formId = "committee-upload";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.some((f) => f.status === "uploading")) return setAlert("Wait for the files to finish uploading.");
    const ready = files.filter((f) => f.status === "done" && f.uploadId);
    if (!ready.length) return setAlert("Choose at least one file to upload.");
    setPending(true);
    const failures: string[] = [];
    for (const f of ready) {
      const res = await uploadDocumentAction(ctx.campId, ctx.committeeId, { folderId: folder.id, uploadId: f.uploadId!, name: f.name, contentType: f.type, size: f.size });
      if (!res.ok) failures.push(`${f.name}: ${res.problem.errors?.[0]?.message ?? res.problem.detail ?? "not saved"}`);
    }
    setPending(false);
    router.refresh();
    if (failures.length) {
      setAlert(failures.join(" "));
      return;
    }
    toast.add({ title: "Files uploaded", type: "success" });
    onClose();
  };
  return (
    <DialogShell title={`Upload files to ${folder.name}`} description="A file with the same name is saved as a new version." onClose={onClose} formId={formId} pending={pending} submitLabel="Upload files">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FileDropzone
          id="committee-files"
          label="Choose files"
          description="PDF, JPG, PNG or WebP, up to 15 MB each."
          accept={ACCEPT}
          maxSizeBytes={MAX_BYTES}
          maxFiles={10}
          value={files}
          onChange={setFiles}
          uploader={uploader}
        />
        {!online ? <p className="text-sm text-muted-foreground">You&apos;re offline. Connect to upload.</p> : null}
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

function FolderDialog({ ctx, parent, onClose }: { ctx: Ctx; parent: DocFolder; onClose: () => void }) {
  const router = useRouter();
  const { formId, form, alert, fail, c } = useDialogForm(folderSchema, { name: "" });
  const submit = form.handleSubmit(async (v) => {
    const res = await createFolderAction(ctx.campId, ctx.committeeId, { parentId: parent.id, name: (v as { name: string }).name.trim() });
    if (res.ok) {
      toast.add({ title: "Folder created", type: "success" });
      onClose();
      router.refresh();
    } else fail(res.problem);
  });
  return (
    <DialogShell title={`New folder in ${parent.name}`} onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Create folder">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="name" control={c} label="Folder name" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
