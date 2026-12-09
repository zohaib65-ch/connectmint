"use client";

// FIN-05 Receipt center: tabs, table (Item rows on phones) and the receipt detail dialog opened by ?receipt=.

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckIcon, FileSearchIcon, InboxIcon, LinkIcon, PencilIcon, ReceiptIcon, Trash2Icon, UnlinkIcon, XIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { MetaLine } from "@/components/shared/display/MetaLine";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AuditEntry, Receipt, ReceiptWithDuplicates } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { deleteReceiptAction, reviewReceiptAction, unlinkReceiptAction } from "../../actions";
import { newKey, OfflineNotice, problemText, toTimeline, useOffline } from "../CShared";
import { DuplicateReceiptAlert, ReceiptBadges, ReceiptPreview, ReceiptThumb } from "./ReceiptBits";
import { EditReceiptDialog, LinkReceiptDialog, RejectReceiptDialog } from "./ReceiptDialogs";
import { UploadReceiptsButton } from "./UploadReceipts";

export type ReceiptTab = "needs_review" | "unlinked" | "duplicates" | "all" | "mine";

type Ctx = {
  campId: string;
  base: string;
  meId: string;
  full: boolean;
  timeZone: string;
  canUpload: boolean;
  prohibitSelfApproval: boolean;
  currencies: string[];
  baseCurrency: string;
  today: string;
};

const STATUS_OPTIONS = [
  { value: "needs_review", label: "Needs review" },
  { value: "reviewed", label: "Reviewed" },
  { value: "rejected", label: "Rejected" },
];

