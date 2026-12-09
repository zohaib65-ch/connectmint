"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FolderIcon, FolderPlusIcon, MoreVerticalIcon, UploadIcon } from "lucide-react";
import { z } from "zod";
import { TextField } from "@/components/forms/fields";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { Pager } from "@/components/shared/data/Pager";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ItemGroup } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { PlainSelect } from "@/features/bus/components/BusClient";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import type { DocumentSummary, Folder, FolderSummary } from "@/lib/api/domains/documents/types";
import { DialogShell, FocusRefresh, OnlineOnlyPage, Unmapped, newKey, openFile, problemText, useAction, useDialogForm } from "../../common/client";
import { archiveDocumentAction, archiveFolderAction, createDocumentAction, downloadDocumentAction, folderAccessAction, newVersionAction, renameFolderAction, setFolderAccessAction } from "../actions";
import { levelYou, sortOptions, typeOptions } from "../labels";
import { AccessDialog, NewFolderDialog } from "./AccessDialogs";
import { DocumentItem, documentColumns } from "./DocumentLibrary";
import { FolderBreadcrumb, UploadFilesDialog, type SaveOutcome } from "./LibraryParts";

type Ctx = { campId: string; base: string; timeZone: string };
type Dialog = null | "upload" | "folder" | "access" | "rename" | "archive" | { version: DocumentSummary } | { archiveDoc: DocumentSummary };

