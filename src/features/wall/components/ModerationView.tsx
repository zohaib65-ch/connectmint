"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { MessageSquareIcon, MessagesSquareIcon, LightbulbIcon, UserRoundIcon, ShieldCheckIcon, SearchXIcon } from "lucide-react";
import { DataTableView, type DataColumn } from "@/components/shared/data/DataTableView";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { hrefWith } from "@/components/shared/data/url-params";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/use-online";
import { formatFromNow, formatInZone } from "@/lib/format/date";
import type { ModerationDetail, ModerationItem, ModerationPage, ReportCategory } from "@/lib/api/domains/wall/types";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { decideModerationAction, moderationItemAction, reopenModerationAction } from "../actions";

export const categoryLabels: Record<ReportCategory, string> = {
  spam: "Spam",
  harassment: "Harassment",
  inappropriate: "Inappropriate",
  misinformation: "Misinformation",
  safety: "Safety concern",
  other: "Other",
};
const sourceLabels = { wall: "Wall", groups: "Groups", feedback: "Feedback", directory_profile: "Directory profile" } as const;
const sourceIcons = {
  wall: MessageSquareIcon,
  groups: MessagesSquareIcon,
  feedback: LightbulbIcon,
  directory_profile: UserRoundIcon,
} as const;
const statusLabels = { open: "Open", kept: "Kept", removed: "Removed", escalated: "Escalated" } as const;
const statusKeys = { open: "pending", kept: "approved", removed: "rejected", escalated: "submitted" } as const;
const sorts = [
  { value: "-reportCount", label: "Most reported" },
  { value: "firstReportedAt", label: "Oldest first" },
  { value: "-firstReportedAt", label: "Newest first" },
];

type Props = {
  slug: string;
  campId: string;
  timeZone: string;
  data: ModerationPage;
  status: "open" | "resolved";
  source?: string;
  sort: string;
  filtered: boolean;
};

