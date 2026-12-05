"use client";

// FIN-01 Budget dashboard: header actions (Request funds, Allocate, Export), closed/closing alert, BalanceSummary,
// "Waiting for your decision" and the allocation table grouped by committee (Item rows on phones).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { EllipsisVerticalIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaLine } from "@/components/shared/display/MetaLine";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Allocation, FinanceSummary, FiscalYear, RequestSummary } from "@/lib/api/domains/finance/types";
import { formatInZone } from "@/lib/format/date";
import { approverRoleLabels, requestTypeLabels } from "../../labels";
import { AllocationTable } from "../shared/AllocationTable";
import { BalanceSummary, ExportDialog, FiscalYearSelect, type ExportScopeOption } from "./common";

export type DashboardProps = {
  campId: string;
  base: string;
  timeZone: string;
  years: FiscalYear[];
  fiscalYear: FiscalYear;
  summary: FinanceSummary;
  approvals: { items: RequestSummary[]; total: number } | null;
  isFull: boolean;
  committeeId?: string;
  request: { show: boolean; disabledReason?: string };
  exportOptions: ExportScopeOption[] | null;
};

/** Disabled control with its reason in a tooltip and as visible text for touch. */
function Disabled({ label, reason, className }: { label: string; reason: string; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="inline-flex" />}>
        <Button disabled className={className ?? "h-11"} aria-describedby={undefined}>
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

export function FinanceHeaderBar({ title, description, years, fiscalYear, actions }: { title: string; description?: string; years: FiscalYear[]; fiscalYear: FiscalYear; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl lg:text-[28px] lg:leading-[34px]">{title}</h1>
          {description ? <p className="max-w-prose text-muted-foreground">{description}</p> : null}
        </div>
        <FiscalYearSelect years={years} value={fiscalYear.id} />
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function YearAlert({ fiscalYear, years }: { fiscalYear: FiscalYear; years: FiscalYear[] }) {
  if (fiscalYear.status === "open") return null;
  const next = years.find((y) => y.startDate > fiscalYear.startDate && y.status === "open");
  return (
    <Alert className="mb-4">
      <AlertTitle>{fiscalYear.status === "closed" ? "Read-only year" : "Rollover in progress"}</AlertTitle>
      <AlertDescription>
        {fiscalYear.status === "closed"
          ? "This fiscal year is closed. Figures are read-only."
          : `Rollover is in progress. New requests go to ${next?.name ?? "the next year"}.`}
      </AlertDescription>
    </Alert>
  );
}

export function balanceBadge(a: { lowBalance: boolean; overBudget: boolean }) {
  if (a.overBudget) return <StatusBadge status="overdue" label="Over budget" size="sm" />;
  if (a.lowBalance) return <StatusBadge status="pending" label="Low" size="sm" />;
  return null;
}

export function Dashboard(p: DashboardProps) {
  const router = useRouter();
  const [exportOpen, setExportOpen] = useState(false);
  const fy = p.fiscalYear;
  const closed = fy.status === "closed";
  const fyQ = `fy=${fy.id}`;
  const rowHref = (a: Allocation) =>
    p.isFull ? `${p.base}/finance/allocations?${fyQ}&allocationId=${a.id}` : `${p.base}/finance/expenses?${fyQ}&committee=${a.committee.id}`;
  const committeeQ = p.committeeId ? `&committeeId=${p.committeeId}` : "";

  const requestBtn = !p.request.show ? null : p.request.disabledReason ? (
    <Disabled label="Request funds" reason={p.request.disabledReason} />
  ) : (
    <ButtonLink href={`${p.base}/finance/requests/new`} className="h-11">
      Request funds
    </ButtonLink>
  );
  const allocateBtn = !p.isFull ? null : closed ? (
    <Disabled label="Allocate" reason="This fiscal year is closed" className="h-11" />
  ) : (
    <ButtonLink href={`${p.base}/finance/allocations?${fyQ}&add=1`} variant="outline" className="h-11">
      Allocate
    </ButtonLink>
  );
  const exportBtn = p.exportOptions ? (
    <Button variant="outline" className="h-11" onClick={() => setExportOpen(true)}>
      Export
    </Button>
  ) : null;
  const hasMenu = p.isFull || !!p.exportOptions;

  const actions = (
    <>
      {requestBtn}
      <span className="hidden gap-2 sm:inline-flex">
        {allocateBtn}
        {exportBtn}
      </span>
      {hasMenu ? (
        <span className="sm:hidden">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-11" aria-label="More budget actions" />}>
              <EllipsisVerticalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {p.isFull ? (
                <DropdownMenuItem disabled={closed} onClick={() => router.push(`${p.base}/finance/allocations?${fyQ}&add=1`)} className="min-h-11">
                  {closed ? "Allocate (this fiscal year is closed)" : "Allocate"}
                </DropdownMenuItem>
              ) : null}
              {p.exportOptions ? (
                <DropdownMenuItem onClick={() => setExportOpen(true)} className="min-h-11">
                  Export
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      ) : null}
    </>
  );

  const rows = p.summary.rows;
  const waiting =
    p.approvals && (p.approvals.total > 0 || p.isFull) ? (
      <SectionCard
        title="Waiting for your decision"
        action={
          <Link href={`${p.base}/finance/approvals`} className="shrink-0 whitespace-nowrap text-sm font-medium text-primary underline-offset-4 hover:underline">
            Open queue
          </Link>
        }
      >
        {p.approvals.total === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is waiting for you.</p>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm">
              {p.approvals.total} {p.approvals.total === 1 ? "request" : "requests"} waiting
            </p>
            <ItemGroup>
              {p.approvals.items.slice(0, 3).map((r) => (
                <Item key={r.id} size="sm" variant="outline" render={<Link href={`${p.base}/finance/requests/${r.id}`} />}>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="flex w-full min-w-0 justify-between gap-3">
                      <span className="min-w-0 flex-1 truncate">{r.title}</span>
                      <MoneyText value={r.amount} className="shrink-0 tabular-nums" />
                    </ItemTitle>
                    <MetaLine>
                      <span>{r.reference}</span>
                      <span>{requestTypeLabels[r.type]}</span>
                      {r.currentStep ? <span>{approverRoleLabels[r.currentStep.approverRole]}</span> : null}
                      {r.waitingSince ? <span>Since {formatInZone(r.waitingSince, "date", p.timeZone)}</span> : null}
                    </MetaLine>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          </div>
        )}
      </SectionCard>
    ) : null;

  return (
    <div className="w-full">
      <FinanceHeaderBar title="Budget" years={p.years} fiscalYear={fy} actions={actions} />
      <YearAlert fiscalYear={fy} years={p.years} />
      {rows.length === 0 ? (
        <EmptyState
          icon={WalletIcon}
          title="Budgets show here"
          description={`No allocations have been set for ${fy.name} yet.${p.isFull ? "" : " Ask your finance officer to set this year's budgets."}`}
          action={
            p.isFull && !closed ? (
              <ButtonLink href={`${p.base}/finance/allocations?${fyQ}&add=1`} className="h-11">
                Add allocation
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <div className={waiting ? "grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]" : ""}>
          <div className="flex min-w-0 flex-col gap-6">
            <BalanceSummary
              totals={p.summary.totals}
              hrefs={{
                allocated: p.isFull ? `${p.base}/finance/allocations?${fyQ}` : "#allocations",
                committed: `${p.base}/finance/expenses?${fyQ}&status=committed${committeeQ}`,
                actual: `${p.base}/finance/expenses?${fyQ}&status=paid${committeeQ}`,
                available: "#allocations",
              }}
            />
            <section id="allocations" aria-labelledby="alloc-heading" className="scroll-mt-20">
              <h2 id="alloc-heading" className="mb-3 text-lg font-semibold">
                Allocations
              </h2>
              <AllocationTable summary={p.summary} rowHref={rowHref} onRow={(href) => router.push(href)} total />
            </section>
          </div>
          {waiting ? <div className="xl:sticky xl:top-6">{waiting}</div> : null}
        </div>
      )}
      {p.exportOptions ? (
        <ExportDialog open={exportOpen} onOpenChange={setExportOpen} campId={p.campId} fiscalYearId={fy.id} options={p.exportOptions} />
      ) : null}
    </div>
  );
}


/** Read-only AllocationTable: grouped by committee with API subtotals; Item rows under 768px. */