/** DOC-02: subfolders and documents, uploads, new folder, access, rename, archive and restore. */
export function FolderView({
  ctx,
  folder: f,
  contents,
  parentName,
  query,
}: {
  ctx: Ctx;
  folder: Folder;
  contents: { folders: FolderSummary[]; items: DocumentSummary[]; total: number };
  parentName: string;
  query: { page: number; pageSize: number; filtered: boolean; sort: string };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { exec } = useAction();
  const [dialog, setDialog] = useState<Dialog>(null);
  const archived = f.status === "archived";
  const folderHref = (id: string) => `${ctx.base}/documents/folders/${id}`;
  const docHref = (id: string) => `${ctx.base}/documents/files/${id}`;
  const path = [{ id: "root", name: "Documents" }, ...f.path];
  const crumbHref = (id: string) => (id === "root" ? `${ctx.base}/documents` : folderHref(id));

  const download = (d: DocumentSummary) =>
    exec("dl", () => downloadDocumentAction({ campId: ctx.campId, documentId: d.id }), { refresh: false, onOk: (r) => openFile(r.url), onProblem: () => (toast.add({ title: `We couldn't download ${d.name}. Try again.`, type: "error" }), true) });

  const rowMenu = (d: DocumentSummary) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${d.name}`} />}>
        <MoreVerticalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem render={<Link href={docHref(d.id)} />}>Open</DropdownMenuItem>
        <DropdownMenuItem onClick={() => void download(d)}>Download</DropdownMenuItem>
        {f.permissions.canUpload && d.status !== "archived" ? <DropdownMenuItem onClick={() => setDialog({ version: d })}>Upload new version</DropdownMenuItem> : null}
        {f.permissions.canArchive && d.status !== "archived" ? (
          <DropdownMenuItem variant="destructive" onClick={() => setDialog({ archiveDoc: d })}>
            Archive
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const columns: DataColumn<DocumentSummary>[] = [...documentColumns(ctx.base, ctx.timeZone), { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: rowMenu }];

  const saveFile = (file: { uploadId?: string }, name: string, allowDuplicate = false): Promise<SaveOutcome> =>
    createDocumentAction({ campId: ctx.campId, key: newKey(), folderId: f.id, uploadId: file.uploadId!, name, allowDuplicate }).then((r): SaveOutcome => {
      if (r.ok) return { ok: true };
      const p = r.problem;
      if (p.code === "duplicate_file") return { ok: false, message: p.detail ?? "This file matches one already in the library.", actions: [{ label: "Upload anyway", run: () => saveFile(file, name, true) }] };
      if (p.code === "name_taken") {
        const cur = p.current as { documentId?: string; canEdit?: boolean } | undefined;
        return {
          ok: false,
          message: `${p.detail ?? "A document with this name is already in this folder."} Rename it above and upload again${cur?.canEdit ? ", or save it as a new version" : ""}.`,
          actions: cur?.canEdit && cur.documentId
            ? [{ label: "Upload as new version", run: () => newVersionAction({ campId: ctx.campId, documentId: cur.documentId!, key: newKey(), uploadId: file.uploadId!, note: "Uploaded from the folder" }).then(async (v): Promise<SaveOutcome> => (v.ok ? { ok: true } : { ok: false, message: problemText(v.problem) })) }]
            : undefined,
        };
      }
      return { ok: false, message: p.errors?.[0]?.message ?? p.detail ?? problemText(p) };
    });

  const emptyAction = f.permissions.canUpload ? (
    <Button onClick={() => setDialog("upload")}>
      <UploadIcon aria-hidden />
      Upload files
    </Button>
  ) : undefined;

  return (
    <OnlineOnlyPage title="This folder needs a connection" description="You're offline. Connect to open this folder.">
      <div className="flex w-full flex-col gap-4">
        <FocusRefresh />
        <OfflineBanner />
        <FolderBreadcrumb path={path} hrefFor={crumbHref} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge status="active" label={levelYou[f.myLevel]} size="sm" />
          <span className="text-muted-foreground">{f.accessSummary}</span>
        </div>
        {archived ? (
          <Alert>
            <AlertDescription>This folder is archived. Files are read-only.</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {f.myLevel !== "view" ? (
            <Button onClick={() => setDialog("upload")} disabled={!f.permissions.canUpload} className="min-h-11">
              <UploadIcon aria-hidden />
              Upload files
            </Button>
          ) : null}
          {f.permissions.canCreateFolder ? (
            <Button variant="outline" onClick={() => setDialog("folder")} className="min-h-11">
              <FolderPlusIcon aria-hidden />
              New folder
            </Button>
          ) : null}
          {f.myLevel === "manage" ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" className="min-h-11" />}>More</DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setDialog("access")}>Manage access</DropdownMenuItem>
                {!archived ? <DropdownMenuItem onClick={() => setDialog("rename")}>Rename folder</DropdownMenuItem> : null}
                {archived ? (
                  <DropdownMenuItem onClick={() => void exec("restore", () => archiveFolderAction({ campId: ctx.campId, folderId: f.id, version: f.version, restore: true }), { success: "Folder restored" })}>Restore folder</DropdownMenuItem>
                ) : (
                  <DropdownMenuItem variant="destructive" onClick={() => setDialog("archive")}>
                    Archive folder
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {archived && f.myLevel !== "view" ? <p className="w-full text-[13px] text-muted-foreground">This folder is archived. Restore it to upload.</p> : null}
        </div>
        <DirectorySearch placeholder={`Search in ${f.name}`} label="Search in this folder">
          <FilterSheet keys={["sort", "type", ...(f.myLevel === "manage" ? ["status"] : [])]} title="Sort and filter">
            {(d, set) => (
              <>
                <PlainSelect id="ff-sort" label="Sort by" value={d.sort ?? ""} onChange={(v) => set("sort", v)} options={sortOptions} placeholder="Name" />
                <PlainSelect id="ff-type" label="Type" value={d.type ?? ""} onChange={(v) => set("type", v)} options={typeOptions} placeholder="Any type" />
                {f.myLevel === "manage" ? (
                  <PlainSelect id="ff-status" label="Status" value={d.status ?? ""} onChange={(v) => set("status", v)} options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }]} placeholder="Active" />
                ) : null}
              </>
            )}
          </FilterSheet>
        </DirectorySearch>

        {contents.folders.length ? (
          <ItemGroup className="gap-2">
            {contents.folders.map((x) => (
              <Link key={x.id} href={folderHref(x.id)} className="flex min-h-14 items-center gap-3 rounded-card border bg-card px-4 py-2 hover:bg-muted">
                <FolderIcon aria-hidden className="size-5 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{x.name}</span>
                  <span className="block text-[13px] text-muted-foreground tabular-nums">
                    {x.documentCount} documents · <DateText value={x.updatedAt} format="date" timeZone={ctx.timeZone} />
                  </span>
                </span>
                {x.status === "archived" ? <StatusBadge status="archived" size="sm" /> : null}
              </Link>
            ))}
          </ItemGroup>
        ) : null}

        {contents.items.length || contents.folders.length ? (
          contents.items.length ? (
            <DataTable caption={`Documents in ${f.name}`} columns={columns} rows={contents.items} getRowId={(d) => d.id} mobileRow={(d) => (
              <div className="flex flex-1 items-center gap-1">
                <div className="min-w-0 flex-1"><DocumentItem d={d} href={docHref(d.id)} timeZone={ctx.timeZone} /></div>
                {rowMenu(d)}
              </div>
            )} />
          ) : null
        ) : query.filtered ? (
          <EmptyState icon={FolderIcon} title="No matches" description="No documents match these filters." action={<ButtonLink href={hrefWith(pathname, params, { q: null, type: null, status: null, sort: null, page: null })} variant="outline">Clear filters</ButtonLink>} />
        ) : f.permissions.canUpload ? (
          <EmptyState icon={FolderIcon} title="This folder is empty" description={`Files in ${f.name} show here. This folder is empty. Upload the first file.`} action={emptyAction} />
        ) : (
          <EmptyState icon={FolderIcon} title="Nothing here yet" description={`Files in ${f.name} show here. Nothing has been added yet.`} />
        )}
        <Pager page={query.page} pageSize={query.pageSize} total={contents.total} />

        {dialog === "upload" ? (
          <UploadFilesDialog
            campId={ctx.campId}
            title={`Upload files to ${f.name}`}
            description="Up to 10 files. Edit a name before uploading if you need to."
            editableNames
            submitLabel={(n) => (n === 1 ? "Upload 1 file" : `Upload ${n} files`)}
            save={(file, name) => saveFile(file, name)}
            onDone={(n) => {
              toast.add({ title: n === 1 ? "File uploaded" : `${n} files uploaded`, type: "success" });
              router.refresh();
              setDialog(null);
            }}
            onClose={() => (setDialog(null), router.refresh())}
          />
        ) : null}
        {dialog && typeof dialog === "object" && "version" in dialog ? (
          <NewVersionDialog ctx={ctx} doc={{ id: dialog.version.id, name: dialog.version.name, number: dialog.version.currentVersion, contentType: dialog.version.contentType }} onClose={() => setDialog(null)} />
        ) : null}
        {dialog === "folder" ? <NewFolderDialog campId={ctx.campId} base={ctx.base} parent={{ id: f.id, name: f.name }} onClose={() => setDialog(null)} /> : null}
        {dialog === "access" ? (
          <AccessDialog
            campId={ctx.campId}
            target={{ type: "folder", id: f.id, name: f.name, version: f.version, parentLabel: f.parentId ? "Same as parent folder" : "Same as library default" }}
            load={() => folderAccessAction({ campId: ctx.campId, folderId: f.id })}
            save={(access, version) => setFolderAccessAction({ campId: ctx.campId, folderId: f.id, version, access })}
            onClose={() => setDialog(null)}
          />
        ) : null}
        {dialog === "rename" ? <RenameFolderDialog ctx={ctx} folder={f} onClose={() => setDialog(null)} /> : null}
        <ConfirmDialog
          open={dialog === "archive"}
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Archive ${f.name}?`}
          description={`It and its ${contents.total} documents become read-only and hidden from the library. You can restore them later.`}
          confirmLabel="Archive folder"
          tone="destructive"
          onConfirm={async () => {
            const r = await exec("archive", () => archiveFolderAction({ campId: ctx.campId, folderId: f.id, version: f.version, restore: false }), { success: "Folder archived", refresh: false });
            setDialog(null);
            if (r.ok) router.push(f.parentId ? folderHref(f.parentId) : `${ctx.base}/documents`);
          }}
        />
        <ConfirmDialog
          open={Boolean(dialog && typeof dialog === "object" && "archiveDoc" in dialog)}
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Archive ${dialog && typeof dialog === "object" && "archiveDoc" in dialog ? dialog.archiveDoc.name : "this document"}?`}
          description="It becomes read-only and hidden from the folder. You can restore it later."
          confirmLabel="Archive document"
          tone="destructive"
          onConfirm={async () => {
            if (dialog && typeof dialog === "object" && "archiveDoc" in dialog) {
              const d = dialog.archiveDoc;
              // List rows carry no ETag; the action reads the current one first.
              await exec("archiveDoc", () => archiveDocumentAction({ campId: ctx.campId, documentId: d.id, restore: false }), { success: "Document archived" });
            }
            setDialog(null);
          }}
        />
        <span className="sr-only">Parent folder: {parentName}</span>
      </div>
    </OnlineOnlyPage>
  );
}

function RenameFolderDialog({ ctx, folder, onClose }: { ctx: Ctx; folder: Folder; onClose: () => void }) {
  const router = useRouter();
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(
    z.object({ name: z.string().trim().min(1, "Enter a folder name up to 80 characters, without slashes.").max(80, "Enter a folder name up to 80 characters, without slashes.").refine((v) => !v.includes("/"), "Enter a folder name up to 80 characters, without slashes.") }),
    { name: folder.name },
  );
  const submit = form.handleSubmit(async (v) => {
    const r = await renameFolderAction({ campId: ctx.campId, folderId: folder.id, version: folder.version, name: v.name }).catch(() => null);
    if (!r) return setAlert("You're offline or the server didn't answer. Try again.");
    if (!r.ok) {
      if (r.problem.status === 412) {
        router.refresh();
        return setAlert("Someone else renamed this folder. We loaded the current name; try again.");
      }
      return fail(r.problem);
    }
    toast.add({ title: "Folder renamed", type: "success" });
    router.refresh();
    onClose();
  });
  return (
    <DialogShell title="Rename folder" onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Rename">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="name" control={c} label="Folder name" placeholder="Folder name" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

/** One file plus a change note, saved as the next version (If-Match on the version shown). */
export function NewVersionDialog({ ctx, doc, docVersion, onClose }: { ctx: Ctx; doc: { id: string; name: string; number: number; contentType: string }; docVersion?: number; onClose: () => void }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [stale, setStale] = useState<string | null>(null);
  return (
    <UploadFilesDialog
      campId={ctx.campId}
      title={`Upload a new version of ${doc.name}`}
      description={`It becomes version ${doc.number + 1}. Earlier versions stay in the history.`}
      maxFiles={1}
      submitLabel={() => "Upload new version"}
      save={async (file) => {
        const n = note.trim();
        if (n.length < 3 || n.length > 280) {
          setNoteError("Say what changed in this version, in 3 to 280 characters.");
          return { ok: false, message: "Add a change note first." };
        }
        setNoteError(null);
        const r = await newVersionAction({ campId: ctx.campId, documentId: doc.id, version: docVersion, key: newKey(), uploadId: file.uploadId!, note: n });
        if (r.ok) return { ok: true };
        if (r.problem.status === 412) {
          router.refresh();
          setStale(`Someone uploaded version ${doc.number + 1} a moment ago. Review it, then upload yours as version ${doc.number + 2}.`);
          return { ok: false, message: "Not uploaded: there's a newer version." };
        }
        return { ok: false, message: r.problem.errors?.[0]?.message ?? problemText(r.problem) };
      }}
      onDone={() => {
        toast.add({ title: `Version ${doc.number + 1} uploaded`, type: "success" });
        router.refresh();
        onClose();
      }}
      onClose={onClose}
      extra={
        <>
          <VersionNote value={note} onChange={setNote} error={noteError} />
          {stale ? (
            <Alert>
              <AlertDescription>{stale}</AlertDescription>
            </Alert>
          ) : null}
        </>
      }
      warnType={doc.contentType}
    />
  );
}

function VersionNote({ value, onChange, error }: { value: string; onChange: (v: string) => void; error: string | null }) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor="version-note">Change note</FieldLabel>
      <Textarea id="version-note" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} placeholder="For example: Updated the gate hours on page 2" />
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}
