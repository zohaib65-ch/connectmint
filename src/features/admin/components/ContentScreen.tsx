"use client";

import { BookOpenIcon, GraduationCapIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  AdminArticle,
  ArticleDraft,
  ArticleInput,
  ArticleType,
  ContentStatus,
  Page,
  PolicyRevision,
  SchoolItem,
  SchoolItemInput,
  SchoolKind,
} from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { FilterSelect, SearchBox, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite, useParamNav, DateInput } from "./kit";

export const contentStatus: Record<ContentStatus, { s: "draft" | "published" | "archived"; l: string }> = {
  draft: { s: "draft", l: "Draft" },
  published: { s: "published", l: "Published" },
  archived: { s: "archived", l: "Archived" },
};
const typeLabels = {
  about: "About",
  contacts: "Contacts",
  faqs: "FAQs",
  rules: "Rules",
  local_resources: "Local resources",
  policy: "Policy",
} as const;
const kindLabels: Record<SchoolKind, string> = { calendar: "Calendar", notice: "Notice", activity: "Activity", document: "Document" };

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  tab: "guide" | "school";
  articles: Page<AdminArticle> | null;
  school: Page<SchoolItem> | null;
  audiences: { id: string; label: string }[];
  schoolEnabled: boolean;
  features: readonly string[];
  query: { q?: string; status?: string; tab?: string; type?: string };
};

