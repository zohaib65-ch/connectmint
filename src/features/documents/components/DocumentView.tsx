"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import { DownloadIcon, ExternalLinkIcon, FileIcon, FileTextIcon, MoreVerticalIcon, Share2Icon, UploadIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { z } from "zod";
import { TextareaField, TextField } from "@/components/forms/fields";
import { formatBytes } from "@/components/forms/file-validation";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { MediaViewer } from "@/components/shared/feeds/MediaViewer";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { Access, DocAuditEntry, DocumentDetail, DocVersion } from "@/lib/api/domains/documents/types";
import { DialogShell, FocusRefresh, OnlineOnlyPage, Unmapped, newKey, openFile, useAction, useDialogForm } from "../../common/client";
import {
  archiveDocumentAction,
  downloadDocumentAction,
  restoreVersionAction,
  setDocumentAccessAction,
  updateDocumentAction,
} from "../actions";
import { itemStatusBadge, levelLabel, levelYou, typeShort } from "../labels";
import { AccessDialog, ShareDialog } from "./AccessDialogs";
import { NewVersionDialog } from "./FolderView";

type Ctx = { campId: string; base: string; timeZone: string };
type Tab = "versions" | "access" | "activity";
type Dialog = null | "version" | "share" | "access" | "edit" | "archive" | { restore: DocVersion };

