"use client";

import { PlusIcon, ScrollTextIcon } from "lucide-react";
import { useState } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { AdminArticle, ArticleDraft, Page, PolicyCategory, PolicyRevision } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { ArticleDialog, contentStatus } from "./ContentScreen";
import { FilterSelect, TextArea, TextInput, Toolbar, useAdminWrite, useParamNav, DateInput } from "./kit";

const today = () => new Date().toISOString().slice(0, 10);

/** ADM-11: policies with revision numbers, revision dates and history; categories (custom ones are Enterprise). */
export function PoliciesScreen({
  campId,
  base,
  timeZone,
  data,
  categories,
  features,
  query,
}: {
  campId: string;
  base: string;
  timeZone: string;
  data: Page<AdminArticle>;
  categories: PolicyCategory[];
  features: readonly string[];
  query: { categoryId?: string; status?: string };
}) {
  const path = `${base}/admin/policies`;
  const nav = useParamNav(path, query);
  const { run, pending, online, errors } = useAdminWrite();
  const [publishing, setPublishing] = useState<AdminArticle | null>(null);
  const [note, setNote] = useState("");
  const [revisedOn, setRevisedOn] = useState(today());
  const [history, setHistory] = useState<{ a: AdminArticle; items: PolicyRevision[] } | null>(null);
  const [policyEdit, setPolicyEdit] = useState<ArticleDraft | "new" | null>(null);
  const [newCat, setNewCat] = useState("");
  const [renaming, setRenaming] = useState<PolicyCategory | null>(null);
  const [rename, setRename] = useState("");
  const catName = (id?: string) => categories.find((c) => c.id === id)?.name ?? "Uncategorised";

  const cols: DataColumn<AdminArticle>[] = [
    { id: "title", header: "Policy", cell: (a) => <span className="font-medium">{a.title}</span> },
    { id: "cat", header: "Category", hideOnMobile: true, cell: (a) => catName(a.categoryId) },
    { id: "rev", header: "Revision", align: "end", cell: (a) => <span className="tabular">{a.revision}</span> },
    {
      id: "revisedOn",
      header: "Revised",
      cell: (a) => (a.revisedOn ? <DateText value={a.revisedOn} format="dateLong" timeZone="UTC" /> : "—"),
    },
    {
      id: "status",
      header: "Status",
      cell: (a) => (
        <span className="flex flex-wrap gap-1">
          <StatusBadge status={contentStatus[a.status].s} label={contentStatus[a.status].l} size="sm" />
          {a.hasUnpublishedChanges ? <Badge variant="outline">Unpublished changes</Badge> : null}
        </span>
      ),
    },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: (a) => <Menu a={a} /> },
  ];

  function Menu({ a }: { a: AdminArticle }) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button size="sm" variant="outline" disabled={!online || pending} aria-label={`Actions for ${a.title}`} />}
        >
          Manage
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={async () => {
              const draft = await run(() => adminAction("adminArticle", campId, a.id), { refresh: false });
              if (draft) setPolicyEdit(draft);
            }}
          >
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              setNote("");
              setRevisedOn(today());
              setPublishing(a);
            }}
          >
            {a.status === "published" ? "Publish a new revision" : "Publish"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              const items = await run(() => adminAction("articleRevisions", campId, a.id), { refresh: false });
              if (items) setHistory({ a, items });
            }}
          >
            Revision history
          </DropdownMenuItem>
          {a.status === "published" ? (
            <DropdownMenuItem
              onClick={() => run(() => adminAction("unpublishArticle", campId, a.id, a.version), { success: "Unpublished" })}
            >
              Unpublish
            </DropdownMenuItem>
          ) : null}
          {a.status !== "archived" ? (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => run(() => adminAction("archiveArticle", campId, a.id, a.version), { success: "Archived" })}
            >
              Archive
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="space-y-6">
      <Toolbar>
        <Button onClick={() => setPolicyEdit("new")} disabled={!online}>
          <PlusIcon aria-hidden />
          New policy
        </Button>
        <FilterSelect
          label="Category"
          value={query.categoryId ?? "all"}
          onChange={(v) => nav({ categoryId: v === "all" ? undefined : v })}
          options={[{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        />
        <FilterSelect
          label="Status"
          value={query.status ?? "all"}
          onChange={(v) => nav({ status: v === "all" ? undefined : v })}
          options={[
            { value: "all", label: "Any status" },
            { value: "published", label: "Published" },
            { value: "draft", label: "Draft" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </Toolbar>
      <DataTable
        caption="Policies"
        columns={cols}
        rows={data.items}
        getRowId={(a) => a.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath={path}
        mobileRow={(a) => (
          <div className="flex items-start justify-between gap-3">
            <span>
              <span className="block font-medium">{a.title}</span>
              <span className="block text-[13px] text-muted-foreground">
                Revision {a.revision}
                {a.revisedOn ? ` · ${a.revisedOn}` : ""}
              </span>
              <StatusBadge status={contentStatus[a.status].s} label={contentStatus[a.status].l} size="sm" className="mt-1" />
            </span>
            <Menu a={a} />
          </div>
        )}
        empty={<EmptyState icon={ScrollTextIcon} title="No policies match" description="Try another category or status." />}
      />

      <SectionCard title="Categories">
        <ul className="divide-y">
          {categories.map((c) => (
            <li key={c.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
              <span>
                {c.name} {c.custom ? <Badge variant="outline">Custom</Badge> : null}
              </span>
              {c.custom ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!online}
                  onClick={() => {
                    setRename(c.name);
                    setRenaming(c);
                  }}
                >
                  Rename
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <PlanGate
            feature="policies.custom"
            featureName="Custom policy categories"
            features={features}
            isAdmin
            billingHref={`${base}/admin/billing`}
          >
            <form
              noValidate
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run(() => adminAction("addPolicyCategory", campId, newCat), { success: "Category added" })) setNewCat("");
              }}
            >
              <div className="flex-1">
                <TextInput id="new-cat" label="New category" value={newCat} onChange={setNewCat} error={errors.name} maxLength={60} />
              </div>
              <Button type="submit" disabled={!online || pending || !newCat.trim()}>
                Add category
              </Button>
            </form>
          </PlanGate>
        </div>
      </SectionCard>

      <ResponsiveDialog
        open={!!publishing}
        onOpenChange={(o) => !o && !pending && setPublishing(null)}
        title={publishing?.status === "published" ? `New revision of ${publishing.title}` : `Publish ${publishing?.title ?? ""}`}
        description="Residents see the revision number and date at the top of the policy."
        footer={
          <>
            <Button variant="outline" onClick={() => setPublishing(null)} disabled={pending}>
              Cancel
            </Button>
            <Button
              disabled={pending || !online || !note.trim()}
              onClick={async () => {
                if (!publishing) return;
                if (
                  await run(
                    () => adminAction("publishArticle", campId, publishing.id, { note: note.trim(), revisedOn }, publishing.version),
                    { success: "Policy published" },
                  )
                )
                  setPublishing(null);
              }}
            >
              Publish
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextArea id="rev-note" label="What changed" value={note} onChange={setNote} error={errors.note} maxLength={300} />
          <DateInput id="rev-date" label="Revision date" value={revisedOn} onChange={setRevisedOn} error={errors.revisedOn} />
        </div>
      </ResponsiveDialog>

      {policyEdit ? (
        <ArticleDialog
          key={policyEdit === "new" ? "new" : policyEdit.id}
          campId={campId}
          policy
          categories={categories}
          draft={policyEdit === "new" ? null : policyEdit}
          onClose={() => setPolicyEdit(null)}
        />
      ) : null}

      <ResponsiveDialog
        open={!!history}
        onOpenChange={(o) => !o && setHistory(null)}
        title={history ? `${history.a.title}: revisions` : "Revisions"}
      >
        <ol className="space-y-3">
          {history?.items.map((r) => (
            <li key={r.revision} className="rounded-card border p-3 text-sm">
              <p className="font-medium">
                Revision {r.revision} · <DateText value={r.revisedOn} format="dateLong" timeZone={timeZone} />
              </p>
              <p>{r.note}</p>
              <p className="text-[13px] text-muted-foreground">Published by {r.publishedBy}</p>
            </li>
          ))}
        </ol>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={!!renaming}
        onOpenChange={(o) => !o && !pending && setRenaming(null)}
        title="Rename category"
        footer={
          <>
            <Button variant="outline" onClick={() => setRenaming(null)} disabled={pending}>
              Cancel
            </Button>
            <Button
              disabled={pending || !online || !rename.trim()}
              onClick={async () => {
                if (
                  renaming &&
                  (await run(() => adminAction("renamePolicyCategory", campId, renaming.id, rename.trim()), {
                    success: "Category renamed",
                  }))
                )
                  setRenaming(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <TextInput id="rename-cat" label="Name" value={rename} onChange={setRename} error={errors.name} maxLength={60} />
      </ResponsiveDialog>
    </div>
  );
}
