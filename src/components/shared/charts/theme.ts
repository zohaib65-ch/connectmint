// Chart.js theme for AppChart. Colours and fonts come from the CSS tokens in globals.css (read at runtime, so dark
// mode and camp branding apply); money and numbers go through the app formatters. No per-screen chart options.

import type { ChartOptions, ChartType } from "chart.js";
import { formatMoney } from "@/lib/format/money";

export type ChartValueFormat = { kind: "number" } | { kind: "percent" } | { kind: "money"; currency: string } | { kind: "hours" };

const SERIES_TOKENS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5"] as const;

/** Resolved token values. Only call in the browser. */
export function readTokens() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    series: SERIES_TOKENS.map(v),
    text: v("--foreground"),
    muted: v("--muted-foreground"),
    grid: v("--border"),
    surface: v("--popover"),
    surfaceText: v("--popover-foreground"),
    font: css.fontFamily || "sans-serif",
  };
}

export type ChartTokens = ReturnType<typeof readTokens>;

export function formatValue(value: number, format: ChartValueFormat = { kind: "number" }): string {
  switch (format.kind) {
    case "money":
      return formatMoney({ amountMinor: Math.round(value), currency: format.currency });
    case "percent":
      return `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value)}%`;
    case "hours":
      return `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value)} h`;
    default:
      return new Intl.NumberFormat("en-GB").format(value);
  }
}

export const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Shared options for every chart type: fonts, tooltip, legend, grid, responsive, reduced motion. */
export function baseOptions(
  type: ChartType,
  t: ChartTokens,
  opts: { format?: ChartValueFormat; horizontal?: boolean; stacked?: boolean; legend?: boolean },
): ChartOptions {
  const fmt = (n: number) => formatValue(n, opts.format);
  const font = { family: t.font, size: 12 };
  const cartesian = type === "bar" || type === "line";
  const valueAxis = {
    stacked: opts.stacked,
    beginAtZero: true,
    grid: { color: t.grid },
    border: { display: false },
    ticks: { color: t.muted, font, callback: (v: string | number) => fmt(Number(v)), maxTicksLimit: 6 },
  };
  const categoryAxis = { stacked: opts.stacked, grid: { display: false }, border: { color: t.grid }, ticks: { color: t.muted, font } };
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: prefersReducedMotion() ? false : { duration: 300 },
    indexAxis: opts.horizontal ? "y" : "x",
    interaction: { mode: cartesian ? "index" : "nearest", intersect: false },
    plugins: {
      legend: {
        display: opts.legend ?? true,
        position: "bottom",
        labels: { color: t.text, font, boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2 },
      },
      tooltip: {
        backgroundColor: t.surface,
        titleColor: t.surfaceText,
        bodyColor: t.surfaceText,
        borderColor: t.grid,
        borderWidth: 1,
        padding: 10,
        titleFont: { ...font, weight: 600 },
        bodyFont: font,
        boxPadding: 4,
        callbacks: {
          label: (ctx) => {
            const raw = typeof ctx.raw === "number" ? ctx.raw : Number(ctx.parsed?.y ?? ctx.parsed);
            return ` ${ctx.dataset.label ?? ctx.label}: ${fmt(raw)}`;
          },
        },
      },
    },
    ...(cartesian
      ? { scales: opts.horizontal ? { x: valueAxis, y: categoryAxis } : { x: categoryAxis, y: valueAxis } }
      : {}),
  } as ChartOptions;
}