/** DOC-03: preview, details, versions, access and activity, with the write actions the caller's level allows. */
export function DocumentView({
  ctx,
  doc: d,
  versions,
  access,
  activity,
}: {
  ctx: Ctx;
  tab: Tab;
  doc: DocumentDetail;
  versions: DocVersion[];
  access: Access;
  activity: DocAuditEntry[];
}) {
  const { exec, busy } = useAction();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [viewer, setViewer] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const archived = d.status === "archived";
  const badge = itemStatusBadge[d.status];
  const path = [{ id: "root", name: "Documents" }, ...d.path];
  const crumbHref = (id: string) => (id === "root" ? `${ctx.base}/documents` : `${ctx.base}/documents/folders/${id}`);

  const download = (versionId?: string) =>
    exec("dl", () => downloadDocumentAction({ campId: ctx.campId, documentId: d.id, versionId }), {
      refresh: false,
      onOk: (r) => openFile(r.url),
      onProblem: () => (toast.add({ title: `We couldn't download ${d.name}. Try again.`, type: "error" }), true),
    });

  const restoreDisabled = archived && d.folderArchived ? `Restore the folder ${d.path.at(-1)?.name ?? ""} first.` : undefined;

  const pdfReady = d.previewKind === "pdf" && d.previewUrl && !previewFailed;
  const preview =
    d.previewKind === "image" && d.previewImageUrl && !previewFailed ? (
      <Button variant="ghost" className="h-auto w-full p-0" onClick={() => setViewer(true)} aria-label={`Open ${d.name} full screen`}>
        <Image
          src={d.previewImageUrl}
          alt={d.name}
          width={1200}
          height={900}
          unoptimized
          onError={() => setPreviewFailed(true)}
          className="max-h-[70vh] w-full rounded-card object-contain"
        />
      </Button>
    ) : (
      <div className="flex min-h-80 flex-col items-center justify-center gap-4 rounded-card bg-accent/60 px-6 py-12 text-center lg:min-h-[28rem]">
        <span className="flex size-20 items-center justify-center rounded-2xl bg-card text-primary shadow-card">
          {pdfReady ? <FileTextIcon aria-hidden className="size-10" /> : <FileIcon aria-hidden className="size-10" />}
        </span>
        <div className="space-y-1">
          <p className="font-heading text-lg font-semibold">
            {pdfReady ? d.name : previewFailed ? "Preview didn't load" : d.status === "processing" ? "Still processing" : "No preview"}
          </p>
          <p className="max-w-sm text-sm text-muted-foreground tabular-nums">
            {pdfReady
              ? `${typeShort(d.contentType)} · ${formatBytes(d.size)} · Version ${d.currentVersion}. Opens in your browser's PDF viewer.`
              : previewFailed
                ? "We couldn't show a preview. Download the file instead."
                : d.status === "processing"
                  ? "The security scan is still running. The preview shows once it finishes."
                  : `Preview isn't available for ${typeShort(d.contentType)} files. Download it to open.`}
          </p>
        </div>
        {pdfReady ? (
          <Button className="h-11" onClick={() => openFile(d.previewUrl!)}>
            <ExternalLinkIcon aria-hidden />
            Open PDF
          </Button>
        ) : d.status !== "processing" ? (
          <Button variant="outline" className="h-11" onClick={() => void download()}>
            <DownloadIcon aria-hidden />
            Download
          </Button>
        ) : null}
      </div>
    );

  const manage = d.myLevel === "manage";
  const more = [
    ...(d.permissions.canEdit ? [{ label: "Edit details", run: () => setDialog("edit") }] : []),
    ...(manage ? [{ label: "Manage access", run: () => setDialog("access") }] : []),
  ];
  const headerActions = (
    <>
      <Button onClick={() => void download()} disabled={busy === "dl" || d.status === "processing"} className="h-11">
        <DownloadIcon aria-hidden />
        Download
      </Button>
      {manage ? (
        <Button variant="outline" className="h-11" disabled={!d.permissions.canShare} onClick={() => setDialog("share")}>
          <Share2Icon aria-hidden />
          Share
        </Button>
      ) : null}
      {d.myLevel !== "view" ? (
        <Button variant="outline" className="h-11" disabled={!d.permissions.canEdit || archived} onClick={() => setDialog("version")}>
          <UploadIcon aria-hidden />
          New version
        </Button>
      ) : null}
      {more.length || manage ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-11" aria-label="More actions" />}>
            <MoreVerticalIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {more.map((m) => (
              <DropdownMenuItem key={m.label} onClick={m.run}>
                {m.label}
              </DropdownMenuItem>
            ))}
            {manage ? (
              archived ? (
                <DropdownMenuItem
                  disabled={Boolean(restoreDisabled)}
                  onClick={() =>
                    void exec(
                      "restore",
                      () => archiveDocumentAction({ campId: ctx.campId, documentId: d.id, version: d.version, restore: true }),
                      { success: "Document restored" },
                    )
                  }
                >
                  Restore document
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant="destructive" onClick={() => setDialog("archive")}>
                  Archive document
                </DropdownMenuItem>
              )
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </>
  );

  const card = "rounded-card border bg-card p-4 shadow-card";
  const heading = "mb-3 flex items-center justify-between gap-2 text-base font-semibold text-primary";

  return (
    <OnlineOnlyPage title="This document needs a connection" description="You're offline. Connect to open this document.">
      <FocusRefresh />
      <PageHeader title={d.name} breadcrumbs={path.map((p) => ({ label: p.name, href: crumbHref(p.id) }))} actions={headerActions} />
      <div className="flex flex-col gap-4">
        <OfflineBanner />
        {archived ? (
          <Alert>
            <AlertDescription>{restoreDisabled ?? "This document is archived and read-only."}</AlertDescription>
          </Alert>
        ) : null}
        <div className={mainSideGrid}>
          <section aria-label="Preview" className={`${card} flex min-w-0 flex-col gap-3`}>
            <div className="flex flex-wrap items-center gap-2">
              {badge ? <StatusBadge status={badge.status} label={badge.label} /> : null}
              <Badge variant="secondary">{levelYou[d.myLevel]}</Badge>
              <span className="text-sm text-muted-foreground">{d.folder.name}</span>
            </div>
            {d.description ? <p className="text-sm text-muted-foreground">{d.description}</p> : null}
            {preview}
          </section>
          <aside className="flex min-w-0 flex-col gap-4">
            <section className={card}>
              <h2 className={heading}>Details</h2>
              <MetaList
                items={[
                  { label: "Type", value: typeShort(d.contentType) },
                  { label: "Size", value: <span className="tabular-nums">{formatBytes(d.size)}</span> },
                  { label: "Version", value: `Version ${d.currentVersion}` },
                  { label: "Uploaded by", value: d.currentVersionInfo.uploadedBy.name },
                  {
                    label: "Uploaded on",
                    value: <DateText value={d.currentVersionInfo.uploadedAt} format="datetime" timeZone={ctx.timeZone} />,
                  },
                  { label: "Change note", value: d.currentVersionInfo.note },
                ]}
              />
            </section>
            <section className={card}>
              <h2 className={heading}>
                Versions <Badge variant="secondary">{versions.length}</Badge>
              </h2>
              <ol className="-mx-1 divide-y">
                {versions.map((v) => (
                  <li key={v.id} className="flex items-start gap-2 px-1 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        Version {v.number}
                        {v.current ? <Badge variant="secondary">Current</Badge> : null}
                      </p>
                      <p className="truncate text-sm">{v.note}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {v.uploadedBy.name} · <DateText value={v.uploadedAt} format="date" timeZone={ctx.timeZone} /> ·{" "}
                        {formatBytes(v.size)}
                        {v.restoredFrom ? ` · Restored from version ${v.restoredFrom}` : ""}
                      </p>
                      {!v.current && d.permissions.canEdit ? (
                        <Button variant="link" className="h-auto min-h-0 p-0 text-xs" onClick={() => setDialog({ restore: v })}>
                          Restore this version
                        </Button>
                      ) : null}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0"
                      aria-label={`Download version ${v.number}`}
                      onClick={() => void download(v.id)}
                    >
                      <DownloadIcon aria-hidden />
                    </Button>
                  </li>
                ))}
              </ol>
            </section>
            <section className={card}>
              <h2 className={heading}>
                Access
                {manage ? (
                  <Button variant="link" className="h-auto p-0 text-sm" onClick={() => setDialog("access")}>
                    Manage
                  </Button>
                ) : null}
              </h2>
              <p className="mb-2 text-sm text-muted-foreground tabular-nums">
                {access.mode === "inherit" ? `Follows ${access.inheritedFrom?.name ?? "its folder"}.` : "Set on this document."}{" "}
                {access.effectivePeopleCount} people have access.
              </p>
              <ul className="divide-y">
                {access.grants.map((g) => (
                  <li key={`${g.principal.type}:${g.principal.id ?? ""}`} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 truncate font-medium">{g.principal.label}</span>
                    <Badge variant="outline">{levelLabel[g.level]}</Badge>
                  </li>
                ))}
              </ul>
            </section>
            <section className={card}>
              <h2 className={heading}>Activity</h2>
              {activity.length ? (
                <AuditTimeline
                  timeZone={ctx.timeZone}
                  entries={activity.map((a) => ({ id: a.id, actor: a.actor.name, action: a.action, at: a.at, reason: a.detail }))}
                />
              ) : (
                <p className="text-sm text-muted-foreground">No changes since it was uploaded.</p>
              )}
            </section>
          </aside>
        </div>

        {dialog === "version" ? (
          <NewVersionDialog
            ctx={ctx}
            doc={{ id: d.id, name: d.name, number: d.currentVersion, contentType: d.contentType }}
            docVersion={d.version}
            onClose={() => setDialog(null)}
          />
        ) : null}
        {dialog === "share" ? (
          <ShareDialog
            campId={ctx.campId}
            doc={{ id: d.id, name: d.name }}
            inherits={access.mode === "inherit"}
            onClose={() => setDialog(null)}
          />
        ) : null}
        {dialog === "access" ? (
          <AccessDialog
            campId={ctx.campId}
            target={{ type: "document", id: d.id, name: d.name, version: d.version, parentLabel: "Same as folder" }}
            load={async () => ({ ok: true, data: access })}
            save={(input, version) => setDocumentAccessAction({ campId: ctx.campId, documentId: d.id, version, access: input })}
            onClose={() => setDialog(null)}
          />
        ) : null}
        {dialog === "edit" ? <EditDetailsDialog ctx={ctx} doc={d} onClose={() => setDialog(null)} /> : null}
        <ConfirmDialog
          open={dialog === "archive"}
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Archive ${d.name}?`}
          description="It becomes read-only and hidden from the folder. You can restore it later."
          confirmLabel="Archive document"
          tone="destructive"
          onConfirm={async () => {
            await exec(
              "archive",
              () => archiveDocumentAction({ campId: ctx.campId, documentId: d.id, version: d.version, restore: false }),
              { success: "Document archived" },
            );
            setDialog(null);
          }}
        />
        <ConfirmDialog
          open={Boolean(dialog && typeof dialog === "object")}
          onOpenChange={(o) => !o && setDialog(null)}
          title="Restore this version?"
          description={
            dialog && typeof dialog === "object"
              ? `Restore version ${dialog.restore.number} as a new version ${d.currentVersion + 1}? Version ${d.currentVersion} stays in the history.`
              : ""
          }
          confirmLabel="Restore version"
          onConfirm={async () => {
            if (dialog && typeof dialog === "object") {
              const v = dialog.restore;
              await exec(
                "restoreVersion",
                () => restoreVersionAction({ campId: ctx.campId, documentId: d.id, versionId: v.id, version: d.version, key: newKey() }),
                { success: `Version ${v.number} restored as version ${d.currentVersion + 1}` },
              );
            }
            setDialog(null);
          }}
        />
        {d.previewImageUrl ? (
          <MediaViewer
            items={[{ id: d.id, kind: "image", src: d.previewImageUrl, alt: d.name }]}
            open={viewer}
            onOpenChange={setViewer}
            index={0}
            onIndexChange={() => {}}
            downloadable
          />
        ) : null}
      </div>
    </OnlineOnlyPage>
  );
}

function EditDetailsDialog({ ctx, doc, onClose }: { ctx: Ctx; doc: DocumentDetail; onClose: () => void }) {
  const router = useRouter();
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(
    z.object({
      name: z.string().trim().min(1, "Enter a name up to 120 characters.").max(120, "Enter a name up to 120 characters."),
      description: z.string().max(500, "Keep the description under 500 characters."),
    }),
    { name: doc.name, description: doc.description ?? "" },
  );
  const submit = form.handleSubmit(async (v) => {
    const r = await updateDocumentAction({
      campId: ctx.campId,
      documentId: doc.id,
      version: doc.version,
      name: v.name,
      description: v.description,
    }).catch(() => null);
    if (!r) return setAlert("You're offline or the server didn't answer. Try again.");
    if (!r.ok) {
      if (r.problem.status === 412) {
        router.refresh();
        return setAlert("Someone else changed this document. We loaded the latest details; check them and save again.");
      }
      return fail(r.problem);
    }
    toast.add({ title: "Details saved", type: "success" });
    router.refresh();
    onClose();
  });
  return (
    <DialogShell title="Edit details" onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Save">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="name" control={c} label="Name" placeholder="Document name" />
        <TextareaField name="description" control={c} label="Description (optional)" placeholder="What this document is for" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
