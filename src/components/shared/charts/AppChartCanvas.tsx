"use client";

// The only file that imports Chart.js. Loaded through AppChart's dynamic import, so pages without charts stay light.

import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
} from "chart.js";
import { useEffect, useMemo, useState } from "react";
import { Chart } from "react-chartjs-2";
import type { AppChartProps } from "./AppChart";
import { baseOptions, readTokens, type ChartTokens } from "./theme";

ChartJS.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

export default function AppChartCanvas({ type, labels, datasets, format, horizontal, stacked, legend, ariaLabel }: AppChartProps) {
  const [tokens, setTokens] = useState<ChartTokens | null>(null);
  useEffect(() => {
    const read = () => setTokens(readTokens());
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    return () => observer.disconnect();
  }, []);

  const data = useMemo<ChartData | null>(() => {
    if (!tokens) return null;
    const color = (i: number, c?: number) => tokens.series[(c ?? i) % tokens.series.length];
    return {
      labels,
      datasets: datasets.map((d, i) => {
        const c = color(i, d.colorIndex);
        if (type === "doughnut") {
          return { label: d.label, data: d.data, backgroundColor: d.data.map((_, j) => color(j)), borderColor: tokens.surface, borderWidth: 2 };
        }
        return type === "line"
          ? { label: d.label, data: d.data, borderColor: c, backgroundColor: c, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.3 }
          : { label: d.label, data: d.data, backgroundColor: c, borderRadius: 4, maxBarThickness: 28 };
      }),
    } as ChartData;
  }, [tokens, labels, datasets, type]);

  const options = useMemo(() => (tokens ? baseOptions(type, tokens, { format, horizontal, stacked, legend }) : null), [tokens, type, format, horizontal, stacked, legend]);

  if (!data || !options) return null;
  return <Chart type={type} data={data} options={options} role="img" aria-label={ariaLabel} />;
}
