"use client";

// AppChart: the single chart component. Screens pass type, labels and datasets (plus a value format); the theme
// does the rest. Chart.js loads on demand, only on screens that render a chart.

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChartValueFormat } from "./theme";

export type AppChartType = "bar" | "line" | "doughnut";

export type AppChartDataset = {
  label: string;
  /** Raw values; money in integer minor units. */
  data: number[];
  /** Pick a series colour (0–4) instead of the dataset's position. */
  colorIndex?: number;
};

export type AppChartProps = {
  type: AppChartType;
  labels: string[];
  datasets: AppChartDataset[];
  format?: ChartValueFormat;
  horizontal?: boolean;
  stacked?: boolean;
  legend?: boolean;
  /** Short summary for screen readers; a data table should sit beside every chart. */
  ariaLabel: string;
  /** CSS height; the chart fills the width. */
  height?: number | string;
};

const Canvas = dynamic(() => import("./AppChartCanvas"), {
  ssr: false,
  loading: () => <Skeleton className="size-full" />,
});

export function AppChart({ height = 280, ...props }: AppChartProps) {
  return (
    <div className="relative w-full" style={{ height }}>
      <Canvas {...props} />
    </div>
  );
}
