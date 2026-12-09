"use client";

// Shared pieces for the group A finance screens (FIN-01, FIN-06, FIN-11, FIN-12): FiscalYearSelect, BalanceSummary,
// the online-only guard, the export dialog with polling, and small helpers for problems and Idempotency-Keys.

import { zodResolver } from "@hookform/resolvers/zod";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { WifiOffIcon } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField } from "@/components/forms/fields";
import { ToggleGroupField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Balances, ExportKind, FiscalYear, ReconciliationScope } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { createExportAction, pollExportAction } from "../../actions";
import { fiscalYearStatusBadge, formatMoney, problemMessages } from "../../labels";

/** Alert copy for a finance problem: the module's copy for known codes, else the server's detail. */
export function problemText(p: Problem): string {
  return (p.code && problemMessages[p.code]) || p.detail || "Something went wrong. Try again.";
}

/** One Idempotency-Key per attempt; `renew` after a success so the next submission is a new operation. */
export function useIdemKey() {
  const [key, setKey] = useState(() => crypto.randomUUID());
  return { key, renew: () => setKey(crypto.randomUUID()) };
}

/** Writes search params (null deletes) and navigates; page and cursor reset unless set. */
export function useSetParams() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (next: Record<string, string | null>) => {
    const params = new URLSearchParams(sp.toString());
    params.delete("page");
    for (const [k, v] of Object.entries(next)) {
      if (v === null || v === "") params.delete(k);
      else params.set(k, v);
    }
    const q = params.toString();
    router.push(q ? `${pathname}?${q}` : pathname);
  };
}

