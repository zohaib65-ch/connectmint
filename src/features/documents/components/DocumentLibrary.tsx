"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronRightIcon, FolderIcon, FolderPlusIcon, SearchIcon, UsersIcon } from "lucide-react";
import { formatBytes } from "@/components/forms/file-validation";
import { DatePicker } from "@/components/forms/fields-advanced";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { Pager } from "@/components/shared/data/Pager";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { PlainSelect } from "@/features/bus/components/BusClient";
import { DirectorySearch } from "@/features/directory/components/DirectorySearch";
import type { DocumentRoot, DocumentSummary, FolderSummary } from "@/lib/api/domains/documents/types";
import { FilterField } from "../../common/FilterField";
import { FocusRefresh, OnlineOnlyPage } from "../../common/client";
import { itemStatusBadge, levelLabel, typeOptions } from "../labels";
import { NewFolderDialog } from "./AccessDialogs";
import { FileTypeIcon } from "./LibraryParts";

type Ctx = { campId: string; base: string; timeZone: string; manager: boolean };

/** One document as an Item row (recent, shared, phone lists). */
export function DocumentItem({ d, href, timeZone }: { d: DocumentSummary; href: string; timeZone: string }) {
  const badge = itemStatusBadge[d.status];
  return (
    <Item variant="outline" className="bg-card" render={<Link href={href} />}>
      <ItemMedia variant="icon">
        <FileTypeIcon contentType={d.contentType} className="size-5" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="flex flex-wrap items-center gap-2 break-all">
          {d.name}
          {badge ? <StatusBadge status={badge.status} label={badge.label} size="sm" /> : null}
        </ItemTitle>
        <ItemDescription className="tabular-nums">
          v{d.currentVersion} · {d.folder.name} · <DateText value={d.updatedAt} format="date" timeZone={timeZone} />
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
}

export function documentColumns(base: string, timeZone: string): DataColumn<DocumentSummary>[] {
  return [
    {
      id: "name",
      header: "Name",
      cell: (d) => (
        <Link href={`${base}/documents/files/${d.id}`} className="flex min-h-11 items-center gap-2 font-medium hover:underline">
          <FileTypeIcon contentType={d.contentType} />
          <span className="break-all">{d.name}</span>
          {itemStatusBadge[d.status] ? <StatusBadge status={itemStatusBadge[d.status]!.status} label={itemStatusBadge[d.status]!.label} size="sm" /> : null}
        </Link>
      ),
    },
    { id: "version", header: "Version", align: "end", cell: (d) => <span className="tabular-nums">v{d.currentVersion}</span> },
    { id: "size", header: "Size", align: "end", hideOnMobile: true, cell: (d) => <span className="tabular-nums">{formatBytes(d.size)}</span> },
    { id: "updated", header: "Updated", cell: (d) => <DateText value={d.updatedAt} format="date" timeZone={timeZone} /> },
    { id: "by", header: "Updated by", hideOnMobile: true, cell: (d) => d.updatedBy.name },
  ];
}

/** DOC-01: search, recently updated, shared with you and the top-level folders. */
export function DocumentLibrary({ ctx, root, results, query }: { ctx: Ctx; root: DocumentRoot; results: { items: DocumentSummary[]; total: number } | null; query: { q?: string; page: number; pageSize: number; searching: boolean } }) {
  const [dialog, setDialog] = useState(false);
  const [more, setMore] = useState(false);
  const pathname = usePathname();
  const params = useSearchParams();
  const folderOptions = root.folders.map((f) => ({ value: f.id, label: f.name }));
  const folderColumns: DataColumn<FolderSummary>[] = [
    {
      id: "name",
      header: "Name",
      cell: (f) => (
        <Link href={`${ctx.base}/documents/folders/${f.id}`} className="flex min-h-11 items-center gap-2 font-medium hover:underline">
          <FolderIcon aria-hidden className="size-4 text-muted-foreground" />
          {f.name}
          {f.status === "archived" ? <StatusBadge status="archived" size="sm" /> : null}
        </Link>
      ),
    },
    { id: "count", header: "Documents", align: "end", cell: (f) => <span className="tabular-nums">{f.documentCount}</span> },
    ...(ctx.manager ? [{ id: "access", header: "Access", hideOnMobile: true, cell: (f: FolderSummary) => <span className="text-muted-foreground">{f.accessSummary}</span> }] : []),
    { id: "level", header: "Your access", hideOnMobile: true, cell: (f) => levelLabel[f.myLevel] },
    { id: "updated", header: "Updated", cell: (f) => <DateText value={f.updatedAt} format="date" timeZone={ctx.timeZone} /> },
  ];
  const nothing = root.folders.length === 0 && root.shared.length === 0;
  return (
    <OnlineOnlyPage title="Documents need a connection" description="You're offline. Connect to browse documents.">
      <div className="flex w-full flex-col gap-5">
        <FocusRefresh />
        <OfflineBanner />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <DirectorySearch placeholder="Search documents" label="Search documents">
              <FilterSheet
                keys={["type", "folderId", "from", "to", ...(ctx.manager ? ["status"] : [])]}
                title="Filter documents"
                validate={(d) => (d.from && d.to && d.to < d.from ? { to: "Pick an end date on or after the start date." } : ({} as Record<string, string>))}
              >
                {(d, set, errors) => (
                  <>
                    <PlainSelect id="df-type" label="Type" value={d.type ?? ""} onChange={(v) => set("type", v)} options={typeOptions} placeholder="Any type" />
                    <PlainSelect id="df-folder" label="Folder" value={d.folderId ?? ""} onChange={(v) => set("folderId", v)} options={folderOptions} placeholder="Any folder" />
                    <FilterField id="df-from" label="Updated from">
                      <DatePicker id="df-from" value={d.from} onChange={(v) => set("from", v)} clearable />
                    </FilterField>
                    <FilterField id="df-to" label="Updated to" error={errors.to}>
                      <DatePicker id="df-to" value={d.to} onChange={(v) => set("to", v)} clearable />
                    </FilterField>
                    {ctx.manager ? (
                      <PlainSelect
                        id="df-status"
                        label="Status"
                        value={d.status ?? ""}
                        onChange={(v) => set("status", v)}
                        options={[
                          { value: "active", label: "Active" },
                          { value: "archived", label: "Archived" },
                        ]}
                        placeholder="Active"
                      />
                    ) : null}
                  </>
                )}
              </FilterSheet>
            </DirectorySearch>
          </div>
          {root.permissions.canCreateFolder ? (
            <Button onClick={() => setDialog(true)} className="min-h-11">
              <FolderPlusIcon aria-hidden />
              New folder
            </Button>
          ) : null}
        </div>

        {query.searching && results ? (
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-primary">{query.q ? `Results for "${query.q}"` : "Filtered documents"}</h2>
            <DataTable
              caption="Search results"
              columns={documentColumns(ctx.base, ctx.timeZone)}
              rows={results.items}
              getRowId={(d) => d.id}
              mobileRow={(d) => <DocumentItem d={d} href={`${ctx.base}/documents/files/${d.id}`} timeZone={ctx.timeZone} />}
              empty={
                <EmptyState
                  icon={SearchIcon}
                  title="No matches"
                  description={query.q ? `No documents match "${query.q}". Check the spelling or try fewer words.` : "No documents match these filters."}
                  action={<ButtonLink href={hrefWith(pathname, params, { q: null, type: null, folderId: null, from: null, to: null, status: null, page: null })} variant="outline">{query.q ? "Clear search" : "Clear filters"}</ButtonLink>}
                />
              }
            />
            <Pager page={query.page} pageSize={query.pageSize} total={results.total} />
          </section>
        ) : nothing ? (
          ctx.manager ? (
            <EmptyState icon={FolderIcon} title="No folders yet" description="Documents show here. Your camp hasn't created any folders yet." action={<Button onClick={() => setDialog(true)}>New folder</Button>} />
          ) : (
            <EmptyState icon={FolderIcon} title="No documents for you yet" description="Documents show here. You don't have access to any folders yet. Ask a committee chair or your camp admin to share one with you." />
          )
        ) : (
          <>
            {root.recent.length ? (
              <section className="flex flex-col gap-2">
                <h2 className="text-base font-semibold text-primary">Recently updated</h2>
                <ItemGroup className="gap-2">
                  {root.recent.map((d, i) => (
                    <div key={d.id} className={i >= 3 && !more ? "hidden sm:block" : undefined}>
                      <DocumentItem d={d} href={`${ctx.base}/documents/files/${d.id}`} timeZone={ctx.timeZone} />
                    </div>
                  ))}
                </ItemGroup>
                {root.recent.length > 3 && !more ? (
                  <Button variant="ghost" className="self-start sm:hidden" onClick={() => setMore(true)}>
                    Show more
                  </Button>
                ) : null}
              </section>
            ) : null}
            {root.shared.length ? (
              <section className="flex flex-col gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold text-primary">
                  <UsersIcon aria-hidden className="size-4" />
                  Shared with you
                </h2>
                <p className="text-sm text-muted-foreground">Shared with you directly. You can open these files, not the folders they&apos;re in.</p>
                <ItemGroup className="gap-2">
                  {root.shared.map((d) => (
                    <DocumentItem key={d.id} d={d} href={`${ctx.base}/documents/files/${d.id}`} timeZone={ctx.timeZone} />
                  ))}
                </ItemGroup>
              </section>
            ) : null}
            <section className="flex flex-col gap-2">
              <h2 className="text-base font-semibold text-primary">Folders</h2>
              <DataTable
                caption="Folders"
                columns={folderColumns}
                rows={root.folders}
                getRowId={(f) => f.id}
                mobileRow={(f) => (
                  <Link href={`${ctx.base}/documents/folders/${f.id}`} className="flex min-h-11 flex-1 items-center gap-3">
                    <FolderIcon aria-hidden className="size-5 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{f.name}</span>
                      <span className="block text-[13px] text-muted-foreground tabular-nums">
                        {f.documentCount} documents · <DateText value={f.updatedAt} format="date" timeZone={ctx.timeZone} />
                      </span>
                    </span>
                    <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                  </Link>
                )}
                empty={<EmptyState icon={FolderIcon} title="No folders for you" description="Folders shared with you show here." />}
              />
            </section>
          </>
        )}
        {dialog ? <NewFolderDialog campId={ctx.campId} base={ctx.base} parent={null} onClose={() => setDialog(false)} /> : null}
      </div>
    </OnlineOnlyPage>
  );
}
