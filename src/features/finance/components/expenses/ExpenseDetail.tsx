"use client";

// FIN-08 Expense detail: balances, details, payments (reversed ones flagged), refunds, receipts and history, with
// Record payment, Record refund, Cancel commitment and Link receipt. Closed years disable every action.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BanIcon, LinkIcon, MoreHorizontalIcon, ReceiptIcon, Undo2Icon, WalletIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MetaLine } from "@/components/shared/display/MetaLine";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Attachment, AttachmentContent, AttachmentDescription, AttachmentGroup, AttachmentMedia, AttachmentTitle } from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import type { AuditEntry, Expense, FiscalYear } from "@/lib/api/domains/finance/types";
import { expenseSourceLabels, paymentMethodLabels, receiptStatusBadge } from "../../labels";
import { CurrencyAmount, OfflineNotice, toTimeline, useOffline } from "../CShared";
import { CancelCommitmentDialog, LinkExpenseReceiptDialog, PaymentDialog, RefundDialog, type Settle } from "./ExpenseDialogs";

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  today: string;
  baseCurrency: string;
  expense: Expense;
  audit: AuditEntry[];
  years: FiscalYear[];
};

type Open = "payment" | "refund" | "cancel" | "link" | null;

export function ExpenseDetail({ campId, base, timeZone, today, baseCurrency, expense: e, audit, years }: Props) {
  const router = useRouter();
  const offline = useOffline();
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const year = years.find((y) => y.id === e.fiscalYearId);
  const closed = year?.status === "closed";
  const blocked = closed ? `${year?.name ?? "This year"} is closed. Record this in the current year.` : null;
  const canPay = e.outstanding.amountMinor > 0 && e.status !== "cancelled" && !e.readOnly;
  const canRefund = e.paid.amountMinor - e.refunded.amountMinor > 0 && !e.readOnly;
  const canCancel = canPay;
  const disabled = Boolean(blocked) || offline;

  const settle: Settle = (o) => {
    setOpen(null);
    if (o.ok) {
      setNotice(null);
      toast.add({ title: o.toast, type: "success" });
    } else setNotice(o.notice);
    router.refresh();
  };

  const sourceHref =
    e.source.type === "request" && e.source.id
      ? `${base}/finance/requests/${e.source.id}`
      : e.source.type === "event" && e.source.id
        ? `${base}/events/${e.source.id}`
        : null;

  const balances = (
    <SectionCard title="Balance">
      <MetaList
        items={[
          { label: "Committed", value: <CurrencyAmount value={e.committed} base={e.baseAmounts.committed} rate={e.rate} emphasis /> },
          { label: "Paid", value: <CurrencyAmount value={e.paid} base={e.baseAmounts.paid} /> },
          { label: "Refunded", value: <CurrencyAmount value={e.refunded} base={e.baseAmounts.refunded} /> },
          { label: "Outstanding", value: <CurrencyAmount value={e.outstanding} base={e.baseAmounts.outstanding} emphasis /> },
        ]}
      />
      {e.rate && e.committed.currency !== baseCurrency ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Commitment converted at the rate effective <DateText value={e.rate.effectiveOn} format="date" timeZone="UTC" />. Payments use the rate on
          their payment date; the difference shows as exchange variance in reports.
        </p>
      ) : null}
    </SectionCard>
  );

  const menuItems: { key: Open; label: string; icon: ReactNode; show: boolean }[] = [
    { key: "refund", label: "Record refund", icon: <Undo2Icon aria-hidden />, show: canRefund },
    { key: "cancel", label: "Cancel commitment", icon: <BanIcon aria-hidden />, show: canCancel },
    { key: "link", label: "Link receipt", icon: <LinkIcon aria-hidden />, show: !e.readOnly },
  ];

  const actions = (
    <div className="flex flex-col gap-2">
      {blocked ? (
        <Alert className="bg-muted">
          <AlertDescription className="text-foreground">{blocked}</AlertDescription>
        </Alert>
      ) : null}
      {canPay ? (
        <Button className="h-11 w-full" disabled={disabled} onClick={() => setOpen("payment")}>
          <WalletIcon aria-hidden /> Record payment
        </Button>
      ) : null}
      {/* Desktop: every action as a button. */}
      <div className="hidden flex-col gap-2 lg:flex">
        {menuItems
          .filter((m) => m.show)
          .map((m) => (
            <Button
              key={m.key}
              variant={m.key === "cancel" ? "ghost" : "outline"}
              className={m.key === "cancel" ? "h-11 w-full text-destructive" : "h-11 w-full"}
              disabled={disabled}
              onClick={() => setOpen(m.key)}
            >
              {m.icon} {m.label}
            </Button>
          ))}
      </div>
      {/* Mobile: secondary actions in a menu. */}
      {menuItems.some((m) => m.show) ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" className="h-11 w-full lg:hidden" disabled={disabled} />}>
            <MoreHorizontalIcon aria-hidden /> More actions
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {menuItems
              .filter((m) => m.show)
              .map((m) => (
                <DropdownMenuItem key={m.key} className="min-h-11" onClick={() => setOpen(m.key)}>
                  {m.icon} {m.label}
                </DropdownMenuItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <OfflineNotice message="You're offline. Connect to record payments." />
      {notice ? (
        <Alert className="bg-attention-soft">
          <AlertDescription className="text-foreground">{notice}</AlertDescription>
        </Alert>
      ) : null}
      <div className={mainSideGrid}>
        <div className="flex min-w-0 flex-col gap-6">
          <SectionCard title="Details">
            <MetaList
              items={[
                { label: "Committee", value: e.committee.name },
                { label: "Budget line", value: e.allocation.name },
                { label: "Vendor", value: e.vendor },
                {
                  label: "Source",
                  value: sourceHref ? (
                    <Link href={sourceHref} className="underline underline-offset-2">
                      {expenseSourceLabels[e.source.type]}
                      {e.source.reference ? ` ${e.source.reference}` : ""}
                    </Link>
                  ) : (
                    expenseSourceLabels[e.source.type]
                  ),
                },
                ...(e.dueDate ? [{ label: "Due date", value: <DateText value={e.dueDate} format="dateLong" timeZone="UTC" /> }] : []),
                ...(e.cancellation
                  ? [
                      {
                        label: "Cancelled",
                        value: (
                          <span>
                            {e.cancellation.by.name}, <DateText value={e.cancellation.at} format="datetime" timeZone={timeZone} />. Released{" "}
                            <MoneyText value={e.cancellation.released} />.
                            <span className="block text-muted-foreground">{e.cancellation.reason}</span>
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </SectionCard>

          <SectionCard title="Payments">
            {e.payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Payments show here. Nothing has been paid yet.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {e.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-sm">
                        <MetaLine>
                          <DateText value={p.paidOn} format="date" timeZone="UTC" />
                          {paymentMethodLabels[p.method]}
                          {p.reference ? <span className="tabular">{p.reference}</span> : null}
                        </MetaLine>
                      </span>
                      <span className="text-[13px] text-muted-foreground">Recorded by {p.recordedBy.name}</span>
                      {p.receiptId ? (
                        <Link href={`${base}/finance/receipts?tab=all&receipt=${p.receiptId}`} className="text-[13px] underline underline-offset-2">
                          Linked receipt
                        </Link>
                      ) : null}
                      {p.reversed ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <StatusBadge status="cancelled" label="Reversed" size="sm" />
                          {p.reversalEntryId ? (
                            <Link href={`${base}/finance/audit?entry=${p.reversalEntryId}`} className="text-[13px] underline underline-offset-2">
                              See the reversal
                            </Link>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                    <CurrencyAmount value={p.amount} base={p.baseAmount} rate={p.rate} className={p.reversed ? "text-right line-through" : "text-right"} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Refunds">
            {e.refunds.length === 0 ? (
              <p className="text-sm text-muted-foreground">No refunds recorded.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {e.refunds.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 flex-col gap-1">
                      <DateText value={r.refundedOn} format="date" timeZone="UTC" className="text-sm" />
                      <span className="text-sm">{r.reason}</span>
                      <span className="text-[13px] text-muted-foreground">Recorded by {r.recordedBy.name}</span>
                      {r.reversed ? <StatusBadge status="cancelled" label="Reversed" size="sm" /> : null}
                    </div>
                    <CurrencyAmount value={r.amount} base={r.baseAmount} rate={r.rate} className="text-right" />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Receipts">
            {e.receipts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No receipts linked yet.</p>
            ) : (
              <AttachmentGroup>
                {e.receipts.map((r) => (
                  <Attachment key={r.id}>
                    <AttachmentMedia>
                      <ReceiptIcon aria-hidden />
                    </AttachmentMedia>
                    <AttachmentContent>
                      <AttachmentTitle>
                        <Link href={`${base}/finance/receipts?tab=all&receipt=${r.id}`} className="underline-offset-2 hover:underline">
                          {r.vendor}
                        </Link>
                      </AttachmentTitle>
                      <AttachmentDescription>
                        <MetaLine>
                          <MoneyText value={r.amount} />
                          {receiptStatusBadge[r.status].label}
                          {r.duplicate ? "Possible duplicate" : null}
                        </MetaLine>
                      </AttachmentDescription>
                    </AttachmentContent>
                  </Attachment>
                ))}
              </AttachmentGroup>
            )}
          </SectionCard>

          <section aria-labelledby="expense-history" className="flex flex-col gap-2">
            <h2 id="expense-history" className="font-heading text-lg">
              History
            </h2>
            {audit.length ? (
              <AuditTimeline entries={toTimeline(audit)} timeZone={timeZone} />
            ) : (
              <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
            )}
          </section>
        </div>

        <aside className="order-first flex flex-col gap-4 lg:sticky lg:top-4 lg:order-none">
          {balances}
          <Separator className="lg:hidden" />
          {actions}
        </aside>
      </div>

      {open === "payment" ? (
        <PaymentDialog campId={campId} expense={e} onClose={() => setOpen(null)} settle={settle} today={today} years={years} baseCurrency={baseCurrency} />
      ) : open === "refund" ? (
        <RefundDialog campId={campId} expense={e} onClose={() => setOpen(null)} settle={settle} today={today} />
      ) : open === "cancel" ? (
        <CancelCommitmentDialog campId={campId} expense={e} onClose={() => setOpen(null)} settle={settle} />
      ) : open === "link" ? (
        <LinkExpenseReceiptDialog campId={campId} expense={e} onClose={() => setOpen(null)} settle={settle} />
      ) : null}
    </div>
  );
}
