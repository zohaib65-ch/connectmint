"use client";

// GroundedAnswer (Response + InlineCitation + Sources), NoAuthoritativeAnswer and the Community Insights chart, which
// always comes with the same figures in a table.

import { BookXIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { Response, Sources } from "@/components/shared/ai/elements";
import type { AiChart, AiMessage } from "@/lib/api/domains/ai/types";

export function GroundedAnswer({ message, base, timeZone }: { message: AiMessage; base: string; timeZone: string }) {
  return (
    <>
      <Response text={message.text} citations={message.citations} campBase={base} timeZone={timeZone} />
      {message.status !== "streaming" ? <Sources citations={message.citations} campBase={base} timeZone={timeZone} /> : null}
    </>
  );
}

export function NoAuthoritativeAnswer({ campName, base }: { campName: string; base: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-start gap-2">
        <BookXIcon aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground" />
        <span>I couldn&apos;t find an official answer to this in {campName}&apos;s Camp Guide.</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`${base}/guide?category=contacts`} variant="outline" size="sm">
          Contacts
        </ButtonLink>
        <ButtonLink href={`${base}/messages/new?to=camp-office`} variant="outline" size="sm">
          Ask the camp office
        </ButtonLink>
      </div>
    </div>
  );
}

type Row = { label: string; values: number[] };

export function InsightChart({ chart }: { chart: AiChart }) {
  const rows: Row[] = chart.labels.map((label, i) => ({ label, values: chart.series.map((s) => s.data[i] ?? 0) }));
  const columns: DataColumn<Row>[] = [
    { id: "label", header: "", cell: (r) => r.label },
    ...chart.series.map((s, i) => ({
      id: `s${i}`,
      header: s.label,
      align: "end" as const,
      cell: (r: Row) => <span className="tabular">{r.values[i]}</span>,
    })),
  ];
  return (
    <div className="flex flex-col gap-3">
      <ChartCard title={chart.title} height={240}>
        <AppChart
          type={chart.type}
          labels={chart.labels}
          datasets={chart.series.map((s) => ({ label: s.label, data: s.data }))}
          format={{ kind: chart.format }}
          ariaLabel={`${chart.title}. The table below lists the figures.`}
          height={240}
        />
      </ChartCard>
      <DataTable columns={columns} rows={rows} getRowId={(r) => r.label} sortMode="client" caption={chart.title} />
    </div>
  );
}