export function ReceiptHeaderActions({ ctx }: { ctx: Ctx }) {
  return (
    <span className="flex flex-wrap gap-2">
      <FilterSheet keys={["status", "q"]} description="Narrow the receipts list.">
        {(draft, set) => (
          <>
            <Field>
              <FieldLabel htmlFor="receipt-q">Vendor or receipt number</FieldLabel>
              <Input placeholder="Search receipts" id="receipt-q" value={draft.q ?? ""} onChange={(e) => set("q", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="receipt-status">Status</FieldLabel>
              <Select items={STATUS_OPTIONS} value={draft.status || null} onValueChange={(v) => set("status", (v as string | null) ?? "")}>
                <SelectTrigger id="receipt-status" className="w-full">
                  <SelectValue placeholder="Any status" />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
      </FilterSheet>
      {ctx.canUpload ? (
        <UploadReceiptsButton campId={ctx.campId} base={ctx.base} currencies={ctx.currencies} baseCurrency={ctx.baseCurrency} today={ctx.today} />
      ) : null}
    </span>
  );
}

export function ReceiptTabs({ ctx, tab }: { ctx: Ctx; tab: ReceiptTab }) {
  const tabs = ctx.full
    ? [
        { id: "needs_review", label: "Needs review" },
        { id: "unlinked", label: "Unlinked" },
        { id: "duplicates", label: "Possible duplicates" },
        { id: "all", label: "All" },
      ]
    : [{ id: "mine", label: "My receipts" }];
  return (
    <NavTabs
      label="Receipt lists"
      active={tab}
      scroll={false}
      tabs={tabs.map((t) => ({ ...t, href: `${ctx.base}/finance/receipts?tab=${t.id}` }))}
    />
  );
}

export function ReceiptList({
  ctx,
  tab,
  rows,
  total,
  page,
  pageSize,
  filtered,
}: {
  ctx: Ctx;
  tab: ReceiptTab;
  rows: Receipt[];
  total: number;
  page: number;
  pageSize: number;
  filtered: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const open = (id: string) => hrefWith(pathname, params, { receipt: id });
  const linkedTo = (r: Receipt) => (r.links.length ? r.links.map((l) => l.reference).join(", ") : "Not linked");

  const columns: DataColumn<Receipt>[] = [
    { id: "thumb", header: "Receipt", cell: (r) => <ReceiptThumb receipt={r} /> },
    {
      id: "vendor",
      header: "Vendor",
      cell: (r) => (
        <Link href={open(r.id)} scroll={false} className="font-medium underline-offset-2 hover:underline">
          {r.vendor}
        </Link>
      ),
    },
    { id: "date", header: "Receipt date", cell: (r) => <DateText value={r.receiptDate} format="date" timeZone="UTC" /> },
    { id: "amount", header: "Amount", align: "end", cell: (r) => <MoneyText value={r.amount} /> },
    { id: "by", header: "Uploaded by", cell: (r) => r.uploadedBy.name },
    { id: "linked", header: "Linked to", cell: (r) => <span className={r.links.length ? "" : "text-muted-foreground"}>{linkedTo(r)}</span> },
    { id: "status", header: "Status", cell: (r) => <ReceiptBadges receipt={r} /> },
  ];

  const empty = filtered ? (
    <EmptyState icon={FileSearchIcon} title="No receipts match" description="No receipts match these filters. Clear filters to see them all." />
  ) : tab === "needs_review" ? (
    <EmptyState icon={InboxIcon} title="Nothing to review" description="Nothing to review. New receipts appear here when someone uploads them." />
  ) : tab === "duplicates" ? (
    <EmptyState icon={InboxIcon} title="No possible duplicates" description="No possible duplicates. We check every upload against earlier receipts." />
  ) : tab === "unlinked" ? (
    <EmptyState icon={InboxIcon} title="Every receipt is linked" description="Receipts that aren't linked to an expense or request show here." />
  ) : (
    <EmptyState
      icon={ReceiptIcon}
      title="No receipts yet"
      description="Receipts show here. You haven't uploaded any yet."
      action={
        ctx.canUpload ? (
          <UploadReceiptsButton campId={ctx.campId} base={ctx.base} currencies={ctx.currencies} baseCurrency={ctx.baseCurrency} today={ctx.today} />
        ) : undefined
      }
    />
  );

  return (
    <DataTable
      caption="Receipts"
      columns={columns}
      rows={rows}
      getRowId={(r) => r.id}
      page={page}
      pageSize={pageSize}
      total={total}
      empty={empty}
      mobileRow={(r) => (
        <>
          <ItemMedia>
            <ReceiptThumb receipt={r} />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle>
              <Link href={open(r.id)} scroll={false} className="truncate after:absolute after:inset-0">
                {r.vendor}
              </Link>
            </ItemTitle>
            <ItemDescription>
              <MetaLine>
                <MoneyText value={r.amount} />
                <DateText value={r.receiptDate} format="date" timeZone="UTC" />
              </MetaLine>
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <ReceiptBadges receipt={r} />
          </ItemActions>
        </>
      )}
    />
  );
}

type DetailResult = { ok: true; receipt: ReceiptWithDuplicates; audit: AuditEntry[] } | { ok: false; problem: Problem };

/** Detail dialog driven by ?receipt=; closing drops the param. */
export function ReceiptDetailDialog({ ctx, detail }: { ctx: Ctx; detail: DetailResult | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const close = () => router.push(hrefWith(pathname, params, { receipt: null }), { scroll: false });
  if (!detail) return null;
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && close()}
      title={detail.ok ? detail.receipt.vendor : "Receipt"}
      description={detail.ok ? detail.receipt.fileName : undefined}
    >
      {detail.ok ? (
        <ReceiptDetail ctx={ctx} receipt={detail.receipt} audit={detail.audit} onDeleted={close} />
      ) : detail.problem.status === 403 || detail.problem.status === 404 ? (
        <PermissionDenied reason="You can only open your own receipts." backHref={`${ctx.base}/finance/receipts`} backLabel="Back to receipts" />
      ) : (
        <ErrorState title="We couldn't load this receipt" description="Try again." requestId={detail.problem.requestId} onRetry={() => router.refresh()} />
      )}
    </ResponsiveDialog>
  );
}

type Open = "edit" | "reject" | "link" | null;

function ReceiptDetail({ ctx, receipt, audit, onDeleted }: { ctx: Ctx; receipt: ReceiptWithDuplicates; audit: AuditEntry[]; onDeleted: () => void }) {
  const router = useRouter();
  const offline = useOffline();
  const [dialog, setDialog] = useState<Open>(null);
  const [reviewing, startReview] = useTransition();
  const mine = receipt.uploadedBy.id === ctx.meId;
  const needsReview = receipt.status === "needs_review";
  const canEdit = needsReview && (ctx.full || mine);
  const canLink = ctx.full || mine;
  const canDelete = mine && needsReview && receipt.links.length === 0;
  const selfBlocked = ctx.prohibitSelfApproval && mine;
  const earlier = receipt.duplicate?.ofReceiptId;
  const earlierHref = earlier ? `${ctx.base}/finance/receipts?tab=all&receipt=${earlier}` : undefined;

  const fail = (title: string, p: Problem) => {
    toast.add({ title, description: problemText(p), type: "error" });
    router.refresh();
  };

  const markReviewed = () =>
    startReview(async () => {
      const res = await reviewReceiptAction(ctx.campId, receipt.id, { outcome: "reviewed" }, receipt.version, newKey());
      if (res.ok) {
        toast.add({ title: "Receipt reviewed", type: "success" });
        router.refresh();
      } else fail("Receipt not reviewed", res.problem);
    });

  const meta = [
    { label: "Vendor", value: receipt.vendor },
    { label: "Receipt date", value: <DateText value={receipt.receiptDate} format="dateLong" timeZone="UTC" /> },
    { label: "Amount", value: <MoneyText value={receipt.amount} emphasis /> },
    ...(receipt.taxAmount ? [{ label: "Tax", value: <MoneyText value={receipt.taxAmount} /> }] : []),
    ...(receipt.receiptNumber ? [{ label: "Receipt number", value: receipt.receiptNumber }] : []),
    { label: "Uploaded by", value: receipt.uploadedBy.name },
    { label: "Uploaded", value: <DateText value={receipt.uploadedAt} format="datetime" timeZone={ctx.timeZone} /> },
    ...(receipt.notes ? [{ label: "Notes", value: receipt.notes }] : []),
    { label: "Status", value: <ReceiptBadges receipt={receipt} /> },
    ...(receipt.review
      ? [
          {
            label: receipt.review.outcome === "reviewed" ? "Reviewed by" : "Rejected by",
            value: (
              <span>
                {receipt.review.by.name}, <DateText value={receipt.review.at} format="datetime" timeZone={ctx.timeZone} />
                {receipt.review.reason ? <span className="block text-muted-foreground">{receipt.review.reason}</span> : null}
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4 pb-2">
      <OfflineNotice message="You're offline. Connect to upload or review receipts." />
      <div className="grid gap-4 md:grid-cols-2">
        <ReceiptPreview receipt={receipt} />
        <MetaList items={meta} />
      </div>
      {receipt.duplicate || receipt.possibleDuplicates.length ? (
        <DuplicateReceiptAlert
          matchedOn={receipt.duplicate?.matchedOn ?? "details"}
          earlierHref={earlierHref ?? (receipt.possibleDuplicates[0] ? `${ctx.base}/finance/receipts?tab=all&receipt=${receipt.possibleDuplicates[0].receiptId}` : undefined)}
          reason={receipt.duplicateReason ?? receipt.duplicate?.reason}
          matches={receipt.possibleDuplicates}
        />
      ) : null}

      <section aria-labelledby="receipt-links" className="flex flex-col gap-2">
        <h3 id="receipt-links" className="font-medium">
          Linked to
        </h3>
        {receipt.links.length === 0 ? <p className="text-sm text-muted-foreground">Not linked to an expense or request.</p> : null}
        <ul className="flex flex-col gap-2">
          {receipt.links.map((l) => {
            const href = l.targetType === "expense" ? `${ctx.base}/finance/expenses/${l.targetId}` : `${ctx.base}/finance/requests/${l.targetId}`;
            const blocked = l.targetType === "expense" && receipt.supportsPayment;
            return (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={href} className="underline underline-offset-2">
                  {l.reference}
                </Link>
                {canLink ? (
                  blocked ? (
                    <Tooltip>
                      <TooltipTrigger render={<span tabIndex={0} />}>
                        <Button variant="ghost" className="h-11" disabled>
                          <UnlinkIcon aria-hidden /> Unlink
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>This receipt supports a recorded payment. Reverse the payment in Audit history first.</TooltipContent>
                    </Tooltip>
                  ) : (
                    <ConfirmDialog
                      trigger={
                        <Button variant="ghost" className="h-11" disabled={offline}>
                          <UnlinkIcon aria-hidden /> Unlink
                        </Button>
                      }
                      title={`Unlink from ${l.reference}?`}
                      description="The receipt stays in the receipt center and can be linked again."
                      confirmLabel="Unlink"
                      onConfirm={async () => {
                        const res = await unlinkReceiptAction(ctx.campId, receipt.id, l.id, newKey());
                        if (res.ok) toast.add({ title: "Receipt unlinked", type: "success" });
                        else
                          toast.add({
                            title: "Receipt not unlinked",
                            description: /supports/.test(res.problem.detail ?? "")
                              ? "This receipt supports a recorded payment. Reverse the payment in Audit history first."
                              : problemText(res.problem),
                            type: "error",
                          });
                        router.refresh();
                      }}
                    />
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        {ctx.full && needsReview ? (
          selfBlocked ? (
            <Tooltip>
              <TooltipTrigger render={<span tabIndex={0} />}>
                <Button className="h-11" disabled>
                  <CheckIcon aria-hidden /> Mark reviewed
                </Button>
              </TooltipTrigger>
              <TooltipContent>You uploaded this receipt. Someone else needs to review it.</TooltipContent>
            </Tooltip>
          ) : (
            <Button className="h-11" onClick={markReviewed} disabled={reviewing || offline} aria-busy={reviewing}>
              {reviewing ? <Spinner /> : <CheckIcon aria-hidden />} Mark reviewed
            </Button>
          )
        ) : null}
        {ctx.full && needsReview ? (
          <Button variant="outline" className="h-11" onClick={() => setDialog("reject")} disabled={offline}>
            <XIcon aria-hidden /> Reject receipt
          </Button>
        ) : null}
        {canEdit ? (
          <Button variant="outline" className="h-11" onClick={() => setDialog("edit")} disabled={offline}>
            <PencilIcon aria-hidden /> Edit details
          </Button>
        ) : null}
        {canLink ? (
          <Button variant="outline" className="h-11" onClick={() => setDialog("link")} disabled={offline}>
            <LinkIcon aria-hidden /> Link to expense or request
          </Button>
        ) : null}
        {canDelete ? (
          <ConfirmDialog
            tone="destructive"
            trigger={
              <Button variant="ghost" className="h-11 text-destructive" disabled={offline}>
                <Trash2Icon aria-hidden /> Delete receipt
              </Button>
            }
            title="Delete this receipt?"
            description="The file and its details are removed. This can't be undone."
            confirmLabel="Delete receipt"
            onConfirm={async () => {
              const res = await deleteReceiptAction(ctx.campId, receipt.id, newKey());
              if (!res.ok) {
                fail("Receipt not deleted", res.problem);
                return;
              }
              toast.add({ title: "Receipt deleted", type: "success" });
              onDeleted();
              router.refresh();
            }}
          />
        ) : null}
      </div>

      {audit.length ? (
        <section aria-labelledby="receipt-history" className="flex flex-col gap-2">
          <h3 id="receipt-history" className="font-medium">
            History
          </h3>
          <AuditTimeline entries={toTimeline(audit)} timeZone={ctx.timeZone} />
        </section>
      ) : null}

      {dialog === "edit" ? (
        <EditReceiptDialog campId={ctx.campId} receipt={receipt} currencies={ctx.currencies} today={ctx.today} onClose={() => setDialog(null)} />
      ) : dialog === "reject" ? (
        <RejectReceiptDialog campId={ctx.campId} receipt={receipt} onClose={() => setDialog(null)} />
      ) : dialog === "link" ? (
        <LinkReceiptDialog campId={ctx.campId} receipt={receipt} full={ctx.full} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}
