"use client";

// FIN-06 Allocations: header actions, BalanceSummary, rollover alert and the AllocationTable grouped by committee
// (API subtotals) with a row menu: Adjust, Transfer from here, View expenses, View history.

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { EllipsisVerticalIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Allocation, FinanceSummary, FiscalYear } from "@/lib/api/domains/finance/types";
import { BalanceSummary } from "../dashboard/common";
import { FinanceHeaderBar, YearAlert } from "../dashboard/Dashboard";
import { AddAllocationDialog, AdjustAllocationDialog, TransferDialog, type AllocCtx } from "./AllocationDialogs";
import { RolloverFlow } from "./RolloverFlow";
import { AllocationTable } from "../shared/AllocationTable";

type Dialog = { kind: "add" } | { kind: "adjust"; allocation: Allocation } | { kind: "transfer"; fromId?: string } | { kind: "rollover" };

export type AllocationsProps = {
  campId: string;
  base: string;
  years: FiscalYear[];
  summary: FinanceSummary;
  committees: { id: string; name: string }[];
  rolledOver?: { date: string; by: string };
  openAdd: boolean;
  focusId?: string;
};

function DisabledButton({ label, reason }: { label: string; reason: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="inline-flex" />}>
        <Button variant="outline" disabled className="h-11">
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

export function Allocations(p: AllocationsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const fy = p.summary.fiscalYear;
  const writable = fy.status === "open";
  const [dialog, setDialog] = useState<Dialog | null>(p.openAdd && writable ? { kind: "add" } : null);
  const [conflict, setConflict] = useState<string | null>(null);
  const ctx: AllocCtx = { campId: p.campId, fiscalYearId: fy.id, baseCurrency: fy.baseCurrency };
  const close = () => {
    setDialog(null);
    if (sp.get("add")) {
      const q = new URLSearchParams(sp.toString());
      q.delete("add");
      router.replace(`${pathname}?${q.toString()}`, { scroll: false });
    }
  };
  const rows = p.summary.rows;
  const fyQ = `fy=${fy.id}`;
  const menu = (a: Allocation) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${a.name}`} />}>
        <EllipsisVerticalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className="min-h-11" disabled={!writable} onClick={() => setDialog({ kind: "adjust", allocation: a })}>
          Adjust
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" disabled={!writable || rows.length < 2} onClick={() => setDialog({ kind: "transfer", fromId: a.id })}>
          Transfer from here
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onClick={() => router.push(`${p.base}/finance/expenses?${fyQ}&committee=${a.committee.id}`)}>
          View expenses
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onClick={() => router.push(`${p.base}/finance/audit?${fyQ}&entityId=${a.id}`)}>
          View history
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const actions = writable ? (
    <>
      <Button className="h-11" onClick={() => setDialog({ kind: "add" })}>
        Add allocation
      </Button>
      <Button variant="outline" className="h-11" disabled={rows.length < 2} onClick={() => setDialog({ kind: "transfer" })}>
        Transfer funds
      </Button>
      <Button variant="outline" className="h-11" onClick={() => setDialog({ kind: "rollover" })}>
        Start rollover
      </Button>
    </>
  ) : fy.status === "closing" ? (
    <DisabledButton label="Start rollover" reason="A rollover is already in progress" />
  ) : null;


  return (
    <div className="w-full">
      <FinanceHeaderBar title="Allocations" years={p.years} fiscalYear={fy} actions={actions} />
      <YearAlert fiscalYear={fy} years={p.years} />
      {p.rolledOver ? (
        <Alert className="mb-4">
          <AlertDescription>
            {fy.name} was rolled over on {p.rolledOver.date} by {p.rolledOver.by}.
          </AlertDescription>
        </Alert>
      ) : null}
      {conflict ? (
        <Alert variant="destructive" className="mb-4 bg-destructive-soft">
          <AlertDescription className="text-foreground">{conflict}</AlertDescription>
        </Alert>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState
          icon={WalletIcon}
          title="Allocations show here"
          description={`${fy.name} has no budget lines yet.`}
          action={
            writable ? (
              <Button className="h-11" onClick={() => setDialog({ kind: "add" })}>
                Add allocation
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          <BalanceSummary
            label="Camp budget"
            totals={p.summary.totals}
            hrefs={{
              allocated: "#lines",
              committed: `${p.base}/finance/expenses?${fyQ}&status=committed`,
              actual: `${p.base}/finance/expenses?${fyQ}&status=paid`,
              available: "#lines",
            }}
          />
          <section id="lines" aria-label="Budget lines" className="scroll-mt-20">
            <AllocationTable summary={p.summary} actions={menu} focusId={p.focusId} />
          </section>
          <p className="text-sm text-muted-foreground">
            Need the year&apos;s full picture?{" "}
            <Link href={`${p.base}/finance/reports?${fyQ}`} className="text-primary underline-offset-4 hover:underline">
              Open reports
            </Link>
          </p>
        </div>
      )}
      {dialog?.kind === "add" ? <AddAllocationDialog ctx={ctx} committees={p.committees} onClose={close} onConflict={setConflict} /> : null}
      {dialog?.kind === "adjust" ? <AdjustAllocationDialog ctx={ctx} allocation={dialog.allocation} onClose={close} onConflict={setConflict} /> : null}
      {dialog?.kind === "transfer" ? <TransferDialog ctx={ctx} allocations={rows} fromId={dialog.fromId} onClose={close} onConflict={setConflict} /> : null}
      {dialog?.kind === "rollover" ? <RolloverFlow campId={p.campId} year={fy} onClose={close} /> : null}
    </div>
  );
}
