"use client";

import { DataTable } from "@/components/shared/data/DataTable";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileTextIcon, FolderIcon, FolderLockIcon, FolderPlusIcon, MoreVerticalIcon, UploadIcon, WifiOffIcon } from "lucide-react";
import { TextField } from "@/components/forms/fields";
import { formatBytes } from "@/components/forms/file-validation";
import { DateText } from "@/components/shared/display/DateText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { CommitteeDocuments, DocFile, DocFolder } from "@/lib/api/domains/meetings/types";
import { useOnline } from "@/hooks/use-online";
import { createFolderAction, deleteDocumentAction, uploadDocumentAction } from "../actions";
import { folderSchema } from "../schemas";
import { FileTypeIcon, FolderBreadcrumb, UploadFilesDialog } from "@/features/documents/components/LibraryParts";
import { DialogShell, Unmapped, useDialogForm } from "./common";
import { useSignedOpen } from "@/features/security/components/SecurityScreens";

type Ctx = { campId: string; committeeId: string; timeZone: string; documentsHref: string; meetingsHref: string };

type Row = { kind: "folder"; folder: DocFolder } | { kind: "file"; file: DocFile };

/** COM-12 Committee documents: the committee's folder tree, with an "Approved minutes" folder linking to COM-09. */
export function Documents({ ctx, data }: { ctx: Ctx; data: CommitteeDocuments }) {
  const router = useRouter();
  const online = useOnline();
  const [dialog, setDialog] = useState<"upload" | "folder" | null>(null);
  const [versionOf, setVersionOf] = useState<DocFile | null>(null);
  const openSigned = useSignedOpen();
  const share = async (f: DocFile) => {
    // Members-only link: the library checks committee access when it opens, so sharing never widens access.
    const url = `${window.location.origin}${ctx.documentsHref}?folder=${encodeURIComponent(f.folderId)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.add({ title: "Link copied", description: "Only committee members can open it.", type: "success" });
    } catch {
      toast.add({ title: "Couldn't copy the link", description: url, type: "error" });
    }
  };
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
        {r.file.meetingId ? <FileTextIcon aria-hidden className="size-4 text-muted-foreground" /> : <FileTypeIcon contentType={r.file.contentType} />}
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
          <DropdownMenuItem onClick={() => openSigned(f.url)}>View</DropdownMenuItem>
          <DropdownMenuItem onClick={() => openSigned(f.url)}>Download</DropdownMenuItem>
          <DropdownMenuItem onClick={() => void share(f)}>Share link</DropdownMenuItem>
          {canWrite ? <DropdownMenuItem onClick={() => setVersionOf(f)}>Upload new version (now v{f.currentVersion})</DropdownMenuItem> : null}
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
      <FolderBreadcrumb path={data.path} hrefFor={folderHref} />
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
        <DataTable
          columns={[
            { id: "name", header: "Name", cell: (r: Row) => nameCell(r) },
            {
              id: "version",
              header: "Version",
              align: "end",
              hideOnMobile: true,
              cell: (r: Row) => (
                <span className="tabular">
                  {r.kind === "folder" ? `${r.folder.documentCount} items` : `v${r.file.currentVersion}${r.file.meetingId ? "" : `, ${formatBytes(r.file.size)}`}`}
                </span>
              ),
            },
            {
              id: "updated",
              header: "Updated",
              cell: (r: Row) => <DateText value={r.kind === "folder" ? r.folder.updatedAt : r.file.updatedAt} format="date" timeZone={ctx.timeZone} />,
            },
            { id: "by", header: "Updated by", hideOnMobile: true, cell: (r: Row) => (r.kind === "file" ? r.file.updatedBy.name : "") },
            {
              id: "actions",
              header: <span className="sr-only">Actions</span>,
              align: "end",
              hideOnMobile: true,
              cell: (r: Row) =>
                r.kind === "file" ? (
                  <span className="inline-flex items-center">
                    {deleteButton(r.file)}
                    {menu(r.file)}
                  </span>
                ) : null,
            },
          ]}
          rows={rows}
          getRowId={(r) => (r.kind === "folder" ? r.folder.id : r.file.id)}
          caption="Documents"
          mobileRow={(r) => (
            <>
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
            </>
          )}
        />
      )}

      {dialog === "upload" ? <UploadDialog ctx={ctx} folder={data.folder} onClose={() => setDialog(null)} /> : null}
      {versionOf ? <UploadDialog ctx={ctx} folder={data.folder} replace={versionOf} onClose={() => setVersionOf(null)} /> : null}
      {dialog === "folder" ? <FolderDialog ctx={ctx} parent={data.folder} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

/** Uploads files to a folder, or (with `replace`) one file saved as the next version of an existing document. */
function UploadDialog({ ctx, folder, replace, onClose }: { ctx: Ctx; folder: DocFolder; replace?: DocFile; onClose: () => void }) {
  const router = useRouter();
  return (
    <UploadFilesDialog
      campId={ctx.campId}
      title={replace ? `Upload a new version of ${replace.name}` : `Upload files to ${folder.name}`}
      description={replace ? `It becomes version ${replace.currentVersion + 1}. Earlier versions are kept.` : "A file with the same name is saved as a new version."}
      maxFiles={replace ? 1 : 10}
      submitLabel={(n) => (replace ? "Upload new version" : n === 1 ? "Upload file" : `Upload ${n} files`)}
      save={async (f, name) => {
        const res = await uploadDocumentAction(ctx.campId, ctx.committeeId, { folderId: folder.id, uploadId: f.uploadId!, name: replace?.name ?? name, contentType: f.type, size: f.size });
        return res.ok ? { ok: true } : { ok: false, message: res.problem.errors?.[0]?.message ?? res.problem.detail ?? "Not saved. Try again." };
      }}
      onDone={(n) => {
        toast.add({ title: replace ? `Version ${replace.currentVersion + 1} saved` : n === 1 ? "File uploaded" : `${n} files uploaded`, type: "success" });
        router.refresh();
        onClose();
      }}
      onClose={onClose}
    />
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