export function ContentScreen({ campId, base, timeZone, tab, articles, school, audiences, schoolEnabled, features, query }: Props) {
  const path = `${base}/admin/content`;
  const nav = useParamNav(path, query);
  const { run, pending, online } = useAdminWrite();
  const [editing, setEditing] = useState<SchoolItem | "new" | null>(null);
  const [articleEdit, setArticleEdit] = useState<ArticleDraft | "new" | null>(null);
  const [history, setHistory] = useState<{ a: AdminArticle; items: PolicyRevision[] } | null>(null);

  const aCols: DataColumn<AdminArticle>[] = [
    {
      id: "title",
      header: "Title",
      cell: (a) => (
        <span className="flex flex-col">
          <span className="font-medium">{a.title}</span>
          <span className="text-[13px] text-muted-foreground">{a.audience}</span>
        </span>
      ),
    },
    { id: "type", header: "Section", hideOnMobile: true, cell: (a) => typeLabels[a.type] },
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
    {
      id: "updated",
      header: "Updated",
      hideOnMobile: true,
      cell: (a) => (
        <>
          <DateText value={a.updatedAt} format="date" timeZone={timeZone} /> · {a.updatedBy}
        </>
      ),
    },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: (a) => <ArticleMenu a={a} /> },
  ];

  function ArticleMenu({ a }: { a: AdminArticle }) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button size="sm" variant="outline" disabled={!online || pending} aria-label={`Actions for ${a.title}`} />}
        >
          Manage
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {a.status === "published" ? (
            <DropdownMenuItem render={<a href={`${base}/guide/${a.slug}`} />}>View in Camp Guide</DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onClick={async () => {
              const draft = await run(() => adminAction("adminArticle", campId, a.id), { refresh: false });
              if (draft) setArticleEdit(draft);
            }}
          >
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              const items = await run(() => adminAction("articleRevisions", campId, a.id), { refresh: false });
              if (items) setHistory({ a, items });
            }}
          >
            Revision history
          </DropdownMenuItem>
          {a.status !== "published" ? (
            <DropdownMenuItem
              onClick={() => run(() => adminAction("publishArticle", campId, a.id, {}, a.version), { success: `${a.title} is published` })}
            >
              Publish
            </DropdownMenuItem>
          ) : null}
          {a.status === "published" ? (
            <DropdownMenuItem
              onClick={() => run(() => adminAction("unpublishArticle", campId, a.id, a.version), { success: `${a.title} is unpublished` })}
            >
              Unpublish
            </DropdownMenuItem>
          ) : null}
          {a.status !== "archived" ? (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => run(() => adminAction("archiveArticle", campId, a.id, a.version), { success: `${a.title} is archived` })}
            >
              Archive
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const sCols: DataColumn<SchoolItem>[] = [
    { id: "title", header: "Title", cell: (x) => <span className="font-medium">{x.title}</span> },
    { id: "kind", header: "Type", cell: (x) => kindLabels[x.kind] },
    {
      id: "when",
      header: "Dates",
      hideOnMobile: true,
      cell: (x) =>
        x.start ? (
          <>
            {x.start}
            {x.end && x.end !== x.start ? ` to ${x.end}` : ""}
          </>
        ) : (
          "—"
        ),
    },
    {
      id: "audience",
      header: "Audience",
      hideOnMobile: true,
      cell: (x) => x.audience.map((a) => audiences.find((o) => o.id === a)?.label ?? a).join(", "),
    },
    {
      id: "status",
      header: "Status",
      cell: (x) => <StatusBadge status={contentStatus[x.status].s} label={contentStatus[x.status].l} size="sm" />,
    },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (x) => (
        <span className="flex justify-end gap-2">
          {x.status !== "archived" ? (
            <Button size="sm" variant="outline" disabled={!online || pending} onClick={() => setEditing(x)}>
              Edit
            </Button>
          ) : null}
          {x.status === "draft" ? (
            <Button
              size="sm"
              disabled={!online || pending}
              onClick={() => run(() => adminAction("publishSchoolItem", campId, x.id, x.version), { success: "Published to School" })}
            >
              Publish
            </Button>
          ) : null}
          {x.status === "published" ? (
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="ghost" disabled={!online || pending}>
                  Archive
                </Button>
              }
              title={`Archive “${x.title}”?`}
              description="Families stop seeing it in School."
              confirmLabel="Archive"
              onConfirm={async () =>
                !!(await run(() => adminAction("archiveSchoolItem", campId, x.id, x.version), { success: "Archived" }))
              }
            />
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <NavTabs
        label="Content"
        active={tab}
        tabs={[
          { id: "guide", label: "Camp Guide", href: path },
          { id: "school", label: "School", href: `${path}?tab=school` },
        ]}
      />
      {tab === "guide" && articles ? (
        <>
          <Toolbar>
            <Button onClick={() => setArticleEdit("new")} disabled={!online}>
              <PlusIcon aria-hidden />
              New article
            </Button>
            <SearchBox label="Search titles" value={query.q ?? ""} onSearch={(q) => nav({ q })} />
            <FilterSelect
              label="Section"
              value={query.type ?? "all"}
              onChange={(v) => nav({ type: v === "all" ? undefined : v })}
              options={[
                { value: "all", label: "All sections" },
                ...Object.entries(typeLabels)
                  .filter(([k]) => k !== "policy")
                  .map(([value, label]) => ({ value, label })),
              ]}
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
            <ButtonLink href={`${base}/admin/policies`} variant="outline" className="sm:ml-auto">
              Policies
            </ButtonLink>
          </Toolbar>
          <DataTable
            caption="Camp Guide articles"
            columns={aCols}
            rows={articles.items}
            getRowId={(a) => a.id}
            page={articles.page}
            pageSize={articles.pageSize}
            total={articles.total}
            basePath={path}
            mobileRow={(a) => (
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-medium">{a.title}</span>
                  <span className="block text-[13px] text-muted-foreground">{typeLabels[a.type]}</span>
                  <StatusBadge status={contentStatus[a.status].s} label={contentStatus[a.status].l} size="sm" className="mt-1" />
                </span>
                <ArticleMenu a={a} />
              </div>
            )}
            empty={<EmptyState icon={BookOpenIcon} title="No articles match" description="Try another section or status." />}
          />
        </>
      ) : null}
      {tab === "school" ? (
        <PlanGate feature="school" featureName="School" features={features} isAdmin billingHref={`${base}/admin/billing`}>
          {school && schoolEnabled ? (
            <div className="space-y-4">
              <Toolbar>
                <Button onClick={() => setEditing("new")} disabled={!online}>
                  <PlusIcon aria-hidden />
                  Add school item
                </Button>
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
                caption="School items"
                columns={sCols}
                rows={school.items}
                getRowId={(x) => x.id}
                page={school.page}
                pageSize={school.pageSize}
                total={school.total}
                basePath={path}
                mobileRow={(x) => (
                  <div className="space-y-1">
                    <p className="font-medium">{x.title}</p>
                    <p className="text-[13px] text-muted-foreground">{kindLabels[x.kind]}</p>
                    <StatusBadge status={contentStatus[x.status].s} label={contentStatus[x.status].l} size="sm" />
                    <div className="pt-1">{sCols[5]!.cell(x)}</div>
                  </div>
                )}
                empty={
                  <EmptyState
                    icon={GraduationCapIcon}
                    title="No school items"
                    description="Add term dates, notices, activities and documents for school families."
                  />
                }
              />
            </div>
          ) : null}
        </PlanGate>
      ) : null}
      {articleEdit ? (
        <ArticleDialog
          key={articleEdit === "new" ? "new" : articleEdit.id}
          campId={campId}
          draft={articleEdit === "new" ? null : articleEdit}
          onClose={() => setArticleEdit(null)}
        />
      ) : null}
      <RevisionsDialog history={history} timeZone={timeZone} onClose={() => setHistory(null)} />
      {editing ? (
        <SchoolItemDialog
          key={editing === "new" ? "new" : editing.id}
          campId={campId}
          item={editing === "new" ? null : editing}
          audiences={audiences}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function SchoolItemDialog({
  campId,
  item,
  audiences,
  onClose,
}: {
  campId: string;
  item: SchoolItem | null;
  audiences: { id: string; label: string }[];
  onClose: () => void;
}) {
  const { run, pending, online, errors } = useAdminWrite();
  const [v, setV] = useState<SchoolItemInput>(
    item
      ? {
          kind: item.kind,
          title: item.title,
          details: item.details,
          start: item.start,
          end: item.end,
          holiday: item.holiday,
          audience: item.audience,
          attachmentName: item.attachmentName,
        }
      : { kind: "notice", title: "", details: "", audience: ["all"] },
  );
  const save = async () => {
    const input = { ...v, details: v.details || undefined, start: v.start || undefined, end: v.end || undefined };
    const ok = item
      ? await run(() => adminAction("updateSchoolItem", campId, item.id, input, item.version), { success: "Saved" })
      : await run(() => adminAction("createSchoolItem", campId, input), { success: "Saved as a draft" });
    if (ok) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={item ? "Edit school item" : "Add school item"}
      description={item ? undefined : "New items start as drafts. Publish them when they're ready."}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || !online}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <SelectInput
          id="si-kind"
          label="Type"
          value={v.kind}
          onChange={(k) => setV({ ...v, kind: k as SchoolKind })}
          options={Object.entries(kindLabels).map(([value, label]) => ({ value, label }))}
        />
        <TextInput
          id="si-title"
          label="Title"
          value={v.title}
          onChange={(t) => setV({ ...v, title: t })}
          error={errors.title}
          maxLength={120}
        />
        <TextArea id="si-details" label="Details" value={v.details ?? ""} onChange={(t) => setV({ ...v, details: t })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput
            id="si-start"
            label={v.kind === "calendar" ? "Starts" : "Starts (optional)"}
            value={v.start ?? ""}
            onChange={(t) => setV({ ...v, start: t })}
            error={errors.start}
          />
          <DateInput id="si-end" label="Ends (optional)" value={v.end ?? ""} onChange={(t) => setV({ ...v, end: t })} error={errors.end} />
        </div>
        {v.kind === "calendar" ? (
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="si-holiday">School holiday</Label>
            <Switch id="si-holiday" checked={!!v.holiday} onCheckedChange={(h) => setV({ ...v, holiday: h })} />
          </div>
        ) : null}
        {v.kind === "document" ? (
          <TextInput
            id="si-file"
            label="Attachment file name"
            value={v.attachmentName ?? ""}
            onChange={(t) => setV({ ...v, attachmentName: t })}
            error={errors.attachment}
          />
        ) : null}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Who sees it</legend>
          {audiences.map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <Checkbox
                id={`aud-${a.id}`}
                checked={v.audience.includes(a.id)}
                onCheckedChange={(c) => setV({ ...v, audience: c ? [...v.audience, a.id] : v.audience.filter((x) => x !== a.id) })}
              />
              <Label htmlFor={`aud-${a.id}`} className="font-normal">
                {a.label}
              </Label>
            </div>
          ))}
          {errors.audience ? <p className="text-[13px] text-destructive">{errors.audience}</p> : null}
        </fieldset>
      </div>
    </ResponsiveDialog>
  );
}

/** ADM-08 article editor. ADM-22 (new article or policy) and ADM-23 (edit) are "Extra" and fold into this dialog. */
export function ArticleDialog({
  campId,
  draft,
  onClose,
  policy = false,
  categories = [],
}: {
  campId: string;
  draft: ArticleDraft | null;
  onClose: () => void;
  policy?: boolean;
  categories?: { id: string; name: string }[];
}) {
  const { run, pending, online, errors } = useAdminWrite();
  const [v, setV] = useState<ArticleInput>(
    draft
      ? {
          type: draft.type,
          title: draft.title,
          summary: draft.summary,
          body: draft.body,
          audience: draft.audience,
          categoryId: draft.categoryId,
        }
      : {
          type: policy ? "policy" : "about",
          title: "",
          summary: "",
          body: "",
          audience: "everyone",
          categoryId: policy ? categories[0]?.id : undefined,
        },
  );
  const isPolicy = v.type === "policy";
  const save = async () => {
    const ok = draft
      ? await run(() => adminAction("updateArticle", campId, draft.id, v, draft.version), { success: "Saved" })
      : await run(() => adminAction("createArticle", campId, v), { success: "Saved as a draft" });
    if (ok) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={draft ? `Edit ${draft.title}` : isPolicy ? "New policy" : "New article"}
      description={
        draft
          ? isPolicy
            ? "Changes to a published policy go live when you publish a new revision."
            : undefined
          : "New articles start as drafts. Publish them when they're ready."
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || !online}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!policy && !draft ? (
          <SelectInput
            id="ar-type"
            label="Section"
            value={v.type}
            onChange={(t) => setV({ ...v, type: t as ArticleType })}
            options={Object.entries(typeLabels)
              .filter(([k]) => k !== "policy")
              .map(([value, label]) => ({ value, label }))}
            error={errors.type}
          />
        ) : null}
        {isPolicy && categories.length ? (
          <SelectInput
            id="ar-cat"
            label="Category"
            value={v.categoryId ?? ""}
            onChange={(c) => setV({ ...v, categoryId: c })}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            error={errors.categoryId}
          />
        ) : null}
        <TextInput
          id="ar-title"
          label="Title"
          value={v.title}
          onChange={(t) => setV({ ...v, title: t })}
          error={errors.title}
          maxLength={120}
        />
        <TextInput
          id="ar-summary"
          label="Summary (optional)"
          value={v.summary}
          onChange={(t) => setV({ ...v, summary: t })}
          maxLength={200}
        />
        <TextArea
          id="ar-body"
          label="Article"
          rows={10}
          value={v.body}
          onChange={(t) => setV({ ...v, body: t })}
          error={errors.body}
          description="Leave a blank line between paragraphs. Start a line with “## ” for a heading or “- ” for a list item."
        />
        <SelectInput
          id="ar-aud"
          label="Who can read it"
          value={v.audience}
          onChange={(a) => setV({ ...v, audience: a as ArticleInput["audience"] })}
          options={[
            { value: "everyone", label: "Everyone in the camp" },
            { value: "staff", label: "Staff only" },
          ]}
        />
      </div>
    </ResponsiveDialog>
  );
}

export function RevisionsDialog({
  history,
  timeZone,
  onClose,
}: {
  history: { a: AdminArticle; items: PolicyRevision[] } | null;
  timeZone: string;
  onClose: () => void;
}) {
  return (
    <ResponsiveDialog
      open={!!history}
      onOpenChange={(o) => !o && onClose()}
      title={history ? `${history.a.title}: revisions` : "Revisions"}
    >
      <ol className="divide-y text-sm">
        {history?.items.map((r) => (
          <li key={r.revision} className="space-y-1 py-3">
            <p className="font-medium">
              Revision {r.revision} · <DateText value={r.revisedOn} format="date" timeZone={timeZone} />
            </p>
            <p className="text-muted-foreground">{r.note}</p>
            <p className="text-[13px] text-muted-foreground">Published by {r.publishedBy}</p>
          </li>
        ))}
      </ol>
    </ResponsiveDialog>
  );
}
