"use client";

// ChartCard: titled card around an AppChart with the six states. Ready shows children; the others replace them.

import { BarChart3Icon, LockIcon, WifiOffIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type ChartCardState = "ready" | "loading" | "empty" | "error" | "offline" | "denied";

type StateCopy = { title: string; description?: string };

export type ChartCardProps = {
  title: string;
  description?: string;
  state?: ChartCardState;
  /** Copy for the non-ready states; sensible defaults otherwise. */
  copy?: Partial<Record<Exclude<ChartCardState, "ready" | "loading">, StateCopy>>;
  onRetry?: () => void;
  actions?: ReactNode;
  height?: number | string;
  className?: string;
  children?: ReactNode;
};

const DEFAULTS: Record<Exclude<ChartCardState, "ready" | "loading" | "error">, StateCopy & { icon: LucideIcon }> = {
  empty: { icon: BarChart3Icon, title: "Nothing to show yet", description: "The chart appears once there is data for this period." },
  offline: { icon: WifiOffIcon, title: "You're offline", description: "Reconnect to see the latest figures." },
  denied: { icon: LockIcon, title: "You can't see this chart", description: "Ask your camp admin for access." },
};

export function ChartCard({ title, description, state = "ready", copy, onRetry, actions, height = 280, className, children }: ChartCardProps) {
  const id = `chart-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  let body: ReactNode = children;
  if (state === "loading") body = <Skeleton className="w-full" style={{ height }} />;
  else if (state === "error")
    body = <ErrorState title={copy?.error?.title ?? "We couldn't load this chart"} description={copy?.error?.description ?? "Try again in a moment."} onRetry={onRetry} />;
  else if (state !== "ready") {
    const d = DEFAULTS[state];
    body = <EmptyState icon={d.icon} title={copy?.[state]?.title ?? d.title} description={copy?.[state]?.description ?? d.description ?? ""} />;
  }
  return (
    <section aria-labelledby={id} aria-busy={state === "loading" || undefined} className={cn("flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={id} className="text-base">
            {title}
          </h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions}
      </div>
      {body}
    </section>
  );
}
