"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { FiscalYear } from "@/lib/api/domains/finance/types";
import { ExportDialog, type ExportScopeOption } from "../dashboard/common";
import { FinanceHeaderBar, YearAlert } from "../dashboard/Dashboard";

/** FIN-11 header: title, FiscalYearSelect and Export (budget vs actual, reconciliation, trends). */
export function ReportsHeader({
  campId,
  years,
  fiscalYear,
  exportOptions,
}: {
  campId: string;
  years: FiscalYear[];
  fiscalYear: FiscalYear;
  exportOptions: ExportScopeOption[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FinanceHeaderBar
        title="Reports"
        years={years}
        fiscalYear={fiscalYear}
        actions={
          exportOptions.length ? (
            <Button variant="outline" className="h-11" onClick={() => setOpen(true)}>
              Export
            </Button>
          ) : null
        }
      />
      <YearAlert fiscalYear={fiscalYear} years={years} />
      <ExportDialog open={open} onOpenChange={setOpen} campId={campId} fiscalYearId={fiscalYear.id} options={exportOptions} />
    </>
  );
}
