"use client";

import { DownloadIcon, FileDownIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ExportJob, ExportKind, Page } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { SelectInput, useAdminWrite, DateInput } from "./kit";

export const exportKinds: Record<ExportKind, { label: string; feature?: string }> = {
  full: { label: "Everything" },
  residents: { label: "Residents and households" },
  directory: { label: "Directory" },
  committees: { label: "Committees" },
  events: { label: "Events" },
  finance: { label: "Finance", feature: "finance" },
  bus: { label: "School bus", feature: "bus" },
  audit_log: { label: "Audit log" },
};
const status = { queued: { s: "pending", l: "Queued" }, running: { s: "in_progress", l: "Preparing" }, ready: { s: "completed", l: "Ready" }, failed: { s: "rejected", l: "Failed" }, expired: { s: "expired", l: "Expired" } } as const;
const size = (b?: number) => (b === undefined ? "—" : b > 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);

/** ADM-18: request exports and download them for 7 days. Available while the camp is suspended. */
export function ExportsScreen({ campId, base, timeZone, data, features }: { campId: string; base: string; timeZone: string; data: Page<ExportJob>; features: readonly string[] }) {
  const router = useRouter();
  const { run, pending, online, errors } = useAdminWrite();
  const [v, setV] = useState({ kind: "full" as ExportKind, format: "csv" as "csv" | "json", from: "", to: "" });
  const busy = data.items.some((x) => x.status === "queued" || x.status === "running");
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [busy, router]);

  const download = async (x: ExportJob) => {
    const r = await run(() => adminAction("exportDownload", campId, x.id), { refresh: false });
    if (r) {
      window.location.assign(r.url);
      toast.add({ title: "Download started", type: "success" });
    }
  };
  const cols: DataColumn<ExportJob>[] = [
    { id: "kind", header: "Export", cell: (x) => <span className="font-medium">{exportKinds[x.kind].label} · {x.format.toUpperCase()}</span> },
    { id: "by", header: "Requested", hideOnMobile: true, cell: (x) => <>{x.requestedBy} · <DateText value={x.requestedAt} format="relative" timeZone={timeZone} /></> },
    { id: "size", header: "Size", align: "end", hideOnMobile: true, cell: (x) => <span className="tabular">{size(x.sizeBytes)}</span> },
    { id: "status", header: "Status", cell: (x) => <StatusBadge status={status[x.status].s} label={status[x.status].l} size="sm" /> },
    {
      id: "dl",
      header: <span className="sr-only">Download</span>,
      align: "end",
      cell: (x) =>
        x.status === "ready" ? (
          <Button size="sm" variant="outline" disabled={!online || pending} onClick={() => download(x)}>
            <DownloadIcon aria-hidden />
            Download
          </Button>
        ) : x.status === "expired" ? (
          <span className="text-[13px] text-muted-foreground">Request it again</span>
        ) : null,
    },
  ];
  return (
    <div className="space-y-6">
      <SectionCard title="New export">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            id="exp-kind"
            label="What to export"
            value={v.kind}
            onChange={(k) => setV({ ...v, kind: k as ExportKind })}
            options={Object.entries(exportKinds).map(([value, k]) => ({ value, label: k.feature && !features.includes(k.feature) ? `${k.label} (not in your plan)` : k.label }))}
            error={errors.kind}
          />
          <SelectInput id="exp-format" label="Format" value={v.format} onChange={(f) => setV({ ...v, format: f as "csv" | "json" })} options={[{ value: "csv", label: "CSV (spreadsheets)" }, { value: "json", label: "JSON (developers)" }]} />
          <DateInput id="exp-from" label="From (optional)" value={v.from} onChange={(x) => setV({ ...v, from: x })} error={errors.from} />
          <DateInput id="exp-to" label="To (optional)" value={v.to} onChange={(x) => setV({ ...v, to: x })} error={errors.to} />
        </div>
        <p className="mt-3 text-[13px] text-muted-foreground">Exports can contain personal data. Downloads work for 7 days and are logged.</p>
        <Button className="mt-3" disabled={!online || pending} onClick={() => run(() => adminAction("requestExport", campId, { kind: v.kind, format: v.format, from: v.from || undefined, to: v.to || undefined }), { success: "Export requested. We'll prepare it now." })}>
          <FileDownIcon aria-hidden />
          Request export
        </Button>
      </SectionCard>
      <DataTable
        caption="Exports"
        columns={cols}
        rows={data.items}
        getRowId={(x) => x.id}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        basePath={`${base}/admin/exports`}
        mobileRow={(x) => (
          <div className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-medium">{exportKinds[x.kind].label} · {x.format.toUpperCase()}</span>
              <StatusBadge status={status[x.status].s} label={status[x.status].l} size="sm" className="mt-1" />
            </span>
            {cols[4]!.cell(x)}
          </div>
        )}
        empty={<EmptyState icon={FileDownIcon} title="No exports yet" description="Request one above. It's ready in a few minutes." />}
      />
    </div>
  );
}