/** Select of fiscal years with a status badge; drives every finance query through `?fy=`. */
export function FiscalYearSelect({ years, value, className }: { years: FiscalYear[]; value: string; className?: string }) {
  const setParams = useSetParams();
  const items = years.map((y) => ({ value: y.id, label: y.name }));
  return (
    <Select items={items} value={value} onValueChange={(v) => v && setParams({ fy: String(v) })}>
      <SelectTrigger aria-label="Fiscal year" className={className ?? "h-11 w-full sm:w-56"}>
        <SelectValue placeholder="Choose one" />
      </SelectTrigger>
      <SelectContent>
        {years.map((y) => (
          <SelectItem key={y.id} value={y.id} className="min-h-11">
            <span className="flex w-full items-center justify-between gap-3">
              {y.name}
              <StatusBadge size="sm" {...fiscalYearStatusBadge[y.status]} />
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Allocated, committed, actual and available for one scope, as server figures (business rule 1). */
export function BalanceSummary({
  totals,
  hrefs,
  label = "Budget summary",
}: {
  totals: Balances;
  hrefs: { allocated: string; committed: string; actual: string; available: string };
  label?: string;
}) {
  return (
    <StatGroup
      label={label}
      stats={[
        { label: "Allocated", value: formatMoney(totals.allocated), href: hrefs.allocated },
        { label: "Committed", value: formatMoney(totals.committed), href: hrefs.committed },
        { label: "Actual", value: formatMoney(totals.actual), href: hrefs.actual },
        { label: "Available", value: formatMoney(totals.available), href: hrefs.available, hint: "Available = allocated − committed − actual" },
      ]}
    />
  );
}

/** Finance is online only: offline, the page explains instead of showing stale figures. */
export function OnlineGuard({ message, children }: { message: string; children: ReactNode }) {
  const online = useOnline();
  if (online) return <>{children}</>;
  return <EmptyState icon={WifiOffIcon} title="You're offline" description={message} />;
}

export function UnmappedAlert({ text }: { text: string | null }) {
  return text ? (
    <Alert variant="destructive" className="bg-destructive-soft">
      <AlertDescription className="text-foreground">{text}</AlertDescription>
    </Alert>
  ) : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Export dialog (FIN-01, FIN-11): POST the job, poll every 2 s for at most 60 s, then offer the download.

export type ExportScopeOption = {
  value: string;
  label: string;
  kind: ExportKind;
  committeeId?: string;
  scope?: ReconciliationScope;
  scopeId?: string;
};

const exportSchema = z.object({
  format: z.string().refine((v) => ["csv", "pdf"].includes(v), "Choose CSV or PDF."),
  scope: z.string().min(1, "Choose what to export."),
});
type ExportValues = z.infer<typeof exportSchema>;

const POLL_MS = 2000;
const POLL_LIMIT_MS = 60_000;

export function ExportDialog({
  open,
  onOpenChange,
  campId,
  fiscalYearId,
  options,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campId: string;
  fiscalYearId: string;
  options: ExportScopeOption[];
}) {
  const formId = useId();
  const { key, renew } = useIdemKey();
  const [alert, setAlert] = useState<string | null>(null);
  const [phase, setPhase] = useState<"form" | "polling" | "ready" | "timeout">("form");
  const [url, setUrl] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const form = useForm<ExportValues>({
    resolver: zodResolver(exportSchema),
    defaultValues: { format: "csv", scope: options.length === 1 ? options[0]!.value : "" },
  });

  // Poll every 2 s for at most 60 s once a job exists.
  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    const started = Date.now();
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const res = await pollExportAction(campId, jobId);
      if (cancelled) return;
      if (!res.ok || res.data.status === "failed") {
        setJobId(null);
        setPhase("form");
        setAlert(res.ok ? (res.data.error ?? "The export failed. Try again.") : problemText(res.problem));
        return;
      }
      if (res.data.status === "ready") {
        setJobId(null);
        setUrl(res.data.url ?? null);
        setPhase("ready");
        toast.add({ title: "Export ready", type: "success" });
        return;
      }
      if (Date.now() - started >= POLL_LIMIT_MS) {
        setJobId(null);
        setPhase("timeout");
        return;
      }
      t = setTimeout(tick, POLL_MS);
    };
    t = setTimeout(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [jobId, campId]);

  const close = (next: boolean) => {
    if (!next) {
      setJobId(null);
      setPhase("form");
      setUrl(null);
      setAlert(null);
      form.reset();
    }
    onOpenChange(next);
  };

  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const o = options.find((x) => x.value === v.scope);
    if (!o) return form.setError("scope", { message: "Choose what to export." });
    const res = await createExportAction(
      campId,
      {
        kind: o.kind,
        format: v.format as "csv" | "pdf",
        fiscalYearId,
        ...(o.committeeId ? { committeeId: o.committeeId } : {}),
        ...(o.scope ? { scope: o.scope } : {}),
        ...(o.scopeId ? { scopeId: o.scopeId } : {}),
      },
      key,
    );
    if (!res.ok) return setAlert(problemText(res.problem));
    renew();
    setPhase("polling");
    setJobId(res.data.exportId);
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !form.formState.isSubmitting && close(o)}
      title="Export"
      description="Download the figures for the selected fiscal year."
      footer={
        phase === "form" ? (
          <>
            <Button variant="outline" className="h-11" onClick={() => close(false)} disabled={form.formState.isSubmitting}>
              Cancel
            </Button>
            <SubmitButton form={formId} className="h-11" pending={form.formState.isSubmitting}>
              Export
            </SubmitButton>
          </>
        ) : (
          <>
            <Button variant="outline" className="h-11" onClick={() => close(false)}>
              Close
            </Button>
            {phase === "ready" && url ? (
              <ButtonLink href={url} className="h-11" prefetch={false}>
                Download export
              </ButtonLink>
            ) : null}
          </>
        )
      }
    >
      {phase === "form" ? (
        <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
          <ToggleGroupField
            name="format"
            control={form.control}
            label="Format"
            options={[
              { value: "csv", label: "CSV" },
              { value: "pdf", label: "PDF" },
            ]}
          />
          <SelectField name="scope" control={form.control} label="Scope" options={options} placeholder="Choose what to export" />
          <UnmappedAlert text={alert} />
        </form>
      ) : phase === "polling" ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Spinner /> Preparing your export…
        </p>
      ) : phase === "ready" ? (
        <p role="status" className="text-sm">
          Your export is ready.
        </p>
      ) : (
        <p role="status" className="text-sm">
          Your export is still being prepared. We&apos;ll notify you when it&apos;s ready.
        </p>
      )}
    </ResponsiveDialog>
  );
}

/** Server error with request id and a "Try again" that refetches the route. */
export function RetryError({ title, description, requestId }: { title: string; description?: string; requestId?: string }) {
  const router = useRouter();
  return <ErrorState title={title} description={description ?? "Check your connection and try again."} requestId={requestId} onRetry={() => router.refresh()} />;
}
