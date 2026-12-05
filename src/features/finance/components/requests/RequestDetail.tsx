"use client";

// FIN-03 Request / reimbursement detail: summary, impact, description, line items, receipts, approval route,
// comments and immutable history. Decisions live in DecisionControls.

import { DataTable } from "@/components/shared/data/DataTable";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangleIcon, FileTextIcon, MessageSquareIcon, ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { TextareaField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { ApprovalTimeline, AuditTimeline, type Stage, type StageState } from "@/components/shared/data/timelines";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { useOnline } from "@/hooks/use-online";
import type { AuditEntry, FinanceComment, FinanceRequest, LineItem, ReceiptSummary, StepStatus } from "@/lib/api/domains/finance/types";
import { addCommentAction, loadCommentsAction } from "../../actions";
import { approverRoleLabels, auditActionLabel, receiptStatusBadge, requestTypeLabels } from "../../labels";
import { ReceiptPreview } from "../receipts/ReceiptBits";
import { newKey } from "../BClient";
import { CurrencyAmount } from "../BShared";
import { useRequestActions, type DetailAlert } from "./DecisionControls";

const stageState: Record<StepStatus, StageState> = {
  approved: "done",
  current: "current",
  pending: "upcoming",
  rejected: "rejected",
  changes_requested: "rejected",
};

function stages(request: FinanceRequest): Stage[] {
  return request.route.map((s) => {
    const last = s.approvals.at(-1);
    const label =
      approverRoleLabels[s.approverRole] +
      (s.required > 1 ? ` (${s.approvals.filter((a) => a.decision === "approve").length} of ${s.required} approvals)` : "");
    return {
      id: String(s.index),
      label,
      state: stageState[s.status],
      ...(s.approvals.length ? { actor: s.approvals.map((a) => a.by.name).join(", ") } : {}),
      ...(last ? { at: last.at } : {}),
      ...(last?.comment ? { comment: last.comment } : {}),
    };
  });
}

const show = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

function auditEntries(entries: AuditEntry[]) {
  return entries.map((e) => {
    const keys = [...new Set([...Object.keys(e.before ?? {}), ...Object.keys(e.after ?? {})])];
    return {
      id: e.id,
      actor: e.actor.name,
      action: auditActionLabel(e.action),
      at: e.occurredAt,
      ...(e.reason ? { reason: e.reason } : {}),
      ...(keys.length ? { change: keys.map((k) => ({ field: k, from: show(e.before?.[k]), to: show(e.after?.[k]) })) } : {}),
      ...(e.reversalOf ? { reversalOf: e.reversalOf } : {}),
    };
  });
}

function ReceiptRow({ receipt, onOpen }: { receipt: ReceiptSummary; onOpen: () => void }) {
  return (
    <Attachment>
      <AttachmentMedia>
        <FileTextIcon aria-hidden />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{receipt.fileName}</AttachmentTitle>
        <AttachmentDescription>
          {receipt.vendor}, <MoneyText value={receipt.amount} />, <DateText value={receipt.receiptDate} format="date" timeZone="UTC" />
        </AttachmentDescription>
        <span className="mt-1 flex flex-wrap gap-1">
          <StatusBadge {...receiptStatusBadge[receipt.status]} size="sm" />
          {receipt.duplicate ? <StatusBadge status="pending" label="Possible duplicate" size="sm" /> : null}
        </span>
      </AttachmentContent>
      <AttachmentTrigger aria-label={`Open ${receipt.fileName}`} onClick={onOpen} />
    </Attachment>
  );
}

const commentSchema = z.object({
  body: z.string().trim().min(1, "Write a comment before sending.").max(2000, "Keep the comment under 2,000 characters."),
});

function Comments({
  campId,
  requestId,
  timeZone,
  canComment,
  initial,
  cursor,
}: {
  campId: string;
  requestId: string;
  timeZone: string;
  canComment: boolean;
  initial: FinanceComment[];
  cursor: string | null;
}) {
  const router = useRouter();
  const online = useOnline();
  const [extra, setExtra] = useState<FinanceComment[]>([]);
  const [next, setNext] = useState(cursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(newKey);
  const form = useForm<{ body: string }>({ resolver: zodResolver(commentSchema), defaultValues: { body: "" } });
  const items = [...initial, ...extra.filter((e) => !initial.some((i) => i.id === e.id))];
  const send = form.handleSubmit(async (v) => {
    setError(null);
    const res = await addCommentAction(campId, requestId, v.body, key);
    if (res.ok) {
      form.reset({ body: "" });
      setKey(newKey());
      router.refresh();
    } else setError(res.problem.detail ?? "We couldn't add your comment. Try again.");
  });
  const more = async () => {
    setLoading(true);
    const res = await loadCommentsAction(campId, requestId, next);
    setLoading(false);
    if (res.ok) {
      setExtra((e) => [...e, ...res.data.items]);
      setNext(res.data.nextCursor);
    }
  };
  return (
    <SectionCard title="Comments">
      {items.length ? (
        <ItemGroup className="gap-2">
          {items.map((c) => (
            <Item key={c.id} variant="muted" size="sm">
              <ItemContent>
                <ItemTitle>
                  {c.author.name}
                  <span className="text-[13px] font-normal text-muted-foreground">
                    <DateText value={c.createdAt} format="relative" timeZone={timeZone} />
                  </span>
                </ItemTitle>
                <ItemDescription className="line-clamp-none whitespace-pre-wrap text-foreground">{c.body}</ItemDescription>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      ) : (
        <EmptyState
          icon={MessageSquareIcon}
          title="No comments yet"
          description="Comments show here. Ask a question or leave a note for the submitter."
        />
      )}
      {next ? (
        <Button variant="ghost" className="mt-2 h-11" onClick={more} disabled={loading}>
          Load earlier comments
        </Button>
      ) : null}
      {canComment ? (
        <form onSubmit={send} noValidate className="mt-4 space-y-3">
          <TextareaField name="body" control={form.control} label="Comment" rows={3} />
          {error ? (
            <Alert variant="destructive" className="bg-destructive-soft">
              <AlertDescription className="text-foreground">{error}</AlertDescription>
            </Alert>
          ) : null}
          <SubmitButton
            className="h-11"
            pending={form.formState.isSubmitting}
            disabled={!online}
            disabledReason={online ? undefined : "You're offline. Reconnect to comment."}
          >
            Add comment
          </SubmitButton>
        </form>
      ) : null}
    </SectionCard>
  );
}

export function RequestDetail({
  campId,
  base,
  timeZone,
  meId,
  full,
  request: r,
  comments,
  commentsCursor,
  audit,
}: {
  campId: string;
  base: string;
  timeZone: string;
  meId: string;
  full: boolean;
  request: FinanceRequest;
  comments: FinanceComment[];
  commentsCursor: string | null;
  audit: AuditEntry[];
}) {
  const [alert, setAlert] = useState<DetailAlert>(null);
  const [preview, setPreview] = useState<ReceiptSummary | null>(null);
  const actions = useRequestActions({ campId, base, timeZone, request: r, onAlert: setAlert });
  const mine = r.submittedBy.id === meId;
  const decider =
    r.allowedActions.some((a) => a === "approve" || a === "reject" || a === "request_changes") ||
    r.blockedActions.some((b) => b.action === "approve");
  const showImpact = !!r.impact && (decider || full);
  const overdraw = r.impact && r.impact.availableAfter.amountMinor < 0;

  const summary = [
    { label: "Type", value: requestTypeLabels[r.type] },
    { label: "Amount", value: <CurrencyAmount amount={r.amount} baseAmount={r.baseAmount} rate={r.rate} emphasis /> },
    { label: "Committee", value: r.committee.name },
    { label: "Budget line", value: r.allocation.name },
    ...(r.payee ? [{ label: "Payee", value: r.payee }] : []),
    ...(r.neededBy ? [{ label: "Needed by", value: <DateText value={r.neededBy} format="date" timeZone="UTC" /> }] : []),
    ...(r.event
      ? [
          {
            label: "Linked event",
            value: (
              <Link href={`${base}/events/${r.event.id}`} className="underline underline-offset-2">
                {r.event.title}
              </Link>
            ),
          },
        ]
      : []),
    {
      label: "Submitted by",
      value: r.submittedAt ? (
        <span>
          {r.submittedBy.name} on <DateText value={r.submittedAt} format="date" timeZone={timeZone} />
        </span>
      ) : (
        `${r.submittedBy.name} (not submitted yet)`
      ),
    },
  ];

  return (
    <div className={actions.mobileBar ? "pb-24 lg:pb-0" : undefined}>
      {alert ? (
        <Alert
          variant={alert.tone === "danger" ? "destructive" : "default"}
          className={alert.tone === "danger" ? "mb-4 bg-destructive-soft" : "mb-4 bg-attention-soft"}
        >
          <AlertTriangleIcon aria-hidden />
          <AlertDescription className="text-foreground">{alert.text}</AlertDescription>
        </Alert>
      ) : null}
      {mine && r.status === "changes_requested" && r.latestChangeRequest ? (
        <Alert className="mb-4 bg-attention-soft">
          <AlertTitle>{r.latestChangeRequest.by.name} asked for changes</AlertTitle>
          <AlertDescription className="text-foreground">&ldquo;{r.latestChangeRequest.comment}&rdquo;</AlertDescription>
        </Alert>
      ) : null}
      <div className={mainSideGrid}>
        <div className="flex min-w-0 flex-col gap-6">
          <SectionCard title="Summary">
            <MetaList items={summary} />
          </SectionCard>

          {showImpact ? (
            <div className="lg:hidden">
              <Impact r={r} overdraw={!!overdraw} />
            </div>
          ) : null}

          <SectionCard title="Description">
            <p className="text-sm whitespace-pre-wrap">{r.description}</p>
          </SectionCard>

          {r.lineItems.length ? (
            <SectionCard title="Line items">
              <DataTable
                columns={[
                  { id: "item", header: "Item", className: "whitespace-normal", cell: (l: LineItem) => l.description },
                  { id: "amount", header: "Amount", align: "end", cell: (l: LineItem) => <MoneyText value={l.amount} /> },
                ]}
                rows={r.lineItems}
                getRowId={(l) => l.id}
                footer={{ item: "Total", amount: <MoneyText value={r.amount} emphasis /> }}
                mobile="table"
                bare
              />
            </SectionCard>
          ) : null}

          <SectionCard title="Receipts">
            {r.receipts.length ? (
              <div className="space-y-3">
                {r.receipts
                  .filter((x) => x.duplicate)
                  .map((x) => (
                    <Alert key={`dup-${x.id}`} className="bg-attention-soft">
                      <AlertTriangleIcon aria-hidden />
                      <AlertTitle>{x.fileName} may be a duplicate</AlertTitle>
                      <AlertDescription className="text-foreground">
                        {x.duplicate!.matchedOn === "file"
                          ? "The same file was uploaded before."
                          : "Another receipt has the same vendor, amount and date."}
                        {x.duplicate!.reason ? ` Submitter's reason: "${x.duplicate!.reason}"` : " No reason was given."}
                      </AlertDescription>
                    </Alert>
                  ))}
                <AttachmentGroup>
                  {r.receipts.map((x) => (
                    <ReceiptRow key={x.id} receipt={x} onOpen={() => setPreview(x)} />
                  ))}
                </AttachmentGroup>
              </div>
            ) : mine && r.status === "draft" ? (
              <EmptyState
                icon={ReceiptIcon}
                title="No receipts yet"
                description="Add receipts so approvers can check the amount."
                action={
                  r.allowedActions.includes("edit") ? (
                    <ButtonLink href={`${base}/finance/requests/new?edit=${r.id}`} variant="outline" className="h-11">
                      Edit request
                    </ButtonLink>
                  ) : undefined
                }
              />
            ) : (
              <EmptyState icon={ReceiptIcon} title="No receipts" description="Receipts show here. None were attached." />
            )}
          </SectionCard>

          {r.expenseId && (r.status === "approved" || r.status === "partially_paid" || r.status === "paid") ? (
            <SectionCard
              title="Expense"
              action={
                full ? (
                  <ButtonLink href={`${base}/finance/expenses/${r.expenseId}`} variant="outline" className="h-11">
                    Open expense
                  </ButtonLink>
                ) : undefined
              }
            >
              <MetaList
                items={[
                  ...(r.paid ? [{ label: "Paid", value: <MoneyText value={r.paid} /> }] : []),
                  ...(r.outstanding ? [{ label: "Outstanding", value: <MoneyText value={r.outstanding} emphasis /> }] : []),
                ]}
              />
            </SectionCard>
          ) : null}

          <Comments
            campId={campId}
            requestId={r.id}
            timeZone={timeZone}
            canComment={r.allowedActions.includes("comment")}
            initial={comments}
            cursor={commentsCursor}
          />

          <SectionCard title="History">
            {audit.length ? (
              <AuditTimeline entries={auditEntries(audit)} timeZone={timeZone} />
            ) : (
              <p className="text-sm text-muted-foreground">Changes to this request show here.</p>
            )}
          </SectionCard>
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-20">
          {showImpact ? (
            <div className="hidden lg:block">
              <Impact r={r} overdraw={!!overdraw} />
            </div>
          ) : null}
          {actions.panel ? <SectionCard title="Actions">{actions.panel}</SectionCard> : null}
          {r.route.length ? (
            <SectionCard title="Approval route">
              <ApprovalTimeline stages={stages(r)} timeZone={timeZone} />
            </SectionCard>
          ) : null}
        </aside>
      </div>
      {actions.mobileBar}
      {actions.element}
      {preview ? (
        <ResponsiveDialog
          open
          onOpenChange={(o) => !o && setPreview(null)}
          title={preview.fileName}
          description="Receipt preview and details"
        >
          <div className="mb-4">
            <ReceiptPreview receipt={{ ...preview, url: preview.fileUrl }} />
          </div>
          <MetaList
            items={[
              { label: "Vendor", value: preview.vendor },
              { label: "Receipt date", value: <DateText value={preview.receiptDate} format="date" timeZone="UTC" /> },
              { label: "Amount", value: <MoneyText value={preview.amount} /> },
              { label: "Status", value: <StatusBadge {...receiptStatusBadge[preview.status]} size="sm" /> },
              ...(preview.duplicate ? [{ label: "Possible duplicate", value: preview.duplicate.reason ?? "No reason given" }] : []),
            ]}
          />
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

function Impact({ r, overdraw }: { r: FinanceRequest; overdraw: boolean }) {
  if (!r.impact) return null;
  return (
    <SectionCard title="Budget impact">
      <MetaList
        items={[
          { label: `${r.allocation.name} available now`, value: <MoneyText value={r.impact.availableNow} /> },
          { label: "Available after approval", value: <MoneyText value={r.impact.availableAfter} emphasis /> },
        ]}
      />
      {overdraw ? (
        <Alert variant="destructive" className="mt-3 bg-destructive-soft">
          <AlertTriangleIcon aria-hidden />
          <AlertDescription className="text-foreground">
            Approving would take {r.allocation.name} over budget. Ask a finance officer to adjust the allocation first.
          </AlertDescription>
        </Alert>
      ) : null}
    </SectionCard>
  );
}