/** WAL-03 queue: tabs, source, filters, sort, table and the detail sheet (?item=). */
export function ModerationView({ slug, campId, timeZone, data, status, source, sort, filtered }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const go = (changes: Record<string, string | null>) =>
    router.push(hrefWith(pathname, params, { page: null, ...changes }), { scroll: false });
  const itemId = params.get("item");

  // Access changes (a revoked delegation) arrive on user:{id}: re-render so write controls disappear.
  useRealtime(
    (topic) => topic.startsWith("user:"),
    (event) => {
      if (event.type === "user.access") router.refresh();
    },
  );

  // The queue has no realtime topic: refresh on focus.
  useEffect(() => {
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [router]);

  const open = (id: string) => hrefWith(pathname, params, { item: id });

  const columns: DataColumn<ModerationItem>[] = [
    { id: "source", header: "Source", cell: (r) => sourceLabels[r.source] },
    {
      id: "excerpt",
      header: "Excerpt",
      cell: (r) => (
        <Link href={open(r.id)} scroll={false} className="line-clamp-2 max-w-[28rem] font-medium underline-offset-2 hover:underline">
          {r.excerpt}
        </Link>
      ),
    },
    { id: "author", header: "Author", cell: (r) => r.author.name },
    { id: "reportCount", header: "Reports", align: "end", cell: (r) => <span className="tabular">{r.reportCount}</span> },
    { id: "categories", header: "Categories", cell: (r) => <Categories item={r} /> },
    {
      id: "firstReportedAt",
      header: "First reported",
      cell: (r) => <span className="tabular">{formatInZone(r.firstReportedAt, "datetime", timeZone)}</span>,
    },
    { id: "status", header: "Status", cell: (r) => <StatusBadge status={statusKeys[r.status]} label={statusLabels[r.status]} size="sm" /> },
  ];

  const tab = (value: "open" | "resolved", label: string, count: number) => (
    <Link
      href={hrefWith(pathname, params, { status: value === "open" ? null : value, page: null, item: null })}
      aria-current={status === value ? "page" : undefined}
      className="inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent px-3 font-medium aria-[current=page]:border-primary aria-[current=page]:text-foreground text-muted-foreground"
    >
      {label} <span className="tabular">{count}</span>
    </Link>
  );

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Report status" className="flex gap-2 border-b border-border">
        {tab("open", "Open", data.counts.open)}
        {tab("resolved", "Resolved", data.counts.resolved)}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        <div className="hidden md:block">
          <p id="mod-source" className="sr-only">
            Source
          </p>
          <ToggleGroup
            variant="outline"
            aria-labelledby="mod-source"
            value={[source ?? ""]}
            onValueChange={(v: string[]) => go({ source: v[0] || null })}
          >
            {[
              ["", "All"],
              ["wall", "Wall"],
              ["groups", "Groups"],
              ["feedback", "Feedback"],
              ["directory_profile", "Directory profile"],
            ].map(([v, l]) => (
              <ToggleGroupItem key={l} value={v ?? ""} className="min-h-11">
                {l}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="md:hidden">
          <Select value={source ?? "all"} onValueChange={(v) => go({ source: v === "all" ? null : String(v) })}>
            <SelectTrigger className="h-11 w-44" aria-label="Source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="wall">Wall</SelectItem>
              <SelectItem value="groups">Groups</SelectItem>
              <SelectItem value="feedback">Feedback</SelectItem>
              <SelectItem value="directory_profile">Directory profile</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <FilterSheet keys={["category", "safety"]} description="Narrow the reports.">
          {(draft, set) => (
            <div className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="mod-category">Category</FieldLabel>
                <Select value={draft.category || "any"} onValueChange={(v) => set("category", v === "any" ? "" : String(v))}>
                  <SelectTrigger id="mod-category" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any category</SelectItem>
                    {Object.entries(categoryLabels).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field orientation="horizontal">
                <Switch
                  id="mod-safety"
                  aria-labelledby="mod-safety-l"
                  checked={draft.safety === "true"}
                  onCheckedChange={(c) => set("safety", c ? "true" : "")}
                />
                <FieldLabel id="mod-safety-l" htmlFor="mod-safety">
                  Safety concerns only
                </FieldLabel>
              </Field>
            </div>
          )}
        </FilterSheet>
        <Select value={sort} onValueChange={(v) => go({ sort: v === "-reportCount" ? null : String(v) })}>
          <SelectTrigger className="h-11 w-44" aria-label="Sort">
            <SelectValue>{sorts.find((s) => s.value === sort)?.label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {sorts.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTableView
        columns={columns}
        rows={data.items}
        getRowId={(r) => r.id}
        page={data.page}
        pageSize={20}
        total={data.total}
        caption="Reported content"
        mobileRow={(r) => {
          const Icon = sourceIcons[r.source];
          return (
            <ItemContent>
              <ItemTitle className="flex items-center gap-2">
                <Icon aria-hidden className="size-4 shrink-0" />
                <Link href={open(r.id)} scroll={false} className="line-clamp-2 underline-offset-2 hover:underline">
                  {r.excerpt}
                </Link>
              </ItemTitle>
              <ItemDescription className="flex flex-wrap items-center gap-2">
                <span className="tabular">
                  {r.reportCount} {r.reportCount === 1 ? "report" : "reports"}
                </span>
                <span>{formatFromNow(r.firstReportedAt)}</span>
                {r.safety ? <StatusBadge status="rejected" label="Safety concern" size="sm" /> : null}
              </ItemDescription>
            </ItemContent>
          );
        }}
        empty={
          status === "open" && !filtered ? (
            <EmptyState
              icon={ShieldCheckIcon}
              title="No reports to review"
              description="Reported posts, comments and messages will appear here. Nothing is waiting right now."
            />
          ) : (
            <EmptyState
              icon={SearchXIcon}
              title="No reports match these filters"
              description="Change the source or clear filters."
              action={
                <ButtonLink
                  href={`/c/${slug}/admin/moderation${status === "resolved" ? "?status=resolved" : ""}`}
                  variant="outline"
                  className="h-11"
                >
                  Clear filters
                </ButtonLink>
              }
            />
          )
        }
      />

      <ModerationDetailSheet
        slug={slug}
        campId={campId}
        timeZone={timeZone}
        itemId={itemId}
        online={online}
        onClose={() => router.push(hrefWith(pathname, params, { item: null }), { scroll: false })}
      />
    </div>
  );
}

function Categories({ item }: { item: ModerationItem }) {
  return (
    <span className="flex flex-wrap gap-1">
      {item.categories.map((c) =>
        c === "safety" ? (
          <StatusBadge key={c} status="rejected" label="Safety concern" size="sm" />
        ) : (
          <Badge key={c} variant="secondary">
            {categoryLabels[c]}
          </Badge>
        ),
      )}
    </span>
  );
}

const actionText = {
  reported: "reported this",
  kept: "kept the content",
  removed: "removed the content",
  escalated: "escalated to the camp admin",
  reopened: "reopened the report",
};

function ModerationDetailSheet({
  slug,
  campId,
  timeZone,
  itemId,
  online,
  onClose,
}: {
  slug: string;
  campId: string;
  timeZone: string;
  itemId: string | null;
  online: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const mobile = useIsMobile();
  const [detail, setDetail] = useState<ModerationDetail | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<null | "decide" | "reopen">(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const load = async (id: string) => {
    const r = await moderationItemAction({ campId, itemId: id });
    if (r.ok) {
      setDetail(r.data);
      setProblem(null);
    } else
      setProblem(
        r.problem.status === 403
          ? "Moderation is for camp admins and coordinators with moderation rights."
          : "We couldn't load this report. Try again.",
      );
  };

  if (itemId !== loadedFor) {
    setLoadedFor(itemId);
    setDetail(null);
    setProblem(null);
    setNotice(null);
  }

  useEffect(() => {
    if (!itemId) return;
    const t = setTimeout(() => void load(itemId), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  const isOpen = detail ? detail.status === "open" || detail.status === "escalated" : false;

  return (
    <Sheet open={Boolean(itemId)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={mobile ? "bottom" : "right"} className={mobile ? "max-h-[90vh] rounded-t-overlay" : "w-full sm:max-w-[480px]"}>
        <SheetHeader>
          <SheetTitle className="font-heading">Report</SheetTitle>
          <SheetDescription>
            {detail ? `${sourceLabels[detail.source]}, by ${detail.author.name}` : "Loading the reported content"}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
          {problem ? (
            <Alert variant="destructive">
              <AlertDescription>{problem}</AlertDescription>
            </Alert>
          ) : !detail ? (
            <Spinner aria-label="Loading" />
          ) : (
            <>
              {notice ? (
                <Alert>
                  <AlertDescription>{notice}</AlertDescription>
                </Alert>
              ) : null}
              <section aria-label="Reported content" className="flex flex-col gap-2 rounded-card border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={statusKeys[detail.status]} label={statusLabels[detail.status]} size="sm" />
                  <span className="text-[13px] text-muted-foreground">
                    Content is{" "}
                    {detail.contentState === "live"
                      ? "still visible"
                      : detail.contentState === "removed"
                        ? "removed"
                        : "deleted by its author"}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm">{detail.content.body || detail.excerpt}</p>
                {detail.content.attachments.length > 0 ? (
                  <p className="text-[13px] text-muted-foreground">
                    Attachments: {detail.content.attachments.map((a) => a.name).join(", ")}
                  </p>
                ) : null}
                {detail.source === "wall" && detail.postId && detail.contentState === "live" ? (
                  <Link
                    href={`/c/${slug}/wall/${detail.postId}`}
                    className="text-sm font-medium text-primary underline-offset-2 hover:underline"
                  >
                    View on the wall
                  </Link>
                ) : null}
                {detail.source === "directory_profile" ? (
                  <Link
                    href={`/c/${slug}/directory/people/${encodeURIComponent(detail.targetId)}`}
                    className="text-sm font-medium text-primary underline-offset-2 hover:underline"
                  >
                    View profile
                  </Link>
                ) : null}
              </section>
              <section aria-labelledby="mod-reports" className="flex flex-col gap-2">
                <h3 id="mod-reports" className="font-heading font-semibold">
                  Reports (<span className="tabular">{detail.reports.length}</span>)
                </h3>
                <ul className="flex flex-col divide-y rounded-card border border-border">
                  {detail.reports.map((r, i) => (
                    <li key={i} className="flex flex-col gap-1 p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{r.reporter.name}</span>
                        {r.category === "safety" ? (
                          <StatusBadge status="rejected" label="Safety concern" size="sm" />
                        ) : (
                          <Badge variant="secondary">{categoryLabels[r.category]}</Badge>
                        )}
                        <time dateTime={r.createdAt} className="ms-auto tabular text-[13px] text-muted-foreground">
                          {formatInZone(r.createdAt, "datetime", timeZone)}
                        </time>
                      </div>
                      {r.details ? <p className="text-muted-foreground">{r.details}</p> : null}
                    </li>
                  ))}
                </ul>
              </section>
              <section aria-labelledby="mod-history" className="flex flex-col gap-2">
                <h3 id="mod-history" className="font-heading font-semibold">
                  History
                </h3>
                {detail.history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No decisions yet.</p>
                ) : (
                  <AuditTimeline
                    timeZone={timeZone}
                    entries={detail.history.map((h) => ({
                      id: h.id,
                      actor: h.actor.name,
                      action: actionText[h.action],
                      at: h.at,
                      reason: h.reason,
                    }))}
                  />
                )}
              </section>
            </>
          )}
        </div>
        {detail ? (
          <div className="flex flex-col gap-2 border-t border-border p-4">
            {!online ? <p className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to moderate.</p> : null}
            {isOpen ? (
              <Button className="h-11" disabled={!online} onClick={() => setMode("decide")}>
                Decide
              </Button>
            ) : detail.viewer.canReopen ? (
              <Button variant="outline" className="h-11" disabled={!online} onClick={() => setMode("reopen")}>
                Reopen
              </Button>
            ) : null}
          </div>
        ) : null}
        {detail ? (
          <DecisionDialog
            mode={mode}
            detail={detail}
            onOpenChange={(o) => !o && setMode(null)}
            onDone={async (message, conflict) => {
              setMode(null);
              if (conflict) {
                await load(detail.id);
                setNotice(conflict);
                router.refresh();
                return;
              }
              toast.add({ title: message, type: "success" });
              router.refresh();
              onClose();
            }}
            campId={campId}
            slug={slug}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function DecisionDialog({
  mode,
  detail,
  campId,
  slug,
  onOpenChange,
  onDone,
}: {
  mode: null | "decide" | "reopen";
  detail: ModerationDetail;
  campId: string;
  slug: string;
  onOpenChange: (o: boolean) => void;
  onDone: (message: string, conflict?: string) => void;
}) {
  const router = useRouter();
  const [action, setAction] = useState<"keep" | "remove" | "escalate" | null>(null);
  const [reason, setReason] = useState("");
  const [notify, setNotify] = useState(true);
  const [errors, setErrors] = useState<{ action?: string; reason?: string; form?: string }>({});
  const [pending, setPending] = useState(false);
  const canEscalate = detail.viewer.canEscalate || (detail.safety && detail.viewer.canEscalate);
  const options = [
    { value: "keep", title: "Keep content", description: "Dismiss the reports. The content stays." },
    { value: "remove", title: "Remove content", description: "Hide it for everyone and tell the author why." },
    ...(canEscalate ? [{ value: "escalate", title: "Escalate to camp admin", description: "A camp admin decides." }] : []),
  ];

  const close = (o: boolean) => {
    if (pending) return;
    if (!o) {
      setAction(null);
      setReason("");
      setErrors({});
      setNotify(true);
    }
    onOpenChange(o);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (mode === "decide" && !action) next.action = "Choose what to do with this content.";
    if (reason.trim().length < 5) next.reason = "Give a reason of at least 5 characters.";
    else if (reason.trim().length > 500) next.reason = "Keep the reason under 500 characters.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setPending(true);
    const r =
      mode === "reopen"
        ? await reopenModerationAction({ campId, itemId: detail.id, slug, reason })
        : await decideModerationAction({
            campId,
            itemId: detail.id,
            slug,
            version: detail.version,
            action,
            reason,
            notifyAuthor: action === "remove" ? notify : undefined,
          });
    setPending(false);
    if (!r.ok) {
      if (r.problem.code === "already_decided") {
        const cur = r.problem.current as { by?: string; at?: string } | undefined;
        close(false);
        return onDone("", `${cur?.by ?? "Another moderator"} already decided this report ${cur?.at ? formatFromNow(cur.at) : "just now"}.`);
      }
      if (r.problem.status === 403) {
        setErrors({ form: "Moderation is for camp admins and coordinators with moderation rights." });
        router.refresh();
        return;
      }
      return setErrors({ form: r.problem.errors?.[0]?.message ?? r.problem.detail ?? "Not saved. Try again." });
    }
    const message =
      mode === "reopen"
        ? "Report reopened"
        : action === "keep"
          ? "Content kept"
          : action === "remove"
            ? "Content removed"
            : "Escalated to camp admin";
    close(false);
    onDone(message);
  };

  return (
    <ResponsiveDialog
      open={mode !== null}
      onOpenChange={close}
      title={mode === "reopen" ? "Reopen this report" : "Decide on this report"}
      description="Your reason is kept in the report's history."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="mod-decision" className="h-11" disabled={pending} aria-busy={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            {mode === "reopen" ? "Reopen" : "Save decision"}
          </Button>
        </>
      }
    >
      <form id="mod-decision" noValidate onSubmit={submit} className="flex flex-col gap-4">
        {mode === "decide" ? (
          <FieldSet data-invalid={Boolean(errors.action)}>
            <FieldLegend variant="label" id="mod-decision-legend">
              Decision
            </FieldLegend>
            <RadioGroup aria-labelledby="mod-decision-legend" value={action} onValueChange={(v) => setAction(v as typeof action)}>
              {options.map((o) => (
                <Field key={o.value} orientation="horizontal">
                  <RadioGroupItem value={o.value} aria-labelledby={`mod-opt-${o.value}`} />
                  <FieldLabel id={`mod-opt-${o.value}`} className="flex flex-col items-start gap-0.5 font-normal">
                    <span className="font-medium">{o.title}</span>
                    <span className="text-[13px] text-muted-foreground">{o.description}</span>
                  </FieldLabel>
                </Field>
              ))}
            </RadioGroup>
            {errors.action ? <FieldError>{errors.action}</FieldError> : null}
          </FieldSet>
        ) : null}
        <Field data-invalid={Boolean(errors.reason)}>
          <FieldLabel htmlFor="mod-reason">Reason</FieldLabel>
          <Textarea
            id="mod-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={Boolean(errors.reason)}
          />
          {errors.reason ? <FieldError>{errors.reason}</FieldError> : null}
        </Field>
        {mode === "decide" && action === "remove" ? (
          <Field orientation="horizontal">
            <Switch id="mod-notify" aria-labelledby="mod-notify-l" checked={notify} onCheckedChange={setNotify} />
            <FieldLabel id="mod-notify-l" htmlFor="mod-notify">
              Tell the author why
            </FieldLabel>
          </Field>
        ) : null}
        {errors.form ? (
          <Alert variant="destructive">
            <AlertDescription>{errors.form}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}
